import * as dateFn from "date-fns";
import { getTimezoneOffset, zonedTimeToUtc } from "date-fns-tz";

import { Organizations, type IBatchEvent, type IExpense } from "@core/center-sdk";
import { ApiResponse, Utils, type IContext } from "@core/common";

import { ActionExecutionStatus, type IActionHandler } from "./Types";

const CENTRAL_CUTOFF_TIME = 14;

export enum ReimbursementDay {
  Sunday = 64,
  Monday = 32,
  Tuesday = 16,
  Wednesday = 8,
  Thursday = 4,
  Friday = 2,
  Saturday = 1,
}

export enum ReimbursementCadence {
  bimonthly = "bimonthly",
  firstAndFifteenth = "firstAndFifteenth",
  fifteenthAndLast = "fifteenthAndLast",
  now = "now",
  weekly = "weekly",
  tomorrow = "tomorrow",
  monthly = "monthly",
  daily = "daily",
}

export class Reimbursement {
  static getPaymentDate(
    paramNow: Date,
    params: string | { cadence: ReimbursementCadence; value?: number },
  ): string {
    let now = paramNow;
    const [cadence, value] =
      typeof params === "string" ? [params, null] : [params.cadence, params.value];

    let payday: Date;

    switch (cadence as ReimbursementCadence) {
      case ReimbursementCadence.bimonthly:
      case ReimbursementCadence.firstAndFifteenth: {
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        let tzOffset: number =
          getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 1, 12))) /
          60 /
          60 /
          1000;

        // Given the 2:00 PM cutoff, on a given day of the mont a reimbursementDDateTime can be in one of
        // three intervals; on the 1st of this month, on the 15th on this month, or on the 1st of next month
        const thisFirst: Date = new Date(Date.UTC(year, month, 1, CENTRAL_CUTOFF_TIME - tzOffset));
        if (now < thisFirst) {
          return thisFirst.toISOString();
        }

        tzOffset =
          getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 15, 12))) /
          60 /
          60 /
          1000;
        const thisFifteenth = new Date(Date.UTC(year, month, 15, CENTRAL_CUTOFF_TIME - tzOffset));
        if (now < thisFifteenth) {
          return thisFifteenth.toISOString();
        }

        payday = dateFn.addDays(dateFn.endOfMonth(thisFifteenth), 1);
        break;
      }

      case ReimbursementCadence.fifteenthAndLast: {
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        let tzOffset: number =
          getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 15, 12))) /
          60 /
          60 /
          1000;

        const thisFifteenth = new Date(Date.UTC(year, month, 15, CENTRAL_CUTOFF_TIME - tzOffset));
        if (now < thisFifteenth) {
          return thisFifteenth.toISOString();
        }

        // Check if we're past the cutoff for the last day of the month
        const lastDayOfMonth = dateFn.lastDayOfMonth(thisFifteenth);
        tzOffset =
          getTimezoneOffset(
            "America/Chicago",
            new Date(Date.UTC(year, month, lastDayOfMonth.getUTCDate(), 12)),
          ) /
          60 /
          60 /
          1000;
        const lastDayCutoff = new Date(
          Date.UTC(year, month, lastDayOfMonth.getUTCDate(), CENTRAL_CUTOFF_TIME - tzOffset),
        );
        if (now < lastDayCutoff) {
          payday = lastDayOfMonth;
        } else {
          // If past the cutoff for the last day, schedule for the 15th of next month
          const nextMonth = dateFn.addMonths(thisFifteenth, 1);
          const nextMonthYear = nextMonth.getUTCFullYear();
          const nextMonthMonth = nextMonth.getUTCMonth();
          tzOffset =
            getTimezoneOffset(
              "America/Chicago",
              new Date(Date.UTC(nextMonthYear, nextMonthMonth, 15, 12)),
            ) /
            60 /
            60 /
            1000;
          payday = new Date(
            Date.UTC(nextMonthYear, nextMonthMonth, 15, CENTRAL_CUTOFF_TIME - tzOffset),
          );
        }

        break;
      }

      case ReimbursementCadence.daily: {
        const cutoffTime = zonedTimeToUtc(
          `${now.getFullYear()}-${("0" + (now.getMonth() + 1)).slice(-2)}-${(
            "0" + now.getUTCDate()
          ).slice(-2)} ${CENTRAL_CUTOFF_TIME}:00:00`,
          "America/Chicago",
        );
        if (now < cutoffTime) {
          return cutoffTime.toISOString();
        }

        payday = dateFn.addDays(cutoffTime, 1);
        break;
      }

      case ReimbursementCadence.monthly: {
        const fnCutoff: (Date) => Date = (d) => {
          const lastDay = dateFn.lastDayOfMonth(d).getUTCDate();
          // @ts-expect-error TS18049
          const day = value <= lastDay ? value : lastDay;
          const cutoffTimeString = `${d.getFullYear()}-${("0" + (d.getMonth() + 1)).slice(-2)}-${(
            "0" + day
          ).slice(-2)} ${CENTRAL_CUTOFF_TIME}:00:00`;
          const cutoffTime = zonedTimeToUtc(cutoffTimeString, "America/Chicago");
          return cutoffTime;
        };

        const cutoffTime = fnCutoff(now);

        if (now < cutoffTime) {
          return cutoffTime.toISOString();
        }

        const nextMonth = fnCutoff(dateFn.startOfMonth(dateFn.addMonths(now, 1)));
        return nextMonth.toISOString();
      }

      case ReimbursementCadence.tomorrow: {
        payday = dateFn.addDays(now, 1);
        break;
      }

      case ReimbursementCadence.weekly: {
        // Day:  0  1  2  3  4  5  6
        // DoW: Su Mo Tu We Th Fr Sa
        // 2^n: 64 32 16  8  4  2  1
        const dayPower: number[] = [64, 32, 16, 8, 4, 2, 1];
        let day: number = dateFn.getDay(now);
        const cutoffTime = zonedTimeToUtc(
          `${now.getFullYear()}-${("0" + (now.getMonth() + 1)).slice(-2)}-${(
            "0" + now.getDate()
          ).slice(-2)} ${CENTRAL_CUTOFF_TIME}:00:00`,
          "America/Chicago",
        );
        if (now > cutoffTime) {
          // If it's after the cuttoff today then look in the bitmap for the next day starting tomorrow
          day++;
        } else {
          // It might be the same day, so make the reference date yesterday
          now = dateFn.addDays(now, -1);
        }

        // Look through the bitmap of days for the next day of the week
        // @ts-expect-error TS2322
        let nextDay: dateFn.Day = undefined;
        for (let i = 0; i < 7; i++) {
          const offsetDay = (i + day) % 7;
          // @ts-expect-error TS18049
          if ((value & dayPower[offsetDay]) !== 0) {
            nextDay = offsetDay as dateFn.Day;
            break;
          }
        }

        if (nextDay === undefined) {
          // @ts-expect-error TS2322
          return null;
        }

        payday = dateFn.nextDay(now, nextDay);
        break;
      }

      case ReimbursementCadence.now: {
        return now.toISOString();
      }

      default:
        // @ts-expect-error TS2322
        return null;
    }

    const localOffset: number = getTimezoneOffset("America/Chicago", payday) / 60 / 60 / 1000;
    const payDate: Date = new Date(
      Date.UTC(
        payday.getUTCFullYear(),
        payday.getUTCMonth(),
        payday.getUTCDate(),
        CENTRAL_CUTOFF_TIME - localOffset,
        0,
        0,
        0,
      ),
    );

    return payDate.toISOString();
  }

  static getFullName(user: any): string {
    return user.userFullName || user.fullName || `${user.firstName} ${user.lastName}`;
  }

  static getOrSetUpdates(changes: IBatchEvent, ctx: IContext): any {
    if (!changes.update) {
      changes.update = {
        userID: ctx.user.ID,
        userFullName: Reimbursement.getFullName(ctx.user),
      };
    }

    return changes.update;
  }

  static async executeRule({
    orgID,
    expense,
    changes,
    action,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
    orgID: string;
  }): Promise<ActionExecutionStatus> {
    ctx.logger.info(`Reimbursement action for expense ${expense.ID}`);

    if (!expense.isOOP || expense.isASplit || expense.isPersonal)
      return ActionExecutionStatus.notActed;

    const updates = Reimbursement.getOrSetUpdates(changes, ctx);

    if (!updates.fields) updates.fields = {};
    if (!updates.fields.reimbursement) updates.fields.reimbursement = {};

    const org = await Organizations.getOrganization(orgID, ctx);
    const cadence: { cadence: ReimbursementCadence; value?: number } = ctx.user.hasToggle(
      "web.ui.reimbursements.scheduler",
    )
      ? org.partnerFields?.dwolla?.paymentSchedule || { cadence: "bimonthly" }
      : action.value;
    const expenseID = expense.ID;
    const paymentDateTime = Reimbursement.getPaymentDate(
      // @ts-expect-error TS2769
      new Date(expense.approvedDateTime),
      cadence,
    );

    ctx.logger.info(`Reimbursement cadence for org ${orgID}`, {
      cadence,
      expenseID,
      paymentDateTime,
    });

    if (paymentDateTime) {
      ctx.logger.info(`Scheduling payment for ${expenseID} on ${paymentDateTime}`);
      const userRequest = Utils.getLambdaServiceRequest(
        "users",
        3,
        0,
        "GET",
        "/v3.0/{userID}",
        ctx,
      );
      userRequest.pathParams = { userID: expense.userID };
      const user = await userRequest.send();
      if (!user) {
        throw ApiResponse.notFound("User not found");
      }

      // @ts-expect-error TS18048
      if (expense.fields.reimbursement.isOrgDirectPolicy) {
        if (ctx.user.hasToggle("web.ui.reimbursements.userpolicy") && user.archived) {
          updates.fields.reimbursement.isOrgDirectPolicy = false;
        } else {
          updates.fields.reimbursement.scheduledPaymentDateTime = paymentDateTime;
        }
      }

      return ActionExecutionStatus.acted;
    }

    ctx.logger.error(
      `Unsupported cadence for reimbursement action, "${JSON.stringify(cadence, null, 4)}"`,
    );
    return ActionExecutionStatus.notActed;
  }
}

export const reimburseExpense: IActionHandler = {
  ID: "reimburseExpense",
  text: "Reimburse OOP Expense",
  execute: async ({
    orgID,
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): Promise<ActionExecutionStatus> => {
    return await Reimbursement.executeRule({
      orgID,
      expense: entity,
      changes,
      action,
      ctx,
    });
  },
  getText: () => {
    return "Reimburse Expense";
  },
};
