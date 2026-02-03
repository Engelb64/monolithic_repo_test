import _ from "lodash";
import type { Document, Filter, UpdateFilter, UpdateResult } from "mongodb";

import { ReimbursementStatus } from "@core/center-sdk";
import { CIDError, type IContext } from "@core/common";
import {
  DefaultTransformer,
  fromMongoUUID,
  MongoInstance,
  stringifyMongo,
  toDate,
  toMongoUUID,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import type {
  FindDwollaTransferParams,
  FindTransfersResult,
  IDwollaPayment,
  IDwollaTransfer,
  IEmailNotification,
  ITransferSummary,
  MongoDwollaPayment,
  MongoDwollaTransferDoc,
} from "./types";

export enum TransferAction {
  Make = "make",
  Cancel = "cancel",
}

class DwollaTransferTransformer extends DefaultTransformer<IDwollaTransfer> {
  private readonly dateFields = [
    "createdDateTime",
    "updatedDateTime",
    "postedDateTime",
    "expiresOn",
    "lastStatusEventDateTime",
    "retryOf.createdDateTime",
    "errorDetails.errorDateTime",
  ] as const;

  private readonly uuidFields = [
    "destinationFundingSourceId",
    "sourceFundingSourceId",
    "batchID",
    "transactionID",
  ] as const;

  private readonly uuidKeyFields = ["retriedByTransferID", "retryOf.transferID"] as const;
  private readonly stringKeyFields = ["spender.userID", "createdBy.userID"] as const;
  private orgUUID: MongoUUID;

  constructor(ctx: IContext) {
    super(ctx, "ID");
    this.orgID = ctx.user.orgID;
    this.orgUUID = toMongoUUID(this.orgID);
  }

  public toUUIDKeyField(key: string): any {
    return {
      ID: toMongoUUID(key),
      orgID: this.orgUUID,
    };
  }

  public toStringKeyField(key: string): any {
    return {
      ID: key,
      orgID: this.orgUUID,
    };
  }

  public toMongoDoc(transfer: Partial<IDwollaTransfer>): MongoDwollaTransferDoc {
    const mongoDoc = super.toMongoDoc(transfer) as MongoDwollaTransferDoc;

    if (!mongoDoc) return mongoDoc;

    // fixup date fields
    for (const property of this.dateFields) {
      const value = _.get(transfer, property);
      if (value) {
        _.set(mongoDoc, property, toDate(value));
      }
    }

    // fixup uuid Key fields
    for (const property of this.uuidKeyFields) {
      const key = _.get(transfer, property);
      if (key) {
        _.set(mongoDoc, property, this.toUUIDKeyField(key));
      }
    }

    // fixup uuid fields
    for (const property of this.uuidFields) {
      const key = _.get(transfer, property);
      if (key) {
        _.set(mongoDoc, property, toMongoUUID(key));
      }
    }

    // fixup string key fields
    for (const property of this.stringKeyFields) {
      const key = _.get(transfer, property);
      if (key) {
        _.set(mongoDoc, property, this.toStringKeyField(key));
      }
    }

    // fixup expense IDs
    if (mongoDoc.expenses) {
      for (const expense of mongoDoc.expenses) {
        expense.ID = this.toUUIDKeyField(expense.ID as unknown as string);
      }
    }

    mongoDoc.isStandardClearing = Object.prototype.hasOwnProperty.call(
      transfer,
      "isStandardClearing",
    )
      ? transfer.isStandardClearing
      : true;

    // Ensure that certain required partialFilterExpression fields have explicit null values
    mongoDoc.expiresOn ??= null;
    mongoDoc.retriedByTransferID ??= null;

    // Created/updated must have values
    if (!mongoDoc.createdDateTime) {
      mongoDoc.createdDateTime = new Date();
    }
    mongoDoc.updatedDateTime = new Date();

    // Add a searchable date to improve the "summary transfers" query
    mongoDoc._search = {
      lastEventOrCreatedDate: mongoDoc.lastStatusEventDateTime || mongoDoc.createdDateTime,
    };

    return mongoDoc;
  }

  public fromMongoDoc(doc: Document): IDwollaTransfer | null {
    const mongoDoc = doc as MongoDwollaTransferDoc;
    const transfer = super.fromMongoDoc(mongoDoc);
    if (!transfer) {
      return transfer;
    }

    // fixup date fields
    for (const property of this.dateFields) {
      const value = _.get(mongoDoc, property);
      if (value) {
        _.set(transfer, property, value.toISOString());
      }
    }

    // fixup uuid key fields
    for (const property of this.uuidKeyFields) {
      const key = _.get(mongoDoc, property);
      if (key?.ID) {
        _.set(transfer, property, fromMongoUUID(key.ID));
      }
    }

    // fixup uuid key fields
    for (const property of this.uuidFields) {
      const key = _.get(mongoDoc, property);
      if (key) {
        _.set(transfer, property, fromMongoUUID(key));
      }
    }

    // fixup the string key fields
    for (const property of this.stringKeyFields) {
      const key = _.get(mongoDoc, property);
      if (key) {
        _.set(transfer, property, key.ID);
      }
    }

    // fixup expense IDs
    const expenses: MongoDwollaPayment[] = mongoDoc.expenses || [];
    for (const [i, expense] of expenses.entries()) {
      // @ts-expect-error TS2532
      transfer.expenses[i].ID = fromMongoUUID(expense.ID.ID);
    }

    // @ts-expect-error TS2322
    transfer.isStandardClearing = Object.prototype.hasOwnProperty.call(
      mongoDoc,
      "isStandardClearing",
    )
      ? mongoDoc.isStandardClearing
      : true;

    // Remove forced-null
    if (transfer.expiresOn === null) {
      delete transfer.expiresOn;
    }
    if (transfer.retriedByTransferID === null) {
      delete transfer.retriedByTransferID;
    }

    return transfer;
  }

  /**
   * Ensures that an update sets any additional properties needed to
   * keep the document consistent.
   */
  public toUpdateDoc(update: UpdateFilter<Document>): UpdateFilter<Document> {
    update["$set"] ??= {};

    if (update["$set"].lastStatusEventDateTime) {
      update["$set"]["_search.lastEventOrCreatedDate"] = update["$set"].lastStatusEventDateTime;
    } else if (update["$set"].createdDateTime) {
      update["$set"]["_search.lastEventOrCreatedDate"] = update["$set"].createdDateTime;
    }

    update["$set"].updatedDateTime = new Date();

    return update;
  }
}

export class MongoDwollaTransfer {
  private _wrapper: MongoWrapper<IDwollaTransfer> | undefined = undefined;
  private _transformer: DwollaTransferTransformer;

  constructor(private ctx: IContext) {
    this._transformer = new DwollaTransferTransformer(ctx);
  }

  public get transformer(): DwollaTransferTransformer {
    return this._transformer;
  }

  private async getWrapper(): Promise<MongoWrapper<IDwollaTransfer>> {
    if (!this._wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new CIDError("MongoInstance instance was not initialized on ctx");
      }
      const instance = this.ctx.params.MongoInstance as MongoInstance;
      this._wrapper = await instance.getWrapper("DwollaTransfer", this.transformer);
    }
    return this._wrapper;
  }

  async findTransfers(params: FindDwollaTransferParams): Promise<FindTransfersResult> {
    const { limit = 0, offset: skip = 0, pipeline } = params;
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> =
      pipeline?.length && pipeline.length > 0 ? { $and: pipeline } : {};
    const transfers = await wrapper.findArray(
      { ...filter },
      { sort: { updatedDateTime: -1 }, limit, skip },
    );
    const transfersCount = await wrapper.countDocuments({ ...filter });
    return { transfers: transfers as IDwollaTransfer[], transfersCount };
  }

  async findOneTransferByID(transferID: string): Promise<IDwollaTransfer> {
    const wrapper = await this.getWrapper();
    const document = await wrapper.findByID(transferID);

    return document!;
  }

  async updateTransferByID(transferID: string, updates: Record<string, unknown>) {
    const setFields = {};
    const updateFilter: Document = { $set: setFields };
    for (const [key, value] of Object.entries(updates)) {
      if (key === "status" && value === ReimbursementStatus.paidIndirect) {
        setFields["paymentDateTime"] = new Date();
      }
      setFields[key] = value;
    }

    return await this.updateByID(transferID, updateFilter);
  }

  async createTransfer(transfer: IDwollaTransfer): Promise<IDwollaTransfer> {
    const wrapper = await this.getWrapper();
    return await wrapper.insert(transfer);
  }

  async findTransfersByExpenseID(expenseID: string): Promise<IDwollaTransfer[]> {
    const wrapper = await this.getWrapper();
    const document = await wrapper.findArray({
      "expenses.ID": { ID: toMongoUUID(expenseID), orgID: toMongoUUID(this.ctx.user.orgID) },
      expiresOn: null,
      retriedByTransferID: null,
    });
    return document as IDwollaTransfer[];
  }

  async updateByID(
    transferID: string,
    update: UpdateFilter<Document>,
    condition?: Document,
  ): Promise<UpdateResult> {
    const wrapper = await this.getWrapper();

    const _id = this.transformer.getMongoID(transferID);
    const query: Document = condition ? { ...condition, _id } : { _id };

    return await wrapper.update(query, this.transformer.toUpdateDoc(update));
  }

  async deleteTransferByID(transferID: string): Promise<void> {
    if (!(this.ctx.env === "prod")) {
      const wrapper = await this.getWrapper();
      await wrapper.hardDeleteByID(transferID);
    }
  }

  async deleteAllTransfers(): Promise<void> {
    if (!(this.ctx.env === "prod")) {
      const wrapper = await this.getWrapper();
      await wrapper.hardDeleteAll();
    }
  }

  public async withTransaction(fn: any, options?: any): Promise<Document | undefined> {
    const wrapper = await this.getWrapper();
    return await wrapper.withTransaction(fn, options);
  }

  /**
   * findExpensesForReport provides an array of expenses from its transfers
   * Will included transfer and org info on each expenses
   *
   * @param orgID ID of the org to query
   * @param from the dateTime to look back from (inclusive)
   * @param to the dateTime to look until (not inclusive)
   * @returns an array of transfers with expenses and org info from grouping
   */
  public async findExpensesForReport({
    orgID,
    from,
    to,
  }: {
    from: Date;
    orgID: string;
    to: Date;
  }): Promise<Document[]> {
    const wrapper = await this.getWrapper();
    const result = await wrapper.aggregateArray(getPipelineForExpenses({ orgID, from, to }));
    return result;
  }

  /**
   * sumTransfersRange totals transfers within a given time range. It will then group expenses
   * by status and return those along with the summed totals from associated expenses.
   *
   * The query only considers expenses that are one of:
   *   a. successful payments
   *   b. failed payments
   *   c. retried payments
   *
   * If a batch ID is provided, it will also include the transfers that are a part of that batch.
   *
   * Note: Code comments dating back to 2023 suggest that batchID was supposed to override the date range.
   * However, as of 2024-10-09, no one remembers what the correct behavior should be. In the interest of
   * preventing customer confusion, this documentation has been updated to reflect existing behavior and
   * include this comment. If this behavior ever changes, please remove this paragraph and associated
   * references in Dwolla.summarizeTransferNotification().
   *
   * @param orgID ID of the org to query
   * @param from the datetime to look back from (inclusive)
   * @param to the datetime to look until (not inclusive)
   * @param batchID the batchID of the most recent transfer created. If provided, that batch will be included
   *                in the aggregated result.
   * @returns an array of transfer totals by status
   */
  public async sumTransfersRange(
    orgID: string,
    { from, to, batchID }: { from: Date; to: Date; batchID?: string },
  ): Promise<ITransferSummary[]> {
    const pipeline: Document[] = [
      {
        $match: {
          "_id.orgID": toMongoUUID(orgID),
          expiresOn: null,
          $or: [
            // It matches the (optional) batchID (even if outside the date range)
            ...(batchID ? [{ batchID: toMongoUUID(batchID) }] : []),
            // ... or is the expected kind of transfer and falls within the requested time range
            {
              "_search.lastEventOrCreatedDate": { $gte: from, $lt: to },
              $or: [
                // 1. it's a retry
                {
                  retryOf: { $ne: null },
                  retriedByTransferID: null,
                },
                // 2. its status has been updated with either success or failure.
                {
                  status: {
                    $in: [ReimbursementStatus.paidDirect, ReimbursementStatus.paymentError],
                  },
                },
              ],
            },
          ],
        },
      },
      { $group: { _id: "$status", totalAmount: { $sum: "$totalAmount" } } },
      { $project: { status: "$_id", totalAmount: 1, _id: 0 } },
    ];

    // TODO: switch this to verbose after FIR-266 is closed
    this.ctx.logger.info(
      `Aggregating transfers for ${orgID} from ${String(from)} to ${String(to)}${
        batchID ? ` including ${batchID}` : ""
      }.`,
      { pipeline: stringifyMongo(pipeline) },
    );

    const wrapper = await this.getWrapper();
    const result = await wrapper.aggregateArray(pipeline);
    return result as ITransferSummary[];
  }

  public async queryForDuplicatePayments(
    expenses: IDwollaPayment[],
    ctx: IContext,
  ): Promise<string[]> {
    const orgUUID = toMongoUUID(ctx.user.orgID);
    const expenseIDs = expenses.map((e) => {
      return {
        ID: toMongoUUID(e.ID),
        orgID: orgUUID,
      };
    });
    const query = {
      "expenses.ID": { $in: expenseIDs },
      status: { $nin: [ReimbursementStatus.paymentError, ReimbursementStatus.paymentCancelled] },
      retriedByTransferID: null,
      expiresOn: null,
    };
    const wrapper = await this.getWrapper();
    const result = await wrapper.findArray(query);

    return result.map((r) => r.ID);
  }
}

export class MongoNotification {
  private static instance: MongoInstance;

  private static async getWrapper(ctx: IContext): Promise<MongoWrapper<Document>> {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    const transformer = new DefaultTransformer(ctx, "ID", ctx.user.orgID);
    return await this.instance.getWrapper("Notification", transformer);
  }

  static async getOrgNotificationByOrgID(ctx: IContext): Promise<IEmailNotification[]> {
    try {
      const wrapper = await this.getWrapper(ctx);
      const orgNotifications = await wrapper.findByID(ctx.user.orgID);
      return orgNotifications?.data || [];
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("Cannot find any org notifications", { error });
      throw error;
    }
  }
}
const getPipelineForExpenses = ({
  orgID,
  from,
  to,
}: {
  from: Date;
  orgID: string;
  to: Date;
}): Document[] => {
  return [
    {
      $match: {
        "_id.orgID": toMongoUUID(orgID),
        updatedDateTime: {
          $gte: toDate(from),
          $lt: toDate(to),
        },
        expiresOn: null,
        retriedByTransferID: null,
      },
    },
    {
      $lookup: {
        from: "Organization",
        localField: "_id.orgID",
        foreignField: "_id",
        as: "orgDetails",
        pipeline: [
          {
            $project: {
              name: 1,
              _id: 0,
            },
          },
        ],
      },
    },
    {
      $addFields: {
        orgName: {
          $arrayElemAt: ["$orgDetails.name", 0],
        },
      },
    },
    {
      $unwind: "$expenses",
    },
    {
      $lookup: {
        from: "Expense",
        localField: "expenses.ID.ID",
        foreignField: "_id.ID",
        as: "expenseDetails",
      },
    },
    {
      $addFields: {
        expenseDetails: {
          $arrayElemAt: ["$expenseDetails", 0],
        },
      },
    },
    {
      $project: {
        _id: 0,
        expenseID: "$expenseDetails._id.ID",
        userID: "$expenseDetails.user.userID.ID",
        amount: "$expenseDetails.amount",
        expenseStatus: "$expenseDetails.status",
        reimbursementStatus: "$expenseDetails.fields.reimbursement.status",
        submittedDateTime: "$expenseDetails.submittedDateTime",
        approvedDateTime: "$expenseDetails.approvedDateTime",
        orgID: "$_id.orgID",
        orgName: 1,
        transferID: "$_id.ID",
        transferTotalAmount: "$totalAmount",
        transferStatus: "$status",
        transferUpdatedDateTime: "$updatedDateTime",
        transferScheduledPaymentDateTime:
          "$expenseDetails.fields.reimbursement.scheduledPaymentDateTime",
      },
    },
  ];
};
