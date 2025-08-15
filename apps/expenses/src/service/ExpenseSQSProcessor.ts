import type { SQSRecord } from "aws-lambda";
import _ from "lodash";

import { EventType, type ExpenseSQSRecordMessage, type IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { ApiResponse, type IApiResponse } from "@core/service";

import {
  Expenses,
  type GetExpenseUpdatesHandler,
  type UpdateExpenseInternallyInput,
} from "./Expenses";

export class ExpenseSQSProcessor {
  static unpack(record: SQSRecord, ctx: IContext): ExpenseSQSRecordMessage {
    const msgBody = _.get(record, "body", {} as any);
    const body = typeof msgBody === "string" ? JSON.parse(msgBody) : msgBody;

    const wrappedEnvelopedBody = _.get(body, "body", null);
    const envelopedBody: any =
      typeof wrappedEnvelopedBody === "string"
        ? JSON.parse(wrappedEnvelopedBody)
        : wrappedEnvelopedBody;
    ctx.logger.verbose("Enveloped body:", { envelopedBody });

    return envelopedBody;
  }

  static async updateExpenseWrapper(
    message: ExpenseSQSRecordMessage,
    ctx: IContext,
    getUpdates: GetExpenseUpdatesHandler,
  ) {
    //GetExpenseUpdatesHandler
    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    const expense = await Expenses.getByID(ctx, {
      orgID,
      expenseID: message.entityID,
    });
    if (!expense) throw ApiResponse.notFound("Invalid expense ID.");

    const updateExpenseInput: UpdateExpenseInternallyInput = {
      expense,
      includePolicyForm: true,
      suppressEvents: false,
      body: message.payload,
      orgID: message.orgID,
    };
    try {
      return await Expenses.update(ctx, {
        updateExpenseInput,
        getUpdatesFunc: getUpdates,
      });
    } catch (err) {
      ctx.logger.error(`Can't update ${message.entityID} expense `, {
        error: err,
        entityID: message.entityID,
        expenseID: message.payload.ID, // log to ensure this matches entityID
        orgID: message.orgID,
      });
      return ApiResponse.invalidRequest({ error: err });
    }
  }

  static async start(message: ExpenseSQSRecordMessage, ctx: IContext): Promise<IApiResponse> {
    const body = _.get(message, "body", null);
    ctx.logger.verbose("Processing queue msg", { message, body });
    if (message.entityType !== "expense") {
      ctx.logger.error("Unknown entityType", { message });
      return ApiResponse.invalidParameter("entityType is not expense");
    }
    switch (message.eventType) {
      case EventType.update:
        return await ExpenseSQSProcessor.update(message, ctx);
      case EventType.create:
        return ExpenseSQSProcessor.create(message, ctx);
      case EventType.delete:
        return ExpenseSQSProcessor.delete(message, ctx);
      default:
        ctx.logger.error("Unknown eventType", { message });
        return ApiResponse.notFound();
    }
  }

  // works like API.updateExpense
  static async update(message: ExpenseSQSRecordMessage, ctx: IContext): Promise<IApiResponse> {
    // move the getUpdates from updateExpenseWrapper to Expenses.ts
    ctx.logger.verbose("Starting update", { message });
    return await ExpenseSQSProcessor.updateExpenseWrapper(
      message,
      ctx,
      async ({ expense, body: payload }) => {
        return await Expenses.getUpdates(ctx, expense, payload);
      },
    );
  }

  // works like API.createExpense
  static create(_payload: Partial<IExpense>, _ctx: IContext) {
    return ApiResponse.notImplemented();
  }

  // works like API.createExpense

  static delete(_payload: Partial<IExpense>, _ctx: IContext) {
    return ApiResponse.notImplemented();
  }
}
