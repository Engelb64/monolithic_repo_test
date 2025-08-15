import * as _ from "lodash";

import {
  Forms as FormsService,
  type IAction,
  type IField,
  type StandardField,
} from "@core/center-sdk";
import { ApiResponse, CIDError, Utils, type Api, type IContext } from "@core/common";

const standardOrgID = "0000";

export type FieldValue = {
  name: string;
  ID?: string;
  isDeleted?: boolean;
  ruleIDs?: any[];
};

type StandardFieldRecordUpdates = Partial<IField> & { rules: string[] };

type SyncStandardFieldsResponse = {
  createdFields: string[];
  dryRun: boolean;
  updatedFields: UpdateFieldsResponse[];
};

export type UpdateFieldsResponse = {
  fieldID: string;
  fieldName: string;
  updates: Partial<StandardFieldRecordUpdates>;
  warnings?: string[];
};

export class Forms {
  static async getAndSyncStandardFields(request: Api.IRequest, ctx: IContext) {
    const orgID = (request.queryParams?.orgid ?? standardOrgID) as string;
    const dryRun = Utils.asBool(request.queryParams?.dryRun);
    const standardActions = await FormsService.getStandardActions(ctx, orgID);
    const standardFields = await FormsService.getStandardFields(ctx, orgID);
    try {
      const fieldsResponse = await Forms.syncStandardFields({ ctx, standardFields, orgID, dryRun });
      const actions = standardActions.map((item) => item.action);
      const actionsResponse = await Forms.syncStandardActions({
        ctx,
        standardActions: actions,
        orgID,
        dryRun,
      });
      return ApiResponse.ok({ ...fieldsResponse, ...actionsResponse });
    } catch (error) {
      ctx.logger.error("Failed to sync standard fields", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError(error);
    }
  }

  static async migrateRefreshListFields(request: Api.IRequest, ctx: IContext) {
    const orgID = request.queryParams?.orgid;
    if (!orgID) {
      return ApiResponse.invalidParameter("orgid is required");
    }
    const cache = {};
    const dryRun = Utils.asBool(request.queryParams?.dryRun);
    let orgFields: IField[] = [];

    try {
      orgFields = await FormsService.getExpenseFields(ctx, {
        orgID,
        insertVisibilityRules: true,
      });
    } catch (error) {
      ctx.logger.error("Failed to get fields", {});
      return ApiResponse.serverError(error);
    }

    try {
      const fieldIDs: string[] = [];
      for (const field of orgFields) {
        fieldIDs.push(field.ID);
        const visibilityRuleFields = new Set<string>();
        field?.visibilityRules?.forEach((fieldEval) => {
          fieldEval?.conditions?.forEach(({ property }) => {
            if (property) visibilityRuleFields.add(property);
          });
        });
        ctx.logger.verbose("migrating refresh list fields", { field });
        if (visibilityRuleFields.size > 0 && !dryRun) {
          try {
            await FormsService.updateField(ctx, {
              updates: { visibilityRuleFields: [...visibilityRuleFields] },
              orgID,
              fieldID: field.ID,
            });
            cache[field.ID] = [...visibilityRuleFields];
          } catch (error) {
            ctx.logger.error(
              `Error migrating refresh list fields ${field.property} - ${field.ID}`,
              {
                error: CIDError.exposeErrorProperties(error),
              },
            );
          }
        }
      }
      return ApiResponse.ok({ dryRun, cache, updatedFields: fieldIDs });
    } catch (error) {
      ctx.logger.error("Failed to sync standard fields", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError(error);
    }
  }

  static async syncStandardFields(input: {
    ctx: IContext;
    dryRun: boolean;
    orgID: string;
    standardFields: StandardField[];
  }): Promise<SyncStandardFieldsResponse> {
    const createdFields: string[] = [];
    const updatedFields: UpdateFieldsResponse[] = [];
    const { ctx, standardFields, orgID, dryRun } = input;
    ctx.logger.verbose(`Syncing fields for standard org: ${orgID}`);
    const mapFieldsToProperty = _.keyBy(standardFields, "property");
    // TODO: move this in Config or S3
    const standardFieldsToCheck = [
      mapFieldsToProperty["fields.travel.travelerID"],
      mapFieldsToProperty["fields.travel.booking.type"],
      mapFieldsToProperty["fields.travel.booking.allowedTypes"],
      mapFieldsToProperty["fields.travel.booking.platform"],
      mapFieldsToProperty["fields.reimbursement.status"],
    ].filter((field) => field !== undefined);

    let allOrgItems: IField[] = [];
    try {
      allOrgItems = await FormsService.getExpenseFields(ctx, {
        insertListItems: true,
        showDeleted: false,
        orgID,
        showCenterManagedFields: true,
      });
    } catch (error) {
      ctx.logger.error(`Error getting standard fields for sync on org ${orgID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
    }
    for (const standardField of standardFieldsToCheck) {
      ctx.logger.verbose(`Checking sync for field ${standardField.property}`);
      const existingOrgField = allOrgItems.find(
        (orgField) => orgField.property === standardField.property,
      );
      if (existingOrgField) {
        ctx.logger.verbose(`Found existing field checking for updates ${standardField.property}`);
        // get values from elastic
        const existingFieldValues = await FormsService.getListItemsByFieldID(ctx, {
          fieldID: existingOrgField.ID,
          filters: { limit: 100, showDeleted: false, showHidden: true },
          orgID,
        }).catch((error) => {
          if (error.statusCode === 404) {
            ctx.logger.verbose(`No list items for ${existingOrgField.ID} even though we expected`);
            // if we didn't get list items, it shouldn't be fatal
            return { items: [] };
          }
          ctx.logger.error(`Failed to get list items for ${existingOrgField.ID}`, {
            error: CIDError.exposeErrorProperties(error),
          });
          throw error;
        });
        ctx.logger.verbose(`Existing field values: ${existingOrgField.ID}`, {
          existingFieldValues,
        });
        if (!_.isEmpty(existingFieldValues.items))
          existingOrgField.values = existingFieldValues.items;
        try {
          const updatedField = await Forms.checkDifferencesAndUpdateField({
            ctx,
            standardField,
            existingOrgField,
            orgID,
            dryRun,
          });
          if (!_.isEmpty(updatedField.updates)) updatedFields.push(updatedField);
        } catch (error) {
          ctx.logger.error(`Error creating field ${standardField.property}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        }
      } else {
        ctx.logger.verbose("creating standardField", { standardField });
        try {
          const createdField = await Forms.createField({ ctx, standardField, orgID, dryRun });
          if (createdField) createdFields.push(createdField);
        } catch (error) {
          ctx.logger.error(`Error creating field ${standardField.property}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        }
      }
    }
    return { dryRun, createdFields, updatedFields };
  }

  static async syncStandardActions(input: {
    ctx: IContext;
    orgID: string;
    standardActions: IAction[];
    dryRun?: boolean;
  }) {
    const { ctx, standardActions, orgID, dryRun } = input;
    const createdActions: string[] = [];
    const updatedActions: string[] = [];
    let allOrgItems: IAction[] = [];
    try {
      allOrgItems = await FormsService.getActionsByOrg(ctx, orgID);
    } catch (error) {
      ctx.logger.error(`Error getting standard actions for sync on org ${orgID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
    }
    for (const standardAction of standardActions) {
      ctx.logger.verbose(`Checking sync for actions ${standardAction.property}`);
      if (dryRun && standardAction.property) {
        createdActions.push(standardAction.property);
        continue;
      }
      const existingOrgAction = allOrgItems.find(
        (orgAction) => orgAction.property === standardAction.property,
      );
      if (existingOrgAction?.ID) {
        ctx.logger.verbose(`Found existing action checking for updates ${standardAction.property}`);
        try {
          await FormsService.updateAction(ctx, {
            actionID: existingOrgAction.ID,
            body: standardAction,
            orgID,
          });
          updatedActions.push(existingOrgAction.ID);
        } catch (error) {
          ctx.logger.error(`Error update action ${standardAction.property}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        }
      } else {
        ctx.logger.verbose("creating standardAction", { standardAction });
        try {
          const createdActionID = await Forms.createAction(ctx, standardAction, orgID);
          createdActions.push(createdActionID);
        } catch (error) {
          ctx.logger.error(`Error creating action ${standardAction.property}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        }
      }
    }
    return { createdActions, updatedActions };
  }

  static async createAction(
    ctx: IContext,
    standardAction: IAction,
    orgID: string,
  ): Promise<string> {
    try {
      standardAction.creatorID = "STANDARD_ACTION_SYNC";
      const response = await FormsService.createAction(ctx, standardAction, orgID);
      return response.ID;
    } catch (error) {
      ctx.logger.error(`Error creating action ${standardAction.property}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  }

  static async createField(input: {
    ctx: IContext;
    dryRun: boolean;
    orgID: string;
    standardField: StandardField;
  }): Promise<string | undefined> {
    const { ctx, standardField, orgID, dryRun } = input;
    try {
      if (standardField.rules) {
        standardField.rules.map((rule) => (rule.ID = Utils.newID()));
      }
      if (dryRun) {
        ctx.logger.verbose(`creating field in org: ${orgID}`, { standardField });
        return standardField.property;
      } else {
        standardField.creatorID = "STANDARD_FIELDS_SYNC";
        const response = await FormsService.createField(ctx, {
          body: standardField,
          orgID,
          standardFieldsSync: true,
        });
        return response.ID;
      }
    } catch (error) {
      ctx.logger.error(`Error creating field ${standardField.property}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  }

  static async updateField(input: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    updates: Partial<StandardFieldRecordUpdates>;
  }): Promise<{ fieldID: string; updates: Partial<StandardFieldRecordUpdates> } | undefined> {
    const { ctx, fieldID, updates, orgID } = input;
    try {
      await FormsService.updateField(ctx, {
        fieldID,
        updates,
        orgID,
      });
      return { fieldID, updates };
    } catch (error) {
      ctx.logger.error(`Error updating field ${fieldID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
    }
  }

  static async filterFieldsAndUpdateValues(input: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    originalValues: FieldValue[];
    updatedValues: FieldValue[];
  }) {
    const { ctx, fieldID, originalValues, updatedValues, orgID } = input;

    try {
      let updatedItems: FieldValue[] = _.clone(originalValues);

      for (const updatedValue of updatedValues) {
        const originalValue = originalValues.find((item) => item.name === updatedValue.name);

        if (originalValue) {
          // Check if name, rules, isDeleted are equal; if not, update the item
          let difference = false;
          if (
            updatedValue.isDeleted !== undefined &&
            updatedValue.isDeleted !== originalValue.isDeleted
          )
            difference = true;
          if (updatedValue.ruleIDs && !_.isEqual(originalValue.ruleIDs, updatedValue.ruleIDs))
            difference = true;
          if (difference && originalValue.ID) {
            await FormsService.updateListItem(ctx, {
              fieldID,
              listItemID: originalValue.ID,
              body: updatedValue,
              orgID,
            });
            updatedItems = _.filter(updatedItems, (item) => item.ID !== originalValue.ID);
            updatedItems.push(updatedValue);
          }
        } else {
          // Create a new item using FormsService
          await FormsService.createListItems(ctx, {
            fieldID,
            values: [updatedValue],
            orgID,
          });
          updatedItems.push(updatedValue);
        }
      }

      for (const originalValue of originalValues) {
        const updatedValue = updatedValues.find((item) => item.name === originalValue.name);

        if (!updatedValue && originalValue.ID) {
          // Delete the item using FormsService
          await FormsService.deleteListItem(ctx, {
            fieldID,
            listItemID: originalValue.ID,
            orgID,
          });
          updatedItems = _.filter(updatedItems, (item) => item.ID !== originalValue.ID);
        }
      }
      return updatedItems;
    } catch (error) {
      ctx.logger.error(`Error updating values on ${fieldID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error; // Rethrow the error to propagate it to the caller
    }
  }

  static removeNestedIds = (obj) =>
    _.mapValues(obj, (val) => (_.isObject(val) ? Forms.removeNestedIds(_.omit(val, "ID")) : val));

  static checkDifference(
    ctx: IContext,
    standardFieldFormSection: StandardField,
    existingOrgFieldFormSection: Partial<StandardFieldRecordUpdates>,
  ) {
    let difference = false;
    const updates: Partial<IField> = {};
    for (const property in standardFieldFormSection) {
      const existingOrgValue = structuredClone(existingOrgFieldFormSection[property]);
      difference =
        property === "rules" || property === "conditions"
          ? !_.isEqual(
              Forms.removeNestedIds(existingOrgValue),
              Forms.removeNestedIds(standardFieldFormSection[property]),
            )
          : !_.isEqual(standardFieldFormSection[property], existingOrgValue);

      if (difference) {
        // add IDs to rules if they don't exist
        const sectionField = standardFieldFormSection[property];
        if (property === "rules" && sectionField.length) {
          sectionField.map((rule) => {
            if (rule.ID) rule.ID = Utils.newID();
            return rule;
          });
        }
        ctx.logger.verbose(
          `Found difference in property: ${property} ID: ${existingOrgFieldFormSection.ID}`,
          {
            original: existingOrgValue,
            updated: standardFieldFormSection[property],
          },
        );
        updates[property] = standardFieldFormSection[property];
      }
    }
    return updates;
  }

  static async checkDifferencesAndUpdateField(input: {
    ctx: IContext;
    dryRun: boolean;
    existingOrgField: IField;
    orgID: string;
    standardField: StandardField;
  }): Promise<UpdateFieldsResponse> {
    const { ctx, standardField, existingOrgField, orgID, dryRun } = input;
    // check values ensures we don't override values/visiblity rules from fields
    const checkValues = standardField.property !== "fields.travel.booking.allowedTypes";

    const updates = Forms.checkDifference(ctx, standardField, existingOrgField);
    if (!_.isEmpty(updates)) {
      ctx.logger.verbose(`Updating field: ${existingOrgField.ID} in org: ${orgID}`, { updates });
      if (!dryRun) {
        const updatedValues = updates?.values;
        const originalValues = existingOrgField.values;
        if (updatedValues && !_.isEmpty(updatedValues) && checkValues && originalValues) {
          await Forms.filterFieldsAndUpdateValues({
            ctx,
            fieldID: existingOrgField.ID,
            originalValues,
            updatedValues,
            orgID,
          });

          delete updates.values;
        }
        await Forms.updateField({ ctx, fieldID: existingOrgField.ID, updates, orgID });
      }
    }
    return { fieldID: existingOrgField.ID, fieldName: existingOrgField.name, updates };
  }
}
