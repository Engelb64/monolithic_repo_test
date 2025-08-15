import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";
import * as dateFn from "date-fns";
import * as dateFnTz from "date-fns-tz";

import { RoleCode, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { MongoInstance, toMongoUUID } from "@core/mongo";

const usersTableName = "UsersMapping";

let migrationParams: any;
let mongoInstance: MongoInstance;
let dryRun = true;
let expenseIds = [];
let dateToEvalFrom = "";

const getMongo = (ctx): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");
  mongoInstance.setCtx(ctx);
  return mongoInstance;
};

const main = async () => {
  const filePath = path.resolve("input", "input.json");
  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  dryRun = migrationParams.dryRun || true;
  expenseIds = migrationParams.expenseIDs || [];
  dateToEvalFrom = migrationParams.dateToEvalFrom || "2024-05-29T15:56:11.828Z";
  process.env.TSID_ENVIRONMENT = migrationParams.env;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;

  mongoInstance = getMongo(ctx);
  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  const expenseCollection = await mongoInstance.getCollection("Expense");
  const orgsCollection = await mongoInstance.getCollection("Organization");

  for (const expenseID of expenseIds) {
    try {
      const expense = await expenseCollection.findOne({ "_id.ID": toMongoUUID(expenseID) });
      if (!expense) throw "Can`t find an expense";
      // @ts-expect-error TS2564
      const org = await orgsCollection.findOne({ _id: expense._id.orgID });
      if (
        org?.partnerFields?.dwolla?.isDirectReimbursable &&
        org?.partnerFields?.dwolla?.fundingSources?.[0]
      ) {
        const [user] = await dbClient.read<IUserWithData>(usersTableName, {
          key: {
            key: expense.user?.userID?.ID,
          },
        });
        if (user?.integrationInfo?.dwolla?.fundingSources?.[0]) {
          const cadence = org["partnerFields"].dwolla?.paymentSchedule;
          const paymentDateTime = getPaymentDate(new Date(dateToEvalFrom), cadence || "bimonthly");
          const filter = { "_id.ID": toMongoUUID(expenseID) };
          fileLogger.logger(
            `assigning paymentDate for expense: ${JSON.stringify(
              { expenseID, paymentDateTime },
              null,
              4,
            )}`,
          );
          if (!dryRun) {
            await expenseCollection
              .findOneAndUpdate(filter, {
                $set: { "fields.reimbursement.scheduledPaymentDateTime": paymentDateTime },
              })
              .catch((e) => {
                fileLogger.logger(JSON.stringify(e, null, 2));
                throw e;
              });
            fileLogger.logger("Expense was updated");
          }
        } else {
          throw `Failed to proccess user with id = ${user?.ID}`;
        }
      } else {
        throw `Failed to proccess org with id = ${org?.id}`;
      }
    } catch (err) {
      fileLogger.logger(
        `Failed to proccess expense id = ${JSON.stringify(expenseID)} ${JSON.stringify(
          err,
          null,
          4,
        )}`,
      );
    }
  }

  await MongoInstance.close();
};

function getPaymentDate(
  paramNow: Date,
  params: string | { cadence: string; value?: number },
): string | null {
  let now = paramNow;
  const CENTRAL_CUTOFF_TIME = 14;
  const [cadence, value] =
    typeof params === "string" ? [params, null] : [params.cadence, params.value];

  let payday: Date;

  switch (cadence) {
    case "bimonthly":
    case "firstAndFifteenth": {
      const year = now.getUTCFullYear();
      const month = now.getUTCMonth();
      let tzOffset: number =
        dateFnTz.getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 1, 12))) /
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
        dateFnTz.getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 15, 12))) /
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

    case "fifteenthAndLast": {
      const year = now.getUTCFullYear();
      const month = now.getUTCMonth();
      const tzOffset: number =
        dateFnTz.getTimezoneOffset("America/Chicago", new Date(Date.UTC(year, month, 15, 12))) /
        60 /
        60 /
        1000;

      const thisFifteenth = new Date(Date.UTC(year, month, 15, CENTRAL_CUTOFF_TIME - tzOffset));
      if (now < thisFifteenth) {
        return thisFifteenth.toISOString();
      }

      payday = dateFn.lastDayOfMonth(thisFifteenth);
      break;
    }

    case "daily": {
      const cutoffTime = dateFnTz.zonedTimeToUtc(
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

    case "monthly": {
      const fnCutoff: (Date) => Date = (d) => {
        const lastDay = dateFn.lastDayOfMonth(d).getUTCDate();
        // @ts-expect-error TS2564
        const day = value <= lastDay ? value : lastDay;
        const cutoffTimeString = `${d.getFullYear()}-${("0" + (d.getMonth() + 1)).slice(-2)}-${(
          "0" + day
        ).slice(-2)} ${CENTRAL_CUTOFF_TIME}:00:00`;
        const cutoffTime = dateFnTz.zonedTimeToUtc(cutoffTimeString, "America/Chicago");
        return cutoffTime;
      };

      const cutoffTime = fnCutoff(now);

      if (now < cutoffTime) {
        return cutoffTime.toISOString();
      }

      const nextMonth = fnCutoff(dateFn.startOfMonth(dateFn.addMonths(now, 1)));
      return nextMonth.toISOString();
    }

    case "tomorrow": {
      payday = dateFn.addDays(now, 1);
      break;
    }

    case "weekly": {
      // Day:  0  1  2  3  4  5  6
      // DoW: Su Mo Tu We Th Fr Sa
      // 2^n: 64 32 16  8  4  2  1
      const dayPower: number[] = [64, 32, 16, 8, 4, 2, 1];
      let day: number = dateFn.getDay(now);
      const cutoffTime = dateFnTz.zonedTimeToUtc(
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
      let nextDay;
      for (let i = 0; i < 7; i++) {
        const offsetDay = (i + day) % 7;
        // @ts-expect-error TS2564
        if ((value & dayPower[offsetDay]) !== 0) {
          nextDay = offsetDay as dateFn.Day;
          break;
        }
      }

      if (nextDay === undefined) {
        return null;
      }

      payday = dateFn.nextDay(now, nextDay);
      break;
    }

    case "now": {
      return now.toISOString();
    }

    default:
      return null;
  }

  const localOffset: number =
    dateFnTz.getTimezoneOffset("America/Chicago", payday) / 60 / 60 / 1000;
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

void main();
