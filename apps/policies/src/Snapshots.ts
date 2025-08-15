import type { IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

export type IPolicyRecord = {
  ID: string;
  createdDateTime: string;
  creator: string;
  description: string;
  isDeleted: boolean;
  orgID: string;
};

export enum PolicyItemName {
  RULES = "Rules",
  POLICIES = "Policies",
  EVENT_STORE = "EventStore",
}

export class Snapshots {
  static async getItemBy(
    itemID: string,
    itemName: PolicyItemName,
    ctx: IContext,
  ): Promise<IPolicyRecord> {
    try {
      return await getDBClient(ctx).get<IPolicyRecord>(itemName, { ID: itemID });
    } catch (err) {
      ctx.logger.error(`Unexpected error getting item's ${itemID} snapshot.`, { error: err });
      // @ts-expect-error TS2322
      return null;
    }
  }

  static async getAllByType({
    orgID,
    type,
    itemName,
    ctx,
    showDeleted = false,
  }: {
    ctx: IContext;
    itemName: PolicyItemName;
    orgID: string;
    type: string;
    showDeleted?: boolean;
  }): Promise<IPolicyRecord[]> {
    try {
      ctx.logger.verbose(`Getting ${itemName} in org: ${orgID}, type: ${type}`);

      if (!orgID) {
        ctx.logger.error("Missing orgID!");
        return [];
      }

      const indexName = itemName === PolicyItemName.RULES ? "orgID-type-index" : "orgID-index";

      const keyValuePairs = {
        orgID,
      };
      if (type) {
        // If we ever want to support conditions other than EQ (e.g. to differentiate expenses by type),
        // we will need to rearrange how we do this comparison, and possibly use a different index because
        // range keys don't support the IN comparison operator, nor does DynamoDB allow use of index keys
        // within a query filter.
        keyValuePairs["type"] = type;
      }

      const filterValuePairs = {};
      if (!showDeleted) {
        filterValuePairs["isDeleted"] = false;
      }

      try {
        return await getDBClient(ctx).read<IPolicyRecord>(itemName, {
          indexName,
          key: keyValuePairs,
          filter: filterValuePairs,
        });
      } catch (err) {
        ctx.logger.error(`Unexpected error getting ${itemName} snapshot with type: ${type}.`, {
          error: err,
        });
        return [];
      }
    } catch (err) {
      ctx.logger.error(`Unexpected error getting ${itemName} items.`, { error: err });
      return [];
    }
  }
}
