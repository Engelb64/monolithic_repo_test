import _ from "lodash";

import { FormFieldItemType, Status, type IFormOrFieldRecord } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { getDBClient, type IAttributeMap, type IWriteItem } from "@core/dynamodb";

import type { IFormRecord } from "./Forms";

export enum SectionUIType {
  Airfare = "airfare",
  Booking = "booking",
  CarRental = "vehicleRental",
  ForexDetails = "forexDetails",
  Lodging = "hotel",
}

export type ISnapshotResponse = {
  [key in FormFieldItemType]?: IFormOrFieldRecord[];
};

type IEntry = {
  groupKey: string;
  type: FormFieldItemType;
};

export type IFilter = {
  orgID?: object;
  property?: string;
  status?: Status;
};

export const standardItemsOrgID = "0000";

export const formsFieldsTableName = "FormsFields";

const indexName = "orgID-index";

export class Snapshots {
  static standardItemsCache: IFormOrFieldRecord[];

  static async getItemsBy({
    itemID,
    ctx,
    status,
    standardOrgID = standardItemsOrgID,
    orgID = ctx.user.orgID,
  }: {
    ctx: IContext;
    itemID: string;
    orgID?: string;
    standardOrgID?: string;
    status?: Status;
  }): Promise<IFormOrFieldRecord[]> {
    const filter: IFilter = {
      orgID: {
        IN: [orgID, standardOrgID],
      },
    };
    if (!_.isNil(status)) {
      filter.status = status;
    }
    try {
      const data = await getDBClient(ctx).read<IFormOrFieldRecord>(formsFieldsTableName, {
        key: {
          ID: itemID,
        },
        filter,
      });
      data.sort((a, b) => {
        const timestampA = new Date(a.createdDateTime).getTime();
        const timestampB = new Date(b.createdDateTime).getTime();
        return timestampB - timestampA;
      });

      ctx.logger.verbose(`${data.length} items have been found by ID: ${itemID}`, { data });
      return data;
    } catch (err) {
      ctx.logger.error("Unexpected error getting items snapshot.", { error: err });

      // @ts-expect-error TS2322
      return null;
    }
  }

  static async getItemsByProperty(
    property: string,
    ctx: IContext,
    orgID: string,
  ): Promise<IFormOrFieldRecord[]> {
    const filter: IFilter = {
      property,
    };
    try {
      const data = await getDBClient(ctx).read<IFormOrFieldRecord>(formsFieldsTableName, {
        indexName,
        key: {
          orgID,
        },
        filter,
      });
      data.sort((a, b) => {
        const timestampA = new Date(a.createdDateTime).getTime();
        const timestampB = new Date(b.createdDateTime).getTime();
        return timestampB - timestampA;
      });

      ctx.logger.verbose(`${data.length} items have been found by property: ${property}`, { data });
      return data;
    } catch (err) {
      ctx.logger.error("Unexpected error getting items snapshot.", { error: err });

      // @ts-expect-error TS2322
      return null;
    }
  }

  /**
   * Parameters description:
   * standardSectionsSync - disables reading items from cache
   */
  static async getAllBy({
    orgID,
    includeDeletedFields,
    includeCenterManagedFields,
    ctx,
    filter,
    standardOrgID = standardItemsOrgID,
    standardSectionsSync,
    ignoreStandardItems,
  }: {
    ctx: IContext;
    includeCenterManagedFields: boolean;
    includeDeletedFields: boolean;
    orgID: string;
    filter?: IAttributeMap;
    ignoreStandardItems?: boolean;
    standardOrgID?: string;
    standardSectionsSync?: boolean;
  }): Promise<ISnapshotResponse> {
    try {
      ctx.logger.verbose(`Getting Forms/Fields items in org: ${orgID}`);

      if (!orgID) {
        ctx.logger.error("Missing orgID!");
        return {};
      }

      const keyValuePairs = {
        orgID,
      };

      let attributeFilter = includeDeletedFields
        ? undefined
        : {
            isDeleted: false,
            status: Status.Active,
          };

      if (filter) {
        attributeFilter = _.merge(attributeFilter, filter);
      }

      const res = {};
      const entities: IEntry[] = [
        {
          type: FormFieldItemType.FORM,
          groupKey: "name",
        },
        {
          type: FormFieldItemType.EXPORT_FORM,
          groupKey: "name",
        },
        {
          type: FormFieldItemType.FIELD,
          groupKey: "ID",
        },
        {
          type: FormFieldItemType.SECTION,
          groupKey: "name",
        },
        {
          type: FormFieldItemType.ACTION,
          groupKey: "ID",
        },
        {
          type: FormFieldItemType.MESSAGE,
          groupKey: "ID",
        },
      ];

      if (!Snapshots.standardItemsCache && !standardSectionsSync) {
        ctx.logger.verbose("Getting standard Forms/Fields items into cache");
        Snapshots.standardItemsCache = await getDBClient(ctx)
          .read<IFormOrFieldRecord>(formsFieldsTableName, {
            indexName,
            key: {
              orgID: standardOrgID,
            },
          })
          .catch((err) => {
            throw new Error(`Unexpected error getting standard snapshots. Error: ${err}`);
          });
      }

      const orgItems = await getDBClient(ctx).read<IFormOrFieldRecord>(formsFieldsTableName, {
        indexName,
        key: keyValuePairs,
        filter: attributeFilter,
      });

      const existedEntryTypeMap = new Set<FormFieldItemType>(entities.map((x) => x.type));
      let standardItems;
      if (standardSectionsSync) {
        // @ts-expect-error TS2322
        Snapshots.standardItemsCache = null;
        standardItems = await getDBClient(ctx)
          .read<IFormOrFieldRecord>(formsFieldsTableName, {
            indexName,
            key: {
              orgID: standardOrgID,
            },
          })
          .catch((err) => {
            throw new Error(`Unexpected error getting standard snapshots. Error: ${err}`);
          });
      } else {
        standardItems =
          Snapshots.standardItemsCache?.filter(
            (standardItem) =>
              (includeDeletedFields || standardItem.isDeleted !== true) &&
              !(includeCenterManagedFields === false && standardItem.isCenterManaged === true) &&
              existedEntryTypeMap.has(standardItem.type),
          ) || [];
      }

      const standardItemsMap = ignoreStandardItems ? [] : _.groupBy(standardItems, (x) => x.type);

      // Replace standard Forms/Fields with org-specific ones. Sort Forms by version
      let activeOrgItemsMap = {};
      if (orgID !== standardOrgID) {
        activeOrgItemsMap = _.groupBy(orgItems, "type");
      }

      entities.forEach((entity) => {
        res[entity.type] = _.values({
          ..._.keyBy(standardItemsMap[entity.type] || {}, entity.groupKey),
          ..._.keyBy(activeOrgItemsMap[entity.type], entity.groupKey),
        });
      });
      ctx.logger.verbose("Res", { res });
      return res;
    } catch (err) {
      ctx.logger.error("Unexpected error getting all Forms/Fields items.", { error: err });
      return {};
    }
  }

  static async writeEventAndSnapshot({
    orgID,
    entityType,
    eventType,
    item,
    snapshot,
    ctx,
  }: {
    ctx: IContext;
    entityType: string;
    eventType: string;
    item: IFormOrFieldRecord;
    orgID: string;
    snapshot: IFormOrFieldRecord;
  }): Promise<any> {
    const items = Snapshots.getTransactionItems({
      orgID,
      entityType,
      eventType,
      item,
      snapshot,
    });
    try {
      await getDBClient(ctx).write(...items);

      // @ts-expect-error TS2322
      Snapshots.standardItemsCache = null;
    } catch (e) {
      ctx.logger.error("Error in Snapshots.writeEventAndSnapshot", { error: e });
      throw e;
    }
  }

  static getTransactionItems({
    orgID,
    entityType,
    eventType,
    item,
    snapshot,
  }: {
    entityType: string;
    eventType: string;
    item: IFormOrFieldRecord;
    orgID: string;
    snapshot: IFormOrFieldRecord;
  }): IWriteItem[] {
    const event = {
      data: item,
      entityType,
      eventType,
      key: orgID,
      timeStamp: Time.now(),
    };

    return [
      {
        tableName: formsFieldsTableName,
        itemToPut: snapshot || item,
      },
      {
        tableName: "EventStore",
        itemToPut: event,
      },
    ];
  }

  static async updateRecord(
    orgID: string,
    item: IFormOrFieldRecord,
    ctx: IContext,
  ): Promise<IFormRecord> {
    const record: any = _.cloneDeep(item);
    record.orgID = orgID;

    await getDBClient(ctx).write({
      tableName: formsFieldsTableName,
      itemToPut: record,
    });

    // @ts-expect-error TS2322
    Snapshots.standardItemsCache = null;
    return record;
  }

  static async deleteRecord(item: IFormOrFieldRecord, ctx: IContext) {
    const { ID, createdDateTime } = item;
    await getDBClient(ctx).write({
      tableName: formsFieldsTableName,
      keyToDelete: { ID, createdDateTime },
    });

    // @ts-expect-error TS2322
    Snapshots.standardItemsCache = null;
  }
}

// @ts-expect-error TS1205
export { CanBeUsedOnType, IFormOrFieldRecord, FormFieldItemType, Status } from "@core/center-sdk";
