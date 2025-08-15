import _ from "lodash";

import type { IExpense } from "@core/center-sdk";
import { FeatureTogglesV2, type IContext } from "@core/common";

import { Expenses } from "./Expenses";
import { BulkOperation } from "./jobTypes/genericBulkOperation";
import type { HandleSNSMessageInput, ISNSEventHandler } from "./types";

type ProcessRecordsInput = {
  days: number;
  formID: string;
  orgID: string;
  statusesToProcess: string;
};

export class ReimbursementRateUpdate implements ISNSEventHandler {
  snsTopics = ["eventbus-form-activate"];

  handleSNSMessage(ctx: IContext, { message }: HandleSNSMessageInput): Promise<void> {
    return ReimbursementRateUpdate.processRecords(ctx, {
      orgID: ctx.user.orgID,
      formID: message.formID,
      statusesToProcess: message.statuses,
      days: message.days,
    });
  }

  static async processRecords(
    ctx: IContext,
    { orgID, formID, statusesToProcess, days }: ProcessRecordsInput,
  ) {
    ctx.logger.verbose(`Getting all expenses for orgID: ${orgID}`);

    let status = "unsubmitted,readyToSubmit,submitted";

    if (!_.isEmpty(statusesToProcess)) {
      status = statusesToProcess;
    }

    let daysInThePast = 90;

    if (!_.isEmpty(days)) {
      daysInThePast = days;
    }

    const filter = "isMileage[eq]:true";
    const expenses: IExpense[] | null = await Expenses.getExpenses(ctx, {
      orgID,
      days: daysInThePast,
      expenseidsonly: false,
      status,
      filter,
    }).catch((error) => {
      ctx.logger.error(`Error getting expense IDs for orgID: ${orgID}`, { error });
    });

    if (!_.isNil(expenses)) {
      ctx.user.orgID = orgID;
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx as IContext);

      const expensesToBeUpdated: IExpense[] = [];
      for (const expense of expenses) {
        const distance = expense.customFields?.distance ?? expense.fields?.mileage?.distance;
        if (_.isNil(distance)) {
          continue;
        }

        const policyForm: any = await Expenses.getExpensePolicyForm(expense.ID, ctx).catch(
          (error) => {
            ctx.logger.error(`Error getting Policy Form ${formID}`, { error });
          },
        );

        if (_.isNil(policyForm) || _.isNil(policyForm.fields)) {
          continue;
        }

        const mileageProperties = new Set(["customFields.distance", "fields.mileage.distance"]);
        const distanceField = policyForm.fields.find(({ property }) =>
          mileageProperties.has(property),
        );
        const rate = distanceField?.calculatedProperties?.[0]?.rate;

        if (_.isNil(rate)) {
          continue;
        }

        const mileageRate = rate / 100;
        const newCalculatedAmount = Math.round((mileageRate * distance) / 100);
        ctx.logger.verbose(`Current expense id: ${expense.ID}`);
        ctx.logger.verbose(`Current expense amount: ${expense.amount}`);
        ctx.logger.verbose(`New calculated expense amount: ${newCalculatedAmount}`);

        if (expense.amount !== newCalculatedAmount) {
          expense.amount = newCalculatedAmount;
          expensesToBeUpdated.push(expense);
        }
      }

      if (expensesToBeUpdated === undefined || expensesToBeUpdated.length === 0) {
        ctx.logger.verbose("No expenses to be updated");
      } else {
        ctx.logger.verbose(
          `Expenses to be Updated ID ${JSON.stringify(expensesToBeUpdated.map((e) => e.ID))}`,
        );
        ctx.logger.verbose(
          `Creating reimbursementRateChange job for expenses for orgID: ${orgID}`,
          `${expensesToBeUpdated.length} expenses`,
        );
        const requestBody = {
          operationType: "reimbursementRateChange",
          operations: expensesToBeUpdated.map((expense) => ({
            ID: expense.ID,
            amount: expense.amount,
          })),
        };

        try {
          await BulkOperation.start_private(requestBody, ctx);
          ctx.logger.verbose(
            `Successfully created reimbursementRateChange job for orgID: ${orgID}`,
          );
        } catch (error) {
          ctx.logger.error("Error creating job in reimbursementRateChange", { error });

          throw error;
        }
      }
    }
  }
}
