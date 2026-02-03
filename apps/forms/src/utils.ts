import _ from "lodash";

import type { IFormOrFieldRecord, StandardField } from "@core/center-sdk";
import { CIDError, Utils, type IContext } from "@core/common";
import type { ICondition } from "@core/rule-builder";

import { Actions } from "./Actions";
import type { IESListItem } from "./Elastic";
import { Fields } from "./Fields";
import { Messages } from "./Messages";
import { Snapshots, type ISnapshotResponse } from "./Snapshots";
import { standardActions } from "./standard-items/standardActions";
import { standardFields } from "./standard-items/standardFields";
import { standardMessages } from "./standard-items/standardMessages";
import {
  type IActionRecord,
  type IField,
  type IFieldRecord,
  type IListItem,
  type IMessageRecord,
  type SyncStandardActionsResponse,
  type SyncStandardFieldsResponse,
  type SyncStandardItemsResponse,
  type SyncStandardMessagesResponse,
  type UpdateFieldsResponse,
} from "./Types";

export const findExistingRule = (visibilityRules, expectedRule) =>
  visibilityRules?.find((currentRule) => {
    const checkSortArrayValue = (conditions: ICondition[]): ICondition[] =>
      _.cloneDeep(conditions).map((condition: ICondition): ICondition => {
        const pursedCondition = getConditionForRule(condition);

        return Array.isArray(pursedCondition.value)
          ? {
              ...pursedCondition,
              value: pursedCondition.value.sort(),
            }
          : pursedCondition;
      });

    return (
      _.isEqual(
        checkSortArrayValue(currentRule.conditions),
        checkSortArrayValue(expectedRule.conditions),
      ) && currentRule.if === expectedRule.if
    );
  });

export const parseIfJSON = (value: any) => {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

export const getConditionForRule = (condition: ICondition): ICondition => ({
  ...condition,
  value:
    // for conditions with custom field having string value that can be parsed as number we leave initial value
    // RegExp for case when value is '"some text"'
    condition.property.startsWith("customFields.") &&
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    (new RegExp(/^["].*["]$/g).test(condition.value?.toString().trim()) ||
      !Number.isNaN(Number(condition.value)))
      ? condition.value
      : parseIfJSON(condition.value),
});

export const getBucketName = (ctx: IContext): string => {
  const dbEnv = ctx.env.toLowerCase();
  return `cid-${dbEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
};

export const forEachBatch = async (
  array: any[],
  callback: (items: any[]) => Promise<any>,
  quantity = 1000,
) => {
  const count = Math.ceil(array.length / quantity);
  let handledCount = 0;
  const result = [];
  while (handledCount < count) {
    const items = array.slice(handledCount * quantity, (handledCount + 1) * quantity);
    const callbackResult = await callback(items);

    // @ts-expect-error TS2345
    result.push(callbackResult);
    handledCount += 1;
  }
  return result;
};

export const applyExternalIDFromValue = (ctx: IContext, items: IESListItem[]) =>
  items.map((item) => {
    if (!item.externalID) {
      const externalID = item.name.includes("-") && item.name.split("-").at(-1)?.trim();
      const isValidExternalID =
        !!externalID && typeof Number(externalID) === "number" && externalID.length > 1;
      if (isValidExternalID) {
        item.externalID = externalID;
      } else {
        ctx.logger.warn(`Invalid externalID for ${item.name}`);
      }
    }
    return item;
  });

export const flippedMileageDistanceProperties = {
  "fields.mileage.distance": "customFields.distance",
  "fields.mileage.distanceUnits": "customFields.distanceUnits",
  "fields.mileage.distanceMode": "customFields.distanceMode",
  "fields.mileage.route": "customFields.route",
  "fields.mileage.isRoundTrip": "customFields.isRoundTrip",
  "fields.mileage.reimbursementRate": "reimbursementRate",
  "customFields.distance": "fields.mileage.distance",
  "customFields.distanceUnits": "fields.mileage.distanceUnits",
};

export const notConfigurableFields = (allFields: IFieldRecord[]): string[] => {
  const notConfigurableFieldsList = [];
  const notConfigurableFieldsProperty = new Set(["isPersonal"]);
  allFields?.forEach((field) => {
    if (notConfigurableFieldsProperty.has(field.property)) {
      // @ts-expect-error TS2345
      notConfigurableFieldsList.push(field.ID);
    }
  });
  return notConfigurableFieldsList;
};

// region Standard Items Sync
export class StandardItems {
  static async sync({
    ctx,
    orgID,
    dryRun,
    standardFieldPropertiesToCheck,
    standardActionPropertiesToCheck,
    standardMessagePropertiesToCheck,
  }: {
    ctx: IContext;
    dryRun: boolean;
    orgID: string;
    standardActionPropertiesToCheck: string[];
    standardFieldPropertiesToCheck: string[];
    standardMessagePropertiesToCheck: string[];
  }): Promise<SyncStandardItemsResponse> {
    let allOrgItems: ISnapshotResponse;
    try {
      allOrgItems = await Snapshots.getAllBy({
        orgID,
        includeDeletedFields: true,
        includeCenterManagedFields: true,
        ctx,
        // @ts-expect-error TS2345
        filter: null,
        standardOrgID: orgID,
      });
    } catch (err) {
      ctx.logger.error(`Error getting standard items for sync on org ${orgID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
    }

    let fieldUpdates: SyncStandardFieldsResponse;
    if (standardFieldPropertiesToCheck && standardFieldPropertiesToCheck.length > 0) {
      // @ts-expect-error TS2454
      const orgFields = allOrgItems["Field"] as IFieldRecord[];
      fieldUpdates = await StandardItems.syncFields({
        ctx,
        orgID,
        dryRun,
        standardFieldPropertiesToCheck,
        orgFields,
      });
    }

    let actionUpdates: SyncStandardActionsResponse;
    if (standardActionPropertiesToCheck && standardActionPropertiesToCheck.length > 0) {
      // @ts-expect-error TS2454
      const orgActions = allOrgItems["Action"] as unknown as IActionRecord[];
      actionUpdates = await StandardItems.syncActions({
        ctx,
        orgID,
        dryRun,
        standardActionPropertiesToCheck,
        orgActions,
      });
    }

    let messageUpdates: SyncStandardMessagesResponse;
    if (standardMessagePropertiesToCheck && standardMessagePropertiesToCheck.length > 0) {
      // @ts-expect-error TS2454
      const orgMessages = allOrgItems["Message"] as unknown as IMessageRecord[];
      messageUpdates = await StandardItems.syncMessages({
        ctx,
        orgID,
        dryRun,
        standardMessagePropertiesToCheck,
        orgMessages,
      });
    }

    return {
      // @ts-expect-error TS2454
      fields: fieldUpdates,

      // @ts-expect-error TS2454
      actions: actionUpdates,

      // @ts-expect-error TS2454
      messages: messageUpdates,
    };
  }

  static async syncMessages({
    ctx,
    orgID,
    standardMessagePropertiesToCheck,
    orgMessages,
  }: {
    ctx: IContext;
    dryRun: boolean;
    orgID: string;
    orgMessages: IMessageRecord[];
    standardMessagePropertiesToCheck: string[];
  }): Promise<SyncStandardMessagesResponse> {
    const createdMessages = [];
    const failedMessages = [];
    const updatedMessages = [];

    const messagesByProperty = _.keyBy(standardMessages, "property");
    for (const standardMessageProperty of standardMessagePropertiesToCheck) {
      const standardMessage = messagesByProperty[standardMessageProperty];
      if (!standardMessage) {
        ctx.logger.error(
          `Message with property ${standardMessageProperty} is not defined in standardItems`,
        );

        // @ts-expect-error TS2345
        failedMessages.push(standardMessageProperty);
        continue;
      }
      const message = orgMessages?.find(
        (orgMessage) => orgMessage.property === standardMessageProperty,
      );
      if (message) {
        const updatedMessage = await Messages.update({
          ctx,
          orgID,
          message,
          updates: {},
          eventType: "update",
        }).catch((err) => {
          ctx.logger.error("Error on message update", { error: err });
          return;
        });

        // @ts-expect-error TS2345
        updatedMessages.push(updatedMessage);
      } else {
        await Messages.create(ctx, orgID, standardMessage as unknown as IMessageRecord).catch(
          (err) => {
            ctx.logger.error("Error on message create", { error: err });
            return;
          },
        );

        // @ts-expect-error TS2345
        createdMessages.push(standardMessage);
        ctx.logger.verbose(
          `Created a new message. ID: ${standardMessage.ID}. Property: ${standardMessage.property}`,
        );
      }
    }
    return {
      created: createdMessages,
      failed: failedMessages,
      updated: updatedMessages,
    };
  }

  static async syncActions({
    ctx,
    orgID,
    standardActionPropertiesToCheck,
    orgActions,
  }: {
    ctx: IContext;
    dryRun: boolean;
    orgActions: IActionRecord[];
    orgID: string;
    standardActionPropertiesToCheck: string[];
  }): Promise<SyncStandardActionsResponse> {
    const createdActions = [];
    const failedActions = [];
    const updatedActions = [];

    const actionsByProperty = _.keyBy(standardActions, "action.property");
    for (const standardActionProperty of standardActionPropertiesToCheck) {
      const standardAction = actionsByProperty[standardActionProperty];
      if (!standardAction) {
        ctx.logger.error(
          `Action with property ${standardActionProperty} is not defined in standardItems`,
        );

        // @ts-expect-error TS2345
        failedActions.push(standardActionProperty);
        continue;
      }
      const action = orgActions?.find(
        (formAction) => formAction.property === standardActionProperty,
      );
      if (action) {
        _.set(action, "status", standardAction.action.status);
        _.set(action, "definition", standardAction.action.definition);
        _.set(action, "definitionParams", standardAction.action.definitionParams);
        _.set(action, "name", standardAction.action.name);
        _.set(action, "description", standardAction.action.description);
        _.set(action, "rules", standardAction.action.rules);

        await Snapshots.updateRecord(orgID, action as unknown as IFormOrFieldRecord, ctx).catch(
          (err) => {
            ctx.logger.error("Error on action update", { error: err });
            return;
          },
        );

        // @ts-expect-error TS2345
        updatedActions.push(action);
        ctx.logger.verbose(`Updated an action. ID: ${action.ID}. Property: ${action.property}`);
      } else {
        await Actions.create(standardAction.action, orgID, ctx).catch((err) => {
          ctx.logger.error("Error on action create", { error: err });
          return;
        });

        // @ts-expect-error TS2345
        createdActions.push(standardAction.action);
        ctx.logger.verbose(
          `Created a new action. ID: ${standardAction.action.ID}. Property: ${standardAction.action.property}`,
        );
      }
    }
    return {
      created: createdActions,
      failed: failedActions,
      updated: updatedActions,
    };
  }

  static async syncFields({
    ctx,
    orgID,
    dryRun,
    standardFieldPropertiesToCheck,
    orgFields,
  }: {
    ctx: IContext;
    dryRun: boolean;
    orgFields: IFieldRecord[];
    orgID: string;
    standardFieldPropertiesToCheck: string[];
  }): Promise<SyncStandardFieldsResponse> {
    const createdFields = [];
    const updatedFields = [];
    const failedFields = [];

    ctx.logger.verbose(`Syncing fields for standard org: ${orgID}`);
    const mapFieldsToProperty = _.keyBy(standardFields, "property");

    for (const standardFieldProperty of standardFieldPropertiesToCheck) {
      const standardField = mapFieldsToProperty[standardFieldProperty];
      if (!standardField) {
        ctx.logger.error(
          `Action with property ${standardFieldProperty} is not defined in standardItems`,
        );

        // @ts-expect-error TS2345
        failedFields.push(standardFieldProperty);
        continue;
      }
      ctx.logger.verbose(`Checking sync for field ${standardField.property}`);
      const existingOrgField = orgFields.find(
        (orgField) => orgField.property === standardField.property,
      );
      if (existingOrgField) {
        ctx.logger.verbose(`Existing field values: ${existingOrgField.ID}`, {
          existingOrgField: existingOrgField.values,
        });
        if (!_.isEmpty(standardField.values)) existingOrgField.values = standardField.values;
        try {
          const updatedField = await StandardItems.checkDifferencesAndUpdateField({
            ctx,
            standardField,
            existingOrgField,
            orgID,
            dryRun,
          });

          // @ts-expect-error TS2345
          if (!_.isEmpty(updatedField.updates)) updatedFields.push(updatedField);
        } catch (err) {
          ctx.logger.error(`Error creating field ${standardField.property}`, {
            error: CIDError.exposeErrorProperties(err),
          });
        }
      } else {
        try {
          const newField = Fields.generateFieldObject(standardField as IField, orgID, ctx);

          ctx.logger.verbose("Creating new field of uiType: ", { uiType: newField.uiType });

          const createdField: IFieldRecord = await Fields.createNewFieldObject(
            newField,
            orgID,
            ctx,
          );

          // @ts-expect-error TS2345
          createdFields.push(createdField);
        } catch (err) {
          ctx.logger.error(`Error creating field ${standardField.property}`, {
            error: CIDError.exposeErrorProperties(err),
          });
        }
      }
    }
    return {
      created: createdFields,
      updated: updatedFields,
      failed: failedFields,
    };
  }

  static async checkDifferencesAndUpdateField({
    ctx,
    standardField,
    existingOrgField,
    orgID,
    dryRun,
  }: {
    ctx: IContext;
    dryRun: boolean;
    existingOrgField: IFieldRecord;
    orgID: string;
    standardField: StandardField;
  }): Promise<UpdateFieldsResponse> {
    let difference = false;
    // check values ensures we don't override values/visibility rules from fields
    const checkValues = standardField.property !== "fields.travel.booking.allowedTypes";
    const updates: Partial<IField> = {};
    const propertiesToIgnore = new Set(["ID", "type", "checkParent"]);
    const removeNestedIds = (obj) =>
      _.mapValues(obj, (val) => (_.isObject(val) ? removeNestedIds(_.omit(val, "ID")) : val));
    for (const property in standardField) {
      if (propertiesToIgnore.has(property)) {
        continue;
      }

      const existingOrgFieldValue = _.cloneDeep(existingOrgField[property]);
      difference =
        property === "rules"
          ? !_.isEqual(
              removeNestedIds(existingOrgFieldValue),
              removeNestedIds(standardField[property]),
            )
          : !_.isEqual(standardField[property], existingOrgFieldValue);

      if (difference) {
        // add IDs to rules

        // @ts-expect-error TS2532
        if (property === "rules" && standardField[property].length) {
          // @ts-expect-error TS2532
          standardField[property].map((rule) => (rule.ID = Utils.newID()));
        }
        ctx.logger.verbose(`Found difference in property: ${property} ID: ${existingOrgField.ID}`, {
          original: existingOrgFieldValue,
          updated: standardField[property],
        });
        updates[property] = standardField[property];
      }
    }
    if (!_.isEmpty(updates)) {
      ctx.logger.verbose(`Updating field: ${existingOrgField.ID} in org: ${orgID}`, { updates });
      if (!dryRun) {
        if (!_.isEmpty(updates?.values) && checkValues) {
          await StandardItems.filterFieldsAndUpdateValues({
            ctx,
            field: existingOrgField,
            originalValues: existingOrgField.values!,
            // @ts-expect-error TS2345
            updatedValues: updates?.values,
            orgID,
          });
          delete updates.values;
        }
        await Fields.update({ orgID, field: existingOrgField, updates, eventType: "update", ctx });
      }
    }
    return { fieldID: existingOrgField.ID, updates };
  }

  static async filterFieldsAndUpdateValues({
    ctx,
    field,
    originalValues,
    updatedValues,
    orgID,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    originalValues: IListItem[];
    updatedValues: IListItem[];
  }) {
    try {
      let updatedItems: IListItem[] = _.clone(originalValues);

      for (const updatedValue of updatedValues) {
        const originalValue = originalValues.find((item) => item.name === updatedValue.name);

        if (originalValue) {
          // Check if name, rules, isDeleted are equal; if not, update the item
          let difference = false;
          if (
            updatedValue.isDeleted !== undefined &&
            updatedValue.isDeleted !== originalValue.isDeleted
          ) {
            difference = true;
          }
          if (updatedValue.ruleIDs && !_.isEqual(originalValue.ruleIDs, updatedValue.ruleIDs)) {
            difference = true;
          }
          if (difference) {
            updatedValue.ID = originalValue.ID;
            await Fields.updateListItem({ orgID, field, listItem: updatedValue, ctx });
            updatedItems = _.filter(updatedItems, (item) => item.ID !== originalValue.ID);
            updatedItems.push(updatedValue);
          }
        } else {
          await Fields.addListItemsTo({ field, values: [updatedValue], orgID, ctx });
          updatedItems.push(updatedValue);
        }
      }

      for (const originalValue of originalValues) {
        const updatedValue = updatedValues.find((item) => item.name === originalValue.name);

        if (!updatedValue) {
          await Fields.removeItemById(field.ID, originalValue.ID, ctx);
          updatedItems = _.filter(updatedItems, (item) => item.ID !== originalValue.ID);
        }
      }
      return updatedItems;
    } catch (err) {
      ctx.logger.error(`Error updating values on ${field.ID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}
