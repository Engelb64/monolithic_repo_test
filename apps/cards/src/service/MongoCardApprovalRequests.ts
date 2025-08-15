import type { Document } from "mongodb";
import { v4 } from "uuid";

import {
  CardApprovalRequestStatus,
  CardBehavior,
  CardFormat,
  type ICardApprovalRequest,
  type ICardInfo,
} from "@core/cards-sdk";
import type { IContext } from "@core/common";
import { DefaultTransformer, MongoInstance, type MongoWrapper } from "@core/mongo";

export enum SortOrder {
  DESC = -1,
  ASC = 1,
}

export type CardApprovalRequestChanges = Partial<Omit<ICardApprovalRequest, "ID">>;

type SearchCardApprovalRequestsInput = {
  orgID: string;
  requestedForIDs: string[];
  statuses: CardApprovalRequestStatus[];
};

type UpdateCardApprovalRequestInput = {
  changes: CardApprovalRequestChanges;
  orgID: string;
  requestID: string;
};

export class CardApprovalRequestTransformer extends DefaultTransformer<ICardApprovalRequest> {
  public toMongoDoc(obj: Partial<ICardApprovalRequest>): Document {
    const etl: Document = {
      ...obj,
    };

    // Ensure we set cardBehavior values for legacy data
    if (!etl.cardInfo.cardBehavior) {
      etl.cardInfo.cardBehavior = CardBehavior.standard;
    }

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ICardApprovalRequest | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }

    // Ensure we set cardBehavior values for outdated client interactions not providing it
    if (!etl.cardInfo.cardBehavior) {
      etl.cardInfo.cardBehavior = CardBehavior.standard;
    }

    return etl;
  }
}

export class MongoCardApprovalRequests {
  private static instance: MongoInstance | undefined = undefined;

  private static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    this.instance.setCtx(ctx);
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private static async getCardApprovalRequestWrapper(
    ctx: IContext,
    orgID: string,
  ): Promise<MongoWrapper<ICardApprovalRequest>> {
    const instance = this.getInstance(ctx);
    const transformer = new CardApprovalRequestTransformer(ctx, "ID", orgID);
    return await instance.getWrapper("CardApprovalRequests", transformer);
  }

  static async createCardApprovalRequest(
    ctx: IContext,
    orgID: string,
    cardApprovalRequest: { cardInfo: ICardInfo; requestor: string; purpose?: string },
  ): Promise<ICardApprovalRequest> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);
    try {
      const request: ICardApprovalRequest = {
        ID: v4(),
        requestedDateTime: new Date(),
        // @ts-expect-error TS2322
        processedAt: null,
        status: CardApprovalRequestStatus.InReview,
        requestor: cardApprovalRequest.requestor,
        cardInfo: {
          ...cardApprovalRequest.cardInfo,
          cardFormat: cardApprovalRequest.cardInfo.cardFormat ?? CardFormat.physical,
        },
      };

      if (cardApprovalRequest.purpose) request.purpose = cardApprovalRequest.purpose;

      return await wrapper.insert(request);
    } catch (err) {
      ctx.logger.error(
        `Failed to insert card approval request from ${cardApprovalRequest.requestor} to MongoDB`,
        { error: err },
      );
      throw err;
    }
  }

  static async getCardApprovalRequestsByStatuses(
    ctx: IContext,
    orgID: string,
    statuses: CardApprovalRequestStatus[],
  ): Promise<ICardApprovalRequest[]> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);

    return await wrapper.findArray(
      { status: { $in: statuses } },
      {
        sort: [
          ["processedAt", SortOrder.DESC],
          ["requestedDateTime", SortOrder.DESC],
        ],
      },
    );
  }

  static async searchCardApprovalRequests(
    ctx: IContext,
    { orgID, requestedForIDs, statuses }: SearchCardApprovalRequestsInput,
  ): Promise<ICardApprovalRequest[]> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);

    return await wrapper.findArray(
      {
        $and: [{ "cardInfo.userID": { $in: requestedForIDs } }, { status: { $in: statuses } }],
      },
      {
        sort: [
          ["processedAt", SortOrder.DESC],
          ["requestedDateTime", SortOrder.DESC],
        ],
      },
    );
  }

  static async getCardApprovalRequestByID(
    ctx: IContext,
    orgID: string,
    requestID: string,
  ): Promise<ICardApprovalRequest> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);

    // @ts-expect-error TS2322
    return await wrapper.findByID(requestID);
  }

  static async updateCardApprovalRequest(
    ctx: IContext,
    { orgID, requestID, changes }: UpdateCardApprovalRequestInput,
  ): Promise<void> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);

    await wrapper.updateByID(requestID, {
      $set: changes,
    });
  }

  static async deleteCardApprovalRequest(
    ctx: IContext,
    orgID: string,
    requestID: string,
  ): Promise<void> {
    const wrapper = await this.getCardApprovalRequestWrapper(ctx, orgID);
    await wrapper.deleteByID(requestID);
  }
}
