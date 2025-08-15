import { Expenses, Receipts, TravelDataUtils, type IBooking } from "@core/center-sdk";
import { ApiResponse, CIDError, ContentType, Utils, type IContext } from "@core/common";
import type { SQSClient } from "@core/sqs";

export type TMCReceiptMessage = {
  data: Partial<IBooking>;
  orgID: string;
};

export class TMCReceipt {
  static async processReceiptSync(ctx: IContext, data: IBooking): Promise<ApiResponse> {
    const { ID, expenseID, orgID } = data;
    if (!expenseID) {
      throw ApiResponse.serverError("expenseID is required for getting expense");
    }
    // set ctx orgID so everything works properly
    ctx.user.orgID = orgID;
    ctx.logger.verbose("Process TMC Receipt Sync", { bookingID: ID, expenseID, orgID });
    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          expenseID,
          orgID,
        });
        if (!expense) {
          throw ApiResponse.notFound(`Expense with ID: ${expenseID} does not exist`);
        }
        // @ts-expect-error TS2345
        const receipt = await TravelDataUtils.getReceipt(ctx, ID, expense.orgID);
        const uploadUrl = await Receipts.getUploadUrl(ctx, expense.ID, true);
        if (receipt && uploadUrl) {
          await Receipts.uploadReceipt(uploadUrl, receipt);
          // Check typesOfReceipts for expense
          const typesOfReceipts = expense.typesOfReceipts ?? [];
          if (!typesOfReceipts.includes(ContentType.pdf)) {
            typesOfReceipts.push(ContentType.pdf);
            ctx.logger.verbose("Update typesOfReceipts", {
              expenseID: expense.ID,
              typesOfReceipts,
            });
            await Expenses.updateTypesOfReceipts(expense.ID, typesOfReceipts, ctx);
          }
        }
        ctx.logger.verbose(
          `TMC receipt for bookingID ${ID} successfully attached to expense ${expenseID}`,
        );
      },
      (ex) => {
        return ex.code === "TimeoutError";
      },
      3,
    ).catch((err) => {
      const error = new CIDError("Attach TMC Receipt Error", {
        cause: err,
        details: {
          orgID,
          expenseID,
          bookingID: ID,
        },
      });
      ctx.logger.error(String(error.message), { error });
      return ApiResponse.serverError();
    });
    return ApiResponse.noContent();
  }

  static async sendToDLQ(data: IBooking, orgID: string, ctx: IContext) {
    const sqsClient: SQSClient = (ctx as any).params?.TMCReceiptDLQClient;
    const message: TMCReceiptMessage = {
      orgID,
      data,
    };

    await sqsClient.send(message);
  }

  static async triggerReceiptDownload(data: IBooking, orgID: string, ctx: IContext) {
    const sqsClient: SQSClient = (ctx as any).params?.TMCReceiptSQSClient;
    const message: TMCReceiptMessage = {
      orgID,
      data,
    };

    await sqsClient.send(message);
  }
}
