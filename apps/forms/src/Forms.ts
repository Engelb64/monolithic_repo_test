import _ from "lodash";

import { BookingType, CostCenters, Users, type IExpense } from "@core/center-sdk";
import { parseIfJSON, RoleCode, Time, Utils, type IContext, type IUser } from "@core/common";
import type { IAttributeMap } from "@core/dynamodb";
import {
  ConditionOperator,
  Conditions,
  LogicalOperator,
  type IEvaluation,
} from "@core/rule-builder";
import { ApiResponse } from "@core/service";

import { FieldActions } from "./engine/FieldActions";
import { Fields } from "./Fields";
import { Sections } from "./Sections";
import {
  FormFieldItemType,
  Snapshots,
  standardItemsOrgID,
  Status,
  type CanBeUsedOnType,
  type IFormOrFieldRecord,
  type ISnapshotResponse,
} from "./Snapshots";
import { SNSPublisher } from "./SNSPublisher";
import {
  FieldUIType,
  SectionName,
  ValuesDataSource,
  type IEvaluatedAction,
  type IEvaluatedFieldType,
  type IEvaluatedFormField,
  type IEvaluatedFormSection,
  type IEvaluatedMessage,
  type IField,
  type IFieldRecord,
  type IFormField,
  type IFormMessage,
  type IFormSection,
  type ISectionRecord,
  type IUpdatableFieldsConfig,
} from "./Types";
import { flippedMileageDistanceProperties, notConfigurableFields } from "./utils";

const UPDATE_FORM_FIELD_CONFIG: IUpdatableFieldsConfig = {
  decorations: {
    defaultValue: null,
    isEditable: true,
  },
  isEnabled: {
    defaultValue: true,
    isEditable: true,
  },
  isVisible: {
    defaultValue: true,
    isEditable: true,
  },
  isRequired: {
    defaultValue: false,
    isEditable: true,
  },
  rules: {
    defaultValue: null,
    isEditable: false,
  },
  isUserDefined: {
    defaultValue: true,
    isEditable: true,
  },
};

// CV3-21741 Certain sections inherit isEnabled/isRequired based on the values of the fields they contain
const sectionsThatInheritEnabled = new Set<string | SectionName>([
  SectionName.AIRFARE,
  SectionName.CAR_RENTAL,
  SectionName.LODGING,
]);

export type IFormFieldEvaluation = {
  ID: string;
} & IEvaluation;

export type IForm = {
  ID: string;
  canBeUsedOn: CanBeUsedOnType[];
  createdDateTime: string;
  creatorID: string;
  description: string;
  formSelectionConditions: IEvaluation[];
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  fields?: (IFormField | IFormSection)[];
  lockedFields?: string[];
  updatedDateTime?: string;
  updaterID?: string;
};

export type IFormRecord = Record<string, unknown> & IFormOrFieldRecord & IForm;

export type IReadyToSubmit = {
  isExpenseReadyToSubmit: boolean;
  ID?: string;
  notReadyToSubmitReasons?: string[];
};

export type IEvaluatedForm = {
  ID: string;
  fields: (IEvaluatedFormField | IEvaluatedFormSection | IEvaluatedAction | IEvaluatedMessage)[];
  name: string;
  areSplitsReadyToSubmit?: IReadyToSubmit[];
  createdDateTime?: string;
  formRefreshFields?: string[];
} & IReadyToSubmit;

export class Forms {
  static convertRecordsToAnApiObjects(
    records: IFormRecord[],
    embedFieldProperties = false,
  ): IForm[] {
    return records.map((record) => {
      // @ts-expect-error TS18048
      const formFields: IFormField[] = record.fields.map((field: IFormField) => {
        const apiField: IFormField = {
          ID: field.ID,
          referenceID: field.referenceID,
          decorations: field.decorations,
          isRequired: field.isRequired,
          isVisible: field.isVisible,
          isEnabled: _.isUndefined(field.isEnabled) ? true : field.isEnabled,
          isInline: field.isInline,
          isRuleManagementAllowedWhenLocked: field.isRuleManagementAllowedWhenLocked,
        };
        if (_.isEmpty(field.rules) === false) {
          apiField.rules = field.rules;
        }

        if (embedFieldProperties) {
          apiField.name = field.name;
          apiField.description = field.description;
          apiField.property = field.property;
          apiField.isUserDefined = field.isUserDefined;
          apiField.defaultValue = field.defaultValue;
          apiField.checkParent = field.checkParent;
          apiField.values = field.values;
          apiField.uiType = field.uiType;
        }
        return apiField;
      });

      const form: IForm = {
        ID: record.ID,
        creatorID: record.creatorID,
        createdDateTime: record.createdDateTime,
        name: record.name,
        description: record.description,
        isDeleted: record.isDeleted,
        isUserDefined: record.isUserDefined,
        fields: formFields,
        lockedFields: record.lockedFields,
        formSelectionConditions: record.formSelectionConditions,
        canBeUsedOn: record.canBeUsedOn,
      };

      return form;
    });
  }

  static async createNewFormObject({
    body,
    orgID,
    ctx,
    type = FormFieldItemType.FORM,
  }: {
    body: IForm;
    ctx: IContext;
    orgID: string;
    type?: FormFieldItemType;
  }): Promise<IFormRecord> {
    const form: IFormRecord = {
      ID: Utils.newID(),
      type,
      creatorID: ctx.user.ID,
      createdDateTime: Time.now(),
      name: body.name,
      description: body.description,
      isDeleted: false,
      isUserDefined: true,
      orgID,
      formSelectionConditions: body.formSelectionConditions,
      canBeUsedOn: [],
      status: Status.Draft,
    };

    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "form",
      eventType: "create",
      item: form,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });

    return form;
  }

  static getExtendedUpdates(
    form: IFormRecord,
    updates: Partial<IFormOrFieldRecord>,
  ): IFormOrFieldRecord {
    return {
      ...updates,
      ID: form.ID,
      type: form.type,
      createdDateTime: form.createdDateTime,
    } as IFormOrFieldRecord;
  }

  static async update({
    orgID,
    form,
    updates,
    eventType,
    ctx,
    updaterID,
  }: {
    ctx: IContext;
    eventType: string;
    form: IFormRecord;
    orgID: string;
    updates: Record<string, any>;
    updaterID?: string;
  }): Promise<IFormRecord> {
    let snapshot: IFormRecord = _.cloneDeep(form);

    snapshot = {
      ...snapshot,
      ...updates,
      updatedDateTime: Time.now(),
      updaterID: updaterID || ctx.user.orgID,
    };

    const formOrFieldRecord = Forms.getExtendedUpdates(form, updates);

    ctx.logger.verbose("Updating form: ", { formID: form.ID });
    //Finally, write the event to the event store.
    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "form",
      eventType,
      item: formOrFieldRecord as IFormOrFieldRecord,
      snapshot,
      ctx,
    });

    return snapshot;
  }

  static isForm(item: IFormOrFieldRecord): boolean {
    const allowedFormTypes = [
      FormFieldItemType.FORM,
      FormFieldItemType.EXPORT_FORM,
      FormFieldItemType.SECTION,
    ];
    return allowedFormTypes.includes(item.type);
  }

  static async getByID({
    orgID,
    formID,
    ctx,
    activeVersion = true,
  }: {
    ctx: IContext;
    formID: string;
    orgID: string;
    activeVersion?: boolean;
  }): Promise<IFormRecord[]> {
    ctx.logger.verbose(`Getting current snapshot for ${formID} in org ${orgID}..`);
    const forms = await Forms.getAllByFormID({
      ctx,
      formID,
      status: activeVersion ? Status.Active : Status.Draft,
    });
    return forms.filter((f) => f?.orgID === orgID);
  }

  static async getFormsForUpdate(
    ctx: IContext,
    orgID: string,
    formID: string,
  ): Promise<IFormRecord[]> {
    const forms = await Forms.getAllByFormID({ ctx, formID });
    if (!forms || forms.length === 0) {
      ctx.logger.warn("Not found. Invalid formID.", { formID });

      // @ts-expect-error TS2322
      return null;
    }

    return forms;
  }

  static async getAllByFormID({
    ctx,
    formID,
    status,
  }: {
    ctx: IContext;
    formID: string;
    status?: Status;
  }): Promise<IFormRecord[]> {
    ctx.logger.verbose(`Getting all forms by ID ${formID}...`);
    const items = (await Snapshots.getItemsBy({ itemID: formID, ctx, status })) as IFormRecord[];
    return items.filter((item) => Forms.isForm(item));
  }

  static async getByOrgID({
    ctx,
    orgID,
    type = FormFieldItemType.FORM,
    embedFieldProperties,
    includeDeletedFields = false,
    includeCenterManagedFields,
    filter,
    standardSectionsSync,
  }: {
    ctx: IContext;
    embedFieldProperties: boolean;
    includeCenterManagedFields: boolean;
    includeDeletedFields: boolean;
    orgID: string;
    type: FormFieldItemType;
    filter?: IAttributeMap;
    standardSectionsSync?: boolean;
  }): Promise<IFormRecord[]> {
    const response: ISnapshotResponse = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields,
      includeCenterManagedFields: true,
      ctx,
      filter,
      standardSectionsSync,
    });

    const forms = response[type] as IFormRecord[];
    const allFields = response[FormFieldItemType.FIELD] as IFieldRecord[];
    const allSections = response[FormFieldItemType.SECTION] as ISectionRecord[];
    const allMessageFields = response[FormFieldItemType.MESSAGE]!;
    const allActionFields = response[FormFieldItemType.ACTION]!;
    let clonedForms = _.cloneDeep(forms);
    if (!includeCenterManagedFields && !standardSectionsSync) {
      clonedForms = this.deleteCenterManagedFields(clonedForms, allFields, allSections);
    }

    const formsWithEmbedSections = [];
    for (const form of clonedForms) {
      if (embedFieldProperties) {
        form.fields = await this.embedFieldProperties({
          // @ts-expect-error TS2345
          formFields: form.fields,
          fieldsAndSections: [
            ...allFields,
            ...allActionFields,
            ...allMessageFields,
            ...allSections,
          ],
          ctx,
          skipValues: true,
          prioritizeRole: null,
          includeDeletedFields,
          spenderID: ctx.user.ID,
          // @ts-expect-error TS2345
          returnLegacyMileageProperties: null,
          standardSectionsSync,
        });
      }

      // @ts-expect-error TS2345
      formsWithEmbedSections.push(form);
    }

    ctx.logger.verbose(`Found ${formsWithEmbedSections.length} forms in orgID ${orgID}`);
    return formsWithEmbedSections;
  }

  static deleteCenterManagedFields(
    forms: IFormRecord[],
    allFields: IFieldRecord[],
    allSections: ISectionRecord[],
  ): IFormRecord[] {
    const fieldsKeyedByID = _.keyBy(allFields, "ID");
    const sectionsKeyedByID = _.keyBy(allSections, "ID");

    for (const form of forms) {
      // @ts-expect-error TS18048
      form.fields = form.fields.filter((field) => {
        // @ts-expect-error TS2538
        const fullSection = sectionsKeyedByID[field.referenceID];
        const fullField = fieldsKeyedByID[field.referenceID || field.ID];
        if (fullSection) {
          return fullSection.isCenterManaged !== true;
        }
        if (fullField) {
          return fullField.isCenterManaged !== true;
        }
        return true;
      });
    }
    return forms;
  }

  static deleteCenterManagedRules(
    fields: (IFormField | IFormSection)[],
  ): (IFormField | IFormSection)[] {
    return fields?.map((field) => {
      // hide rules that we don't want to be changed by users
      field.rules = field.rules?.filter((rule) => !rule.isCenterManaged) || [];
      return field;
    });
  }

  static getUpdates(
    form: IFormRecord,
    requestBody,
    standardSectionsSync?: boolean,
  ): Partial<IFormRecord> | null {
    const updates: Partial<IFormRecord> = {};

    const updatableBuiltInFormProperties: { [name in keyof Partial<IFormRecord>]: boolean } = {
      name: true,
      description: true,
      formSelectionConditions: true,
      status: true,
    };

    if (standardSectionsSync) {
      updatableBuiltInFormProperties.fields = true;
      updatableBuiltInFormProperties.lockedFields = true;
    }

    for (const key in requestBody) {
      if (updatableBuiltInFormProperties[key]) {
        const originalValue = _.get(form, key);
        const newValue = _.get(requestBody, key);
        if (!_.isEqual(originalValue, newValue)) _.set(updates, key, newValue);
      }
    }

    return _.isEmpty(updates) ? null : updates;
  }

  static async embedFieldProperties({
    formFields,
    fieldsAndSections,
    ctx,
    skipValues = true,
    prioritizeRole = null,
    includeDeletedFields = false,
    spenderID,
    returnLegacyMileageProperties = true,
    standardSectionsSync,
  }: {
    ctx: IContext;
    fieldsAndSections: (IFieldRecord | ISectionRecord | IFormOrFieldRecord)[];
    formFields: IEvaluatedFieldType[];
    includeDeletedFields: boolean;
    prioritizeRole: any;
    skipValues: boolean;
    returnLegacyMileageProperties?: boolean;
    spenderID?: string;
    standardSectionsSync?: boolean;
  }): Promise<IFormField[]> {
    const evaluatedFields = [];
    const fieldsMap = _.keyBy(fieldsAndSections, "ID");
    for (const field of formFields as IFormField[]) {
      const fieldRecord = _.get(
        fieldsMap,
        // @ts-expect-error TS2769
        field.referenceID || field.ID || field.ID.split("|")[0],
      ) as IFieldRecord;
      if (fieldRecord && (fieldRecord.isDeleted === false || includeDeletedFields === true)) {
        const property =
          fieldRecord.property?.includes("fields.mileage.") && returnLegacyMileageProperties
            ? flippedMileageDistanceProperties[fieldRecord.property]
            : fieldRecord.property;

        if (!field.property) {
          field.property = property;
        }

        field.name = fieldRecord.name;
        field.description = fieldRecord.description;
        field.type = fieldRecord.type;
        field.isUserDefined = fieldRecord.isUserDefined || false;
        field.uiType = fieldRecord.uiType;
        field.visibilityRuleFields = fieldRecord.visibilityRuleFields;

        if (fieldRecord.valueType) {
          field.valueType = fieldRecord.valueType;
        }

        if (!_.isNil(fieldRecord.defaultValue)) {
          field.defaultValue = fieldRecord.defaultValue;
        }

        if (!_.isNil(fieldRecord.checkParent)) {
          field.checkParent = fieldRecord.checkParent;
        }

        if (fieldRecord.values) {
          field.values = fieldRecord.values;
        }

        if (fieldRecord.visibilityRules) {
          field.visibilityRules = fieldRecord.visibilityRules;
        }

        if (fieldRecord.valuesDataSource) {
          field.valuesDataSource = fieldRecord.valuesDataSource;
        }

        if (
          _.isNil(fieldRecord.valuesDataSource) &&
          (field.uiType === FieldUIType.list || field.uiType === FieldUIType.listSearch)
        ) {
          field.valuesDataSource = ValuesDataSource.formsResponse;
        }

        if (_.isEqual(fieldRecord.type, FormFieldItemType.ACTION))
          ctx.logger.verbose("definitionParams", {
            field,
            definitionParams: fieldRecord?.definitionParams,
          });

        if (
          _.isEqual(fieldRecord.type, FormFieldItemType.ACTION) &&
          !_.isEmpty(fieldRecord?.definitionParams)
        ) {
          field.definitionParams = fieldRecord?.definitionParams;
        }

        if (
          _.isEqual(fieldRecord.type, FormFieldItemType.MESSAGE) &&
          !_.isEmpty(fieldRecord.data)
        ) {
          field.data = fieldRecord.data;
        }

        // Form field rules should have a priority
        // if standard items sync return rules on form
        if (!_.isNil(fieldRecord.rules) && _.isNil(field.rules) && !standardSectionsSync) {
          field.rules = fieldRecord.rules;
        }

        if (
          !skipValues &&
          _.isNil(fieldRecord.values) &&
          Fields.isExternalField(fieldRecord.property)
        ) {
          let values = null;
          ctx.logger.verbose(`Determining source of values ${fieldRecord.property}...`);

          const isFMRole =
            (prioritizeRole?.toUpperCase?.() ?? "") === (RoleCode.FM ?? "").toUpperCase();
          if (fieldRecord.property !== "costCenterID" || isFMRole) {
            values = await Fields.getExternalFieldValues(ctx, fieldRecord.property, true);
            if (fieldRecord.property === "costCenterID") {
              // @ts-expect-error TS18047
              values = values.filter((x) => !x.archived);
            }
          } else if (ctx.user.ID === spenderID) {
            values = Forms.getCostCentersFromContext(ctx);
          } else {
            // @ts-expect-error TS2322
            values = await Forms.getCostCentersBySpenderID(ctx, spenderID);
          }

          if (!_.isNil(values)) {
            field.values = values;
          }
        }

        if (
          !skipValues &&
          (fieldRecord.values === null || fieldRecord.values === undefined) &&
          fieldRecord.property === "fields.travel.travelerID"
        ) {
          const request = Utils.getLambdaServiceRequest(
            "users",
            3,
            0,
            "GET",
            "/v3.0/travelers",
            ctx,
          );
          request.queryParams = { userid: spenderID };
          const response = await request.send();
          if (response?.items?.length) {
            field.values = response.items.map((item) => ({
              ...item,
              name: item.fullName,
            }));
            field.offset =
              response?.pagination?.offset && `fullName|${response?.pagination?.offset}`;
            field.totalValuesSize = response?.pagination?.totalItems;
          }
        }

        _.assign(field, field.decorations);
      }

      // @ts-expect-error TS2345
      evaluatedFields.push({ ...field });
    }
    return evaluatedFields;
  }

  static getCostCentersFromContext(ctx) {
    ctx.logger.verbose("Return cost centers from user context", {
      costcentersCount: ctx.user?.costCenters?.length || 0,
    });

    return _.get(ctx, "user.costCenters", []);
  }

  static async getCostCentersBySpenderID(ctx: IContext, spenderID: string) {
    if (spenderID) {
      const spenderCostCenters = await CostCenters.get(ctx, {
        spenderId: spenderID,
        archived: false,
      });
      return spenderCostCenters.map((sCostCenter) => {
        const { ID, name } = sCostCenter;
        return {
          ID,
          name,
        };
      });
    }
    return [];
  }

  static createNewFormField(
    newFieldValues: Partial<IFormField>,
    existingField?: IFieldRecord,
  ): IFormField {
    const values = {
      ...newFieldValues,
      ID: Utils.newID(),
    };
    return Forms.createOrUpdateEntity<IFormField>(values, UPDATE_FORM_FIELD_CONFIG, existingField);
  }

  static createOrUpdateEntity<EntityType>(
    entity: Partial<EntityType>,
    config: IUpdatableFieldsConfig,
    existingEntity?: Partial<EntityType>,
  ): EntityType {
    const newEntity = { ...entity };

    // Merge existing entity with updated
    if (existingEntity) {
      Object.keys(existingEntity).forEach((key) => {
        // @ts-expect-error TS2532
        if (key in config && config[key].isEditable) {
          const originalValue = _.get(entity, key);
          const newValue = _.get(existingEntity, key);
          if (!_.isEqual(originalValue, newValue)) _.set(newEntity, key, newValue);
        }
      });
    }

    // Filling entity with default values from config if the entity do not have this property
    Object.keys(config).forEach((key) => {
      // @ts-expect-error TS2532
      if (!(key in newEntity) && "defaultValue" in config[key]) {
        // @ts-expect-error TS2532
        _.set(newEntity, key, config[key].defaultValue);
      }
    });

    return newEntity as EntityType;
  }

  static async createDraftForm({
    ctx,
    orgID,
    form,
    createActive = false,
    creatorID,
  }: {
    ctx: IContext;
    form: IFormRecord;
    orgID: string;
    createActive?: boolean | null;
    creatorID?: string | null;
  }): Promise<IFormRecord> {
    const draftForm = _.cloneDeep(form);
    draftForm.creatorID = creatorID || ctx.user.ID;
    draftForm.orgID = orgID;
    draftForm.createdDateTime = Time.now();
    draftForm.status = createActive ? Status.Active : Status.Draft;
    if (createActive) {
      ctx.logger.verbose("Creating active form", { draftForm });
    } else {
      ctx.logger.verbose("Creating draft form", { draftForm });
    }

    await Snapshots.writeEventAndSnapshot({
      orgID: draftForm.orgID,
      entityType: "form",
      eventType: "create",
      item: draftForm,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });

    return draftForm;
  }

  static isFieldLocked({
    lockedFields,
    fieldId,
    ctx,
    formID,
  }: {
    ctx: IContext;
    fieldId: string;
    formID: string;
    lockedFields: string[];
  }): boolean {
    ctx.logger.verbose(`Checking the field (${fieldId}) is locked in the form`, { formID });
    return lockedFields?.includes(fieldId);
  }

  static async updateFormRecord({
    orgID,
    form,
    updates,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    orgID: string;
    updates: Record<string, unknown>;
  }) {
    const formOrFieldRecord = {
      ...form,
      ...updates,
    };

    return await Snapshots.updateRecord(orgID, formOrFieldRecord, ctx);
  }

  static async addFieldToForm({
    orgID,
    form,
    formField,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formField: IFormField;
    orgID: string;
  }) {
    ctx.logger.verbose(`Adding field to ${form.ID}`, { formField });

    // @ts-expect-error TS2488
    const fields = [...form.fields, formField];
    const updatedForm = await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
    if (updatedForm.type === FormFieldItemType.EXPORT_FORM) {
      return updatedForm;
    }
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });
    return _.head(this.deleteCenterManagedFields([updatedForm], allFields, allSections));
  }

  static async addFieldsToForm({
    orgID,
    form,
    formFields,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formFields: IFormField[];
    orgID: string;
  }) {
    ctx.logger.verbose(`Adding fields to ${form.ID}`, { formFields });
    const fields = [...form.fields, ...formFields];
    const updatedForm = await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
    if (updatedForm.type === FormFieldItemType.EXPORT_FORM) {
      return updatedForm;
    }
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });
    return _.head(this.deleteCenterManagedFields([updatedForm], allFields, allSections));
  }

  static async removeFieldFromForm({
    ctx,
    orgID,
    form,
    fieldID,
    isFormFieldID = true,
  }: {
    ctx: IContext;
    fieldID: string;
    form: IFormRecord;
    orgID: string;
    isFormFieldID?: boolean;
  }): Promise<IFormRecord> {
    ctx.logger.verbose(`Removing field from ${form.ID}`, { fieldID });
    const deleteByProperty = isFormFieldID ? "ID" : "referenceID";

    // @ts-expect-error TS18048
    const fields = form.fields.filter((field) => field[deleteByProperty] !== fieldID);

    const updatedForm = await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
    if (updatedForm.type === FormFieldItemType.EXPORT_FORM) {
      return updatedForm;
    }
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });

    // @ts-expect-error TS2322
    return _.head(this.deleteCenterManagedFields([updatedForm], allFields, allSections));
  }

  static validateFormFieldRule({
    form,
    field,
    allFields,
    rule,
  }: {
    allFields: IFieldRecord[];
    field: IFormField;
    form: IFormRecord;
    rule: IFormFieldEvaluation;
  }): Error[] {
    const errors: Error[] = [];

    // @ts-expect-error TS2322
    const formFields: (IFormField | IFormSection)[] = form.fields;
    if (!_.isArray(formFields) || _.isEmpty(formFields)) {
      errors.push(new Error(`Form ${form.ID} hasn't got field to add rule.`));
    }

    // validate rule conditions
    const { conditions } = rule;
    if (!_.isArray(conditions) || _.isEmpty(conditions)) {
      errors.push(new Error("Rule should have at least one condition."));
    }
    conditions.forEach((condition) => {
      const isInvalidProperty =
        ![
          "hasReceipts",
          "receiptAffidavit.receiptAffidavitAvailable",
          "toggles",
          "isASplit",
        ].includes(condition.property) &&
        !allFields.some((el) => "property" in el && el.property === condition.property);
      if (isInvalidProperty) {
        errors.push(new Error(`Rule condition have invalid property: ${condition.property}.`));
      }

      const isInvalidOperator = !_.values(ConditionOperator).includes(condition.operator);
      if (isInvalidOperator) {
        errors.push(new Error(`Rule condition have invalid operator: ${condition.operator}.`));
      }
    });

    // validate rule if operator
    const operator = rule.if;

    // @ts-expect-error TS2345
    if (!_.values(LogicalOperator).includes(operator)) {
      errors.push(new Error(`Rule have invalid 'if' operator: ${operator}.`));
    }

    // validate rule actions
    const { actions } = rule;
    if (!_.isArray(actions) || _.isEmpty(actions)) {
      errors.push(new Error("Rule should have at least one action."));
    }

    // @ts-expect-error TS18048
    actions.forEach((action) => {
      // @ts-expect-error TS2345
      const isInvalidProperty = !Object.keys(field).includes(action.property);
      if (isInvalidProperty) {
        errors.push(new Error(`Rule action have invalid property: ${action.property}.`));
      }

      const isInvalidOperator = !["set"].includes(action.operator);
      if (isInvalidOperator) {
        errors.push(new Error(`Rule action have invalid operator: ${action.operator}.`));
      }
    });

    return errors;
  }

  static async addRuleToFormField({
    orgID,
    form,
    formField,
    rule,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formField: IFormField;
    orgID: string;
    rule: IFormFieldEvaluation;
  }) {
    ctx.logger.verbose(`Adding field rule to ${formField.ID} field of ${form.ID} form`, { rule });
    // Add ID into rule
    rule.ID = Utils.newID();
    const fields = _.cloneDeep(form.fields);
    // don't use passed form field and find it in the form again
    // to avoid using form field with embeded properties

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find(({ ID }) => ID === formField.ID);

    // @ts-expect-error TS18048
    if (!_.isArray(fieldForUpdate.rules)) {
      // @ts-expect-error TS18048
      fieldForUpdate.rules = [];
    }

    // @ts-expect-error TS18048
    fieldForUpdate.rules.push(rule);

    return await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
  }

  static async updateFormFieldRule({
    orgID,
    form,
    formField,
    ruleToUpdate,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formField: IFormField;
    orgID: string;
    ruleToUpdate: IFormFieldEvaluation;
  }) {
    ctx.logger.verbose(`Updating field rule in ${formField.ID} field of ${form.ID} form`, {
      ruleToUpdate,
    });

    const fields = _.cloneDeep(form.fields);
    // don't use passed form field and find it in the form again
    // to avoid using form field with embedded properties

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find(({ ID }) => ID === formField.ID);

    // replace existing rule with updated one, saving order of rules

    // @ts-expect-error TS18048
    fieldForUpdate.rules = fieldForUpdate.rules.map((rule) =>
      rule.ID === ruleToUpdate.ID ? ruleToUpdate : rule,
    );

    return await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
  }

  static async updateFormFieldRulesOrder({
    orgID,
    form,
    formFieldID,
    ruleIDs,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formFieldID: string;
    orgID: string;
    ruleIDs: string[];
  }) {
    ctx.logger.verbose(`Updating field rules order in ${formFieldID} field`, { ruleIDs });

    const fields = _.cloneDeep(form.fields);

    // @ts-expect-error TS18048
    const formFieldForUpdate = fields.find(({ ID }) => ID === formFieldID);

    // @ts-expect-error TS18048
    const rulesMap = _.keyBy(formFieldForUpdate.rules, "ID");

    // @ts-expect-error TS18048
    formFieldForUpdate.rules = ruleIDs.map((id) => rulesMap[id]);

    return await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
  }

  static async deleteFormFieldRule({
    orgID,
    form,
    formField,
    ruleToDelete,
    ctx,
  }: {
    ctx: IContext;
    form: IFormRecord;
    formField: IFormField;
    orgID: string;
    ruleToDelete: IFormFieldEvaluation;
  }) {
    ctx.logger.verbose(`Deleting field rule from ${formField.ID} field of ${form.ID} form`, {
      ruleToDelete,
    });

    const fields = _.cloneDeep(form.fields);
    // don't use passed form field and find it in the form again
    // to avoid using form field with embedded properties

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find(({ ID }) => ID === formField.ID);

    // @ts-expect-error TS18048
    fieldForUpdate.rules = fieldForUpdate.rules.filter((rule) => rule.ID !== ruleToDelete.ID);

    return await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
  }

  static async hardDelete(orgID: string, oldForm: IFormRecord, ctx: IContext): Promise<void> {
    ctx.logger.verbose("Removing form...", { oldForm });

    try {
      await Snapshots.deleteRecord(oldForm, ctx);
    } catch (e) {
      ctx.logger.error(`Error in hard deleted of form with ID: ${oldForm.ID}`, { error: e });
      throw e;
    }
  }

  static async updateFieldsOrder({
    orgID,
    form,
    fieldIDs,
    ctx,
    allFields,
  }: {
    ctx: IContext;
    fieldIDs: string[];
    form: IFormRecord;
    orgID: string;
    allFields?: IFieldRecord[];
  }): Promise<IFormRecord> {
    ctx.logger.verbose(`Updating field order in ${form.ID}`, { fieldIDs });
    const uniqFieldIDs = _.uniq(fieldIDs);
    // Forms should not have duplicate fields with the same ID. If we want duplicates in a form, we need to use a referenceID.
    if (fieldIDs.length !== uniqFieldIDs.length) {
      const duplicates = fieldIDs.filter((ID, index) => fieldIDs.indexOf(ID) !== index);
      ctx.logger.warn(
        `Form ${form.ID} has duplicate fields with the same ID. The following duplicates will be removed:`,
        { duplicates },
      );
    }
    if (form.type !== FormFieldItemType.EXPORT_FORM) {
      // @ts-expect-error TS2345
      const notConfigurableFieldsList: string[] = notConfigurableFields(allFields);
      if (fieldIDs.some((field) => notConfigurableFieldsList.includes(field))) {
        throw ApiResponse.invalidRequest("Request has not configurable field.");
      }
    }
    const fieldsMap = _.keyBy(form.fields, "ID");
    const orderedFields = uniqFieldIDs.map((id) => {
      const field = fieldsMap[id];
      delete fieldsMap[id];
      return field;
    });
    // add fields not in fieldIDS to top of fields list, re-ordering should not be reductive
    const fieldsMapArr = Object.values(fieldsMap);
    const fields = [...fieldsMapArr, ...orderedFields];
    return await Forms.updateFormRecord({ orgID, form, updates: { fields }, ctx });
  }

  static isFormHasFields({
    formFields,
    fieldIDs,
    ctx,
    formOrSectionID,
    checkingForm = true,
  }: {
    ctx: IContext;
    fieldIDs: string[];
    formFields: IFormField[];
    formOrSectionID: string;
    checkingForm?: boolean;
  }) {
    ctx.logger.verbose(
      `Checking fieldIDs ${fieldIDs.join(", ")} belonging to ${checkingForm ? "form" : "section"}`,
      { formOrSectionID },
    );
    if (fieldIDs.length > formFields.length) {
      ctx.logger.error(
        `The ${checkingForm ? "form" : "section"} ${formOrSectionID} does not have all fieldIDs.`,
        { fieldIDs },
      );
      return false;
    }
    const fieldsMap = _.keyBy(formFields, "ID");
    const invalidFieldIDs = fieldIDs.filter((id) => !(id in fieldsMap));
    if (invalidFieldIDs.length > 0) {
      ctx.logger.error(`The ${checkingForm ? "form" : "section"} does not have fields.`, {
        invalidFieldIDs,
      });
      return false;
    }
    return true;
  }

  static isFormFieldHasRules(formField: IFormField, ruleIDs: string[], ctx: IContext) {
    if (!_.isArray(formField.rules) || _.isEmpty(formField.rules)) {
      ctx.logger.error(`The form field ${formField.ID} does not have rules.`);
      return false;
    }

    if (ruleIDs.length !== formField.rules.length) {
      ctx.logger.error(`The form field ${formField.ID} does not have all ruleIDs.`, { ruleIDs });
      return false;
    }
    const rulesMap = _.keyBy(formField.rules, "ID");
    const invalidRuleIDs = ruleIDs.filter((id) => !(id in rulesMap));
    if (invalidRuleIDs.length) {
      ctx.logger.error("The form field does not have rules.", { invalidRuleIDs });
      return false;
    }
    return true;
  }

  static async updateFormFieldState({
    orgID,
    form,
    fieldID,
    updatedProps,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    form: IFormRecord;
    orgID: string;
    updatedProps: Partial<IFormField>;
  }) {
    const availableProps = ["isRequired", "isVisible"];
    const fields = _.cloneDeep(form.fields);

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find(({ ID }) => ID === fieldID);

    // When nothing to update
    if (availableProps.every((item) => !(item in updatedProps))) {
      throw ApiResponse.invalidRequest("Invalid request.");
    }

    availableProps.forEach((item) => {
      // @ts-expect-error TS18048
      fieldForUpdate[item] = updatedProps[item];
    });

    const updatedForm = await Forms.update({
      orgID,
      form,
      updates: { fields },
      eventType: "update",
      ctx,
    });
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });
    return _.head(this.deleteCenterManagedFields([updatedForm], allFields, allSections));
  }

  static async pickDraftFormAndCleanup({
    orgID,
    formID,
    createdDateTime,
    ctx,
    creatorID,
  }: {
    createdDateTime: string;
    ctx: IContext;
    formID: string;
    orgID: string;
    creatorID?: string | null;
  }) {
    ctx.logger.verbose(`Getting form ${formID}...`);
    const formsForUpdate: IFormRecord[] = await Forms.getFormsForUpdate(ctx, orgID, formID);
    if (_.isEmpty(formsForUpdate)) {
      throw ApiResponse.notFound("Invalid formID.");
    }
    const orgForms = formsForUpdate.filter((item) => item.orgID === orgID);
    const standardForms = formsForUpdate.filter((item) => item.orgID === standardItemsOrgID);
    let formToUpdate;
    if (orgForms.length === 0) {
      if (standardForms.length === 1) {
        formToUpdate = await Forms.createDraftForm({
          ctx,
          orgID,
          // @ts-expect-error TS2339
          form: standardForms[0],
          createActive: null,
          creatorID,
        });
      } else {
        ctx.logger.error(`Were found ${standardForms.length} standard forms`);
        throw ApiResponse.notFound("Invalid formID.");
      }
    } else {
      const activeForms = [];
      const draftForms = [];
      orgForms.forEach((f) => {
        if (f.status === Status.Active) {
          // @ts-expect-error TS2345
          activeForms.push(f);
        } else {
          // @ts-expect-error TS2345
          draftForms.push(f);
        }
      });

      // @ts-expect-error TS2339
      const activeOrgForm = activeForms.find((f) => f.createdDateTime === createdDateTime);
      const currentDraftOrgFormIndex = draftForms.findIndex(
        // @ts-expect-error TS2339
        (f) => createdDateTime && f.createdDateTime === createdDateTime,
      );
      if (currentDraftOrgFormIndex > -1) {
        formToUpdate = draftForms[currentDraftOrgFormIndex];
        // Remove the current draft from the list so it's not deleted later
        draftForms.splice(currentDraftOrgFormIndex, 1);
      } else if (activeOrgForm) {
        formToUpdate = await Forms.createDraftForm({
          ctx,
          orgID,
          form: activeOrgForm,
          createActive: null,
          creatorID,
        });
      } else {
        formToUpdate = standardForms.find((f) => f.createdDateTime === createdDateTime);
        if (createdDateTime) {
          if (!formToUpdate) throw ApiResponse.invalidRequest("The form is not last version.");

          formToUpdate = await Forms.createDraftForm({
            ctx,
            orgID,
            form: formToUpdate,
            createActive: null,
            creatorID,
          });
        } else {
          formToUpdate = await Forms.createDraftForm({
            ctx,
            orgID,
            // @ts-expect-error TS2339
            form: activeForms[0] || standardForms[0],
            createActive: null,
            creatorID,
          });
        }
      }
      ctx.logger.verbose("Removing old draft forms...");
      for (const df of draftForms) {
        await Forms.hardDelete(orgID, df, ctx);
      }
    }

    return formToUpdate;
  }

  static async updateFormFieldDecorations({
    orgID,
    form,
    fieldID,
    updatedProps,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    form: IFormRecord;
    orgID: string;
    updatedProps: Partial<IField>;
  }) {
    const fields = _.cloneDeep(form.fields);

    // @ts-expect-error TS18048
    const fieldForUpdate = fields.find(({ ID }) => ID === fieldID) as IFormField;

    fieldForUpdate.decorations = {
      ...fieldForUpdate.decorations,
      ...updatedProps,
    };

    return await Forms.update({ orgID, form, updates: { fields }, eventType: "update", ctx });
  }

  static async addFieldToForms(field: IFieldRecord, ctx: IContext): Promise<void> {
    ctx.logger.verbose("Adding field to forms", { field });
    const { orgID } = ctx.user;
    const forms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.FORM,
      embedFieldProperties: false,
      includeDeletedFields: false,
      includeCenterManagedFields: true,
    });
    const exportForms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.EXPORT_FORM,
      embedFieldProperties: false,
      includeDeletedFields: false,
      includeCenterManagedFields: false,
    });
    const allForms = [...forms, ...exportForms];
    const formField = Forms.createNewFormField({ referenceID: field.ID });
    if (allForms.length) {
      ctx.logger.verbose(`Adding field ${field.ID} to ${allForms.length} forms.`);
      for (const form of allForms) {
        const formToUpdate =
          form.orgID === standardItemsOrgID
            ? await Forms.createDraftForm({ ctx, orgID, form, createActive: true })
            : form;
        const updatedForm = await Forms.addFieldToForm({
          orgID,
          form: formToUpdate,
          formField,
          ctx,
        });

        ctx.logger.verbose(`Field ${field.ID} was added to form`, { updatedForm });
      }
    } else {
      ctx.logger.warn(`Forms for orgID ${orgID} were not found.`);
    }
  }

  static async removeField(field, orgID, ctx): Promise<void> {
    let forms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.FORM,
      embedFieldProperties: false,
      includeDeletedFields: false,
      includeCenterManagedFields: true,
    });
    const exportForms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.EXPORT_FORM,
      embedFieldProperties: false,
      includeDeletedFields: false,
      includeCenterManagedFields: false,
    });
    forms = [...forms, ...exportForms];

    if (!forms.length) {
      ctx.logger.warn(`Forms for orgID ${orgID} were not found.`);
      return;
    }

    for (const form of forms) {
      await Forms.removeFieldFromForm({
        ctx,
        orgID: ctx.user.orgID,
        form,
        fieldID: field.ID,
        isFormFieldID: false,
      });
    }
  }

  static async toggleFieldFromForms({
    ctx,
    fieldID,
    addFieldToForm = false,
    isFormFieldID = true,
  }: {
    ctx: IContext;
    fieldID: string;
    addFieldToForm?: boolean;
    isFormFieldID?: boolean;
  }) {
    const { orgID } = ctx.user;
    // TRAV-479: requires centerManagedFields otherwise they get wiped from form
    const forms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.FORM,
      embedFieldProperties: false,
      includeDeletedFields: false,
      includeCenterManagedFields: true,
    });
    if (!forms.length) {
      ctx.logger.warn(`Forms for orgID ${orgID} not found.`);
    }

    ctx.logger.verbose(`Found ${forms.length} in orgID ${orgID}`);
    for (const form of forms) {
      const formToUpdate =
        form.orgID === standardItemsOrgID
          ? await Forms.createDraftForm({ ctx, orgID, form, createActive: true })
          : form;
      if (addFieldToForm) {
        // @ts-expect-error TS18048
        const hasFieldBeenAdded = form.fields.some((item) => item.ID === fieldID);
        if (hasFieldBeenAdded) {
          ctx.logger.verbose(`The field ${fieldID} is already exist in ${form.ID}`);
        } else {
          ctx.logger.verbose(`Adding field ${fieldID} to form ${form.ID}`);

          const formField = Forms.createNewFormField({ referenceID: fieldID }); // IFormField entity
          const updatedForm = await Forms.addFieldToForm({
            orgID,
            form: formToUpdate,
            formField,
            ctx,
          });
          ctx.logger.verbose(`Field ${fieldID} was added to form`, { updatedForm });
        }
      } else {
        ctx.logger.verbose(`Removing field ${fieldID} from form ${form.ID}`);

        const updatedForm = await Forms.removeFieldFromForm({
          ctx,
          orgID,
          form: formToUpdate,
          fieldID,
          isFormFieldID,
        });
        ctx.logger.verbose(`Field ${fieldID} was removed in form`, { updatedForm });
      }
    }
  }

  static isBookingSection(expense: IExpense, property = ""): boolean {
    const bookingPath = "fields.travel.booking";
    const bookingType: string = _.get(expense, `${bookingPath}.type`) || "";
    return !!bookingType && property === `${bookingPath}.${bookingType}` && bookingType !== "none";
  }

  static setPropertyToSectionFields({
    itemID,
    bookingSection,
    fields,
    entity,
  }: {
    bookingSection: ISectionRecord;
    entity;
    fields: IFieldRecord[];
    itemID: string;
  }): IFormField[] {
    const sectionFields: IFormField[] = [];
    const fieldsMap = _.keyBy(fields, "ID");

    // @ts-expect-error TS2769
    const val = _.get(entity, bookingSection?.property);
    const isBookingSection = this.isBookingSection(entity, bookingSection?.property);

    // @ts-expect-error TS18048
    bookingSection.fields.forEach((sectionField) => {
      const fieldRecord =
        // @ts-expect-error TS2769
        _.get(fieldsMap, sectionField.ID) || _.get(fieldsMap, sectionField.referenceID);
      const rules = _.cloneDeep(sectionField?.rules);
      if (_.isArray(val) && val?.length) {
        for (let index = 0; index < val.length; index++) {
          const clonedSectionField = _.cloneDeep(sectionField);
          clonedSectionField.ID = `${clonedSectionField.ID}|${itemID}${index}`;
          sectionFields.push({
            ...(clonedSectionField as IFormField),
            property: fieldRecord?.property.replace(
              new RegExp("\\" + bookingSection.placeholderValue, "g"),
              index.toString(),
            ),

            // @ts-expect-error TS2322
            rules: rules?.length
              ? rules?.map((rule) => {
                  rule.conditions = rule?.conditions?.map((condition) => {
                    _.set(
                      condition,
                      "property",
                      condition?.property?.replace(
                        new RegExp("\\" + bookingSection.placeholderValue, "g"),
                        index.toString(),
                      ),
                    );
                    return condition;
                  });
                  return rule;
                })
              : null,
          });
        }
      } else if (isBookingSection) {
        const clonedSectionField = _.cloneDeep(sectionField);
        clonedSectionField.ID = `${clonedSectionField.ID}|${itemID}0`;
        sectionFields.push({
          ...(clonedSectionField as IFormField),
          property: fieldRecord?.property.replace(
            new RegExp("\\" + bookingSection.placeholderValue, "g"),
            "0",
          ),

          // @ts-expect-error TS2322
          rules: rules?.length
            ? rules?.map((rule) => {
                rule.conditions = rule?.conditions?.map((condition) => {
                  _.set(
                    condition,
                    "property",
                    condition?.property?.replace(
                      new RegExp("\\" + bookingSection.placeholderValue, "g"),
                      "0",
                    ),
                  );
                  return condition;
                });
                return rule;
              })
            : null,
        });
      }
    });
    return sectionFields;
  }

  /**
   * CV3-21741: In order to better support mobile clients, the travel field types inherit
   * both enabled and required from child properties. This ensures no enabled/required fields
   * are ever hidden by a hidden parent, but also allows clients to know if a section contains
   * enabled/required fields inside of it.
   */
  private static applyInheritedSectionProperties(ctx: IContext, formFields: any[]): any[] {
    if (formFields?.length < 1) {
      // @ts-expect-error TS2322
      return;
    }
    for (const section of formFields) {
      if (section.type != "Section" || section.fields?.length < 1) {
        continue;
      }
      // Walk depth-first in case we ever have nested sections that inherit values
      Forms.applyInheritedSectionProperties(ctx, section.fields);
      // Skip any sections we don't care about
      if (!sectionsThatInheritEnabled.has(section.name)) {
        continue;
      }
      // Anything past here disable values, so we can skip it if they're already false
      if (!section.isEnabled && section.isRequired) {
        continue;
      }
      // Reset these values to false. They will remain so if none of their fields are true.
      section.isEnabled = false;
      section.isRequired = false;
      for (const field of section.fields) {
        if (field.isEnabled) {
          section.isEnabled = true;
        }
        if (field.isRequired) {
          section.isRequired = true;
        }
        // Break out of the loop early if we can
        if (section.isRequired && section.isEnabled) {
          break;
        }
      }
    }
    return formFields;
  }

  static getFieldsFromSections = ({
    ctx,
    sections,
    sectionsMap,
    entity,
    fields,
  }: {
    ctx: IContext;
    entity;
    fields: IFieldRecord[];
    sections: IFormSection[];
    sectionsMap: Record<string, ISectionRecord>;
  }): { lockedFields: string[]; sectionFields: IFormField[]; sections: IFormSection[] } => {
    const sectionFields: IFormField[] = [];
    const lockedFields: string[] = [];
    let isDisableTripDetails = false;
    let isDisableBooking = false;

    const buildSection = (items: (IFormField | IFormSection)[]) => {
      return items.reduce(
        (acc, item) => {
          // @ts-expect-error TS2769
          const sectionFromMap = _.get(sectionsMap, item.referenceID);
          const sectionName = sectionFromMap?.name;
          if (sectionFromMap) {
            if (_.isEmpty(sectionFromMap)) {
              return acc;
            }
            const hasTravelGAEnabled = ctx.user.hasToggle("forms.travel.bookingMatching"); // Travel GA features
            const hasTripContextEnabled = ctx.user.hasToggle("forms.travel.tripContext");

            const section = item as IFormSection;
            let mutatedSection = section;
            if (entity) {
              const rule = (section?.rules || []).find((el) => Conditions.match(entity, el));
              ctx.logger.verbose("List of rules for gen exp", {
                sectionRules: JSON.stringify(section.rules),
              });
              ctx.logger.verbose(
                `The following rules are matched to ${sectionName} - ${mutatedSection.referenceID}:`,
                { rule: JSON.stringify(rule) },
              );
              if (rule) {
                // Preventing unit test data pollution
                mutatedSection = _.cloneDeep(section);

                FieldActions.execute({
                  entity: mutatedSection as unknown as IEvaluatedFormField,
                  actions: rule.actions!,
                  ctx,
                  expense: entity,
                });
              }
            }
            ctx.logger.verbose(
              `Mutated section ${mutatedSection.referenceID} after rules are executed:`,
              { mutatedSection },
            );

            // TODO: port this over config, some day
            const bookingIsCredit = _.get(entity, "fields.travel.booking.isCredit") || false; // safe to treat a missing property as not-a-credit
            const bookingType = _.get(entity, "fields.travel.booking.type");
            const isBooking = _.get(entity, "fields.travel.isBooking", false);
            const hasLevel2Source = _.get(entity, "fields.travel.booking.transaction.hasLevel2");
            const hasTMCSource = _.get(entity, "fields.travel.booking.tmc.hasTMC");
            // this set of Travel GA features will be released first before Trip Context
            const hideLodging =
              bookingType === BookingType.hotel && !ctx.user.hasToggle("forms.travel.lodging");
            const hasNoBooking =
              bookingIsCredit ||
              hideLodging ||
              (bookingType === BookingType.none && !isBooking) ||
              bookingType === BookingType.fee ||
              bookingType === BookingType.misc ||
              ((bookingType === BookingType.vehicleRental || bookingType === BookingType.airfare) &&
                !(hasLevel2Source || hasTMCSource) &&
                !hasTravelGAEnabled);
            const hasBookingOverride = _.get(entity, "fields.travel.isBooking"); // overriden by user;
            switch (sectionFromMap.name) {
              case "Trip Details":
                //rail booking type is not supported yet
                if (
                  (hasNoBooking &&
                    (!hasTravelGAEnabled || !hasTripContextEnabled || !hasBookingOverride)) ||
                  bookingType === "rail"
                ) {
                  mutatedSection.isVisible = false;
                  mutatedSection.isEnabled = false;
                  mutatedSection.isRequired = false;
                  isDisableTripDetails = true;
                }
                break;

              case "Booking":
                if (bookingIsCredit || hideLodging || isDisableTripDetails) {
                  mutatedSection.isVisible = false;
                  mutatedSection.isEnabled = false;
                  mutatedSection.isRequired = false;
                  isDisableBooking = true;
                }
                break;
            }

            // Now that we've checked if this section is truly visible/enabled, we can skip it if it's not.
            if (
              !mutatedSection?.isVisible ||
              (!mutatedSection?.isEnabled && !sectionsThatInheritEnabled.has(sectionFromMap.name))
            ) {
              return acc;
            }

            const adjustedInnerFields = sectionFromMap.placeholderValue
              ? Forms.setPropertyToSectionFields({
                  itemID: item.ID,
                  bookingSection: sectionFromMap,
                  fields,
                  entity,
                })
              : sectionFromMap.fields;

            // @ts-expect-error TS2345
            const { sections: builtInnerFields } = buildSection(adjustedInnerFields);

            // CV3-21741: In order to better support mobile clients, the travel field types inherit
            // both enabled and required from child properties. This ensures no enabled/required fields
            // are ever hidden by a hidden parent, but also allows clients to know if a section contains
            // enabled/required fields inside of it.
            if (
              sectionsThatInheritEnabled.has(sectionFromMap.name) &&
              (!mutatedSection.isEnabled || !mutatedSection.isRequired)
            ) {
              for (const field of builtInnerFields) {
                // @ts-expect-error TS2339
                if (field.isEnabled) {
                  mutatedSection.isEnabled = true;
                }

                // @ts-expect-error TS2339
                if (field.isRequired) {
                  mutatedSection.isRequired = true;
                }
                // Break out of the loop early if we can
                if (mutatedSection.isRequired && mutatedSection.isEnabled) {
                  break;
                }
              }
            }

            // Now that we've checked if this section is truly enabled, we can skip it if it's not.
            if (!mutatedSection.isEnabled) {
              return acc;
            }

            // @ts-expect-error TS2488
            lockedFields.push(...sectionFromMap.lockedFields);
            ctx.logger.verbose(`Built section ${mutatedSection?.referenceID}:`, { mutatedSection });
            ctx.logger.verbose("Travel-related inner fields:", { builtInnerFields });

            // @ts-expect-error TS2345
            acc.sections.push({
              ...mutatedSection,
              fields: builtInnerFields,
            });
          } else {
            const updatedItem = _.cloneDeep(item as IFormField);
            if (isDisableTripDetails || isDisableBooking) {
              if (!updatedItem?.property) {
                const currentField = fields.find((field) => field?.ID === updatedItem?.referenceID);
                if (currentField) {
                  updatedItem.property = currentField?.property;
                }
              }
              if (
                updatedItem?.property?.includes("fields.travel.booking") ||
                (updatedItem?.property?.includes("action.travel") &&
                  isDisableTripDetails &&
                  updatedItem?.property !== "action.travel.isBooking")
              ) {
                updatedItem.isVisible = false;
                updatedItem.isEnabled = false;
                updatedItem.isRequired = false;
                updatedItem.rules = [];
              }
            }
            sectionFields.push(updatedItem as IFormField);

            // @ts-expect-error TS2345
            acc.sections.push(updatedItem as IFormField);
          }
          return acc;
        },
        { sections: [] },
      );
    };

    const sectionItems = buildSection(sections);
    return { sections: sectionItems.sections, sectionFields, lockedFields };
  };

  static embedSectionsToForm({
    ctx,
    entity,
    fieldsOrSection,
    sectionsMap,
    fieldsAll,
  }: {
    ctx: IContext;
    entity;
    fieldsAll: IFieldRecord[];
    fieldsOrSection: (IFormField | IFormSection)[];
    sectionsMap: Record<string, ISectionRecord>;
  }): {
    formFields: IFormField[];
    lockedFields: string[];
    sectionFields: IFormField[];
    sections: IFormSection[];
  } {
    const separateSectionAndFields = (
      fieldsOrSections: (IFormField | IFormSection)[],
      sectionsMaps: Record<string, ISectionRecord>,
    ) => {
      const formFields: IFormField[] = [];
      const sections: IFormSection[] = [];

      fieldsOrSections.forEach((item) => {
        // @ts-expect-error TS2769
        const sectionFromMap = _.get(sectionsMaps, item.referenceID);

        if (sectionFromMap) {
          sections.push(_.cloneDeep(item as IFormSection));
        } else {
          formFields.push(_.cloneDeep(item as IFormField));
        }
      });
      return { formFields, sections };
    };
    const fieldsAndSections = separateSectionAndFields(fieldsOrSection, sectionsMap);
    const sectionItems = Forms.getFieldsFromSections({
      ctx,
      sections: fieldsAndSections.sections,
      sectionsMap,
      entity,
      fields: fieldsAll,
    });
    return {
      formFields: fieldsAndSections.formFields,
      sectionFields: sectionItems.sectionFields,
      sections: sectionItems.sections,
      lockedFields: sectionItems.lockedFields,
    };
  }

  static addSectionsToField({
    updatedItem,
    fields,
    sectionFieldsMapForNames,
    index,
  }: {
    fields: IField[];
    index: number;
    sectionFieldsMapForNames: _.Dictionary<IEvaluatedFieldType[]>;
    updatedItem;
  }) {
    const cloneUpdatedItem = _.cloneDeep(updatedItem);
    cloneUpdatedItem.ID = `${cloneUpdatedItem.ID}${index}`;
    const filteredFields = _.filter(
      fields,
      (field) => field.ID.split("|")[1] === cloneUpdatedItem.ID,
    );
    const fieldsWithSection = filteredFields.map((field: IField) => {
      const fieldID = field.ID;
      const sectionField: any = sectionFieldsMapForNames[fieldID]?.[0];
      return { ...field, ...sectionField, ID: fieldID.split("|")[0] };
    });
    return { ...cloneUpdatedItem, fields: fieldsWithSection };
  }

  static spreadFieldsToForm({
    spreadFieldsToForm,
    sections,
    sectionsMap,
    supportSections,
    entity,
    deleteValuesIfHidden,
  }: {
    deleteValuesIfHidden: boolean;
    entity;
    sections: IFormSection[];
    sectionsMap: Record<string, ISectionRecord>;
    spreadFieldsToForm: IEvaluatedFieldType[];
    supportSections: boolean;
  }): IEvaluatedFieldType[] {
    let spreadedFieldsToForm: any = [];
    const sectionFieldsMap = _.groupBy(spreadFieldsToForm, "ID");
    const sectionFieldsMapForNames = _.clone(sectionFieldsMap);

    const setFields = (items): IEvaluatedFieldType[] => {
      return items.reduce((acc, item) => {
        //Delete rules property from response
        if (item?.rules) {
          delete item.rules;
        }
        if (item.referenceID && sectionsMap[item.referenceID]) {
          const section = sectionsMap[item.referenceID];
          if (_.isEmpty(section) || !item.isVisible || !item.isEnabled || item.isInline) {
            return acc;
          }
          const updatedItem = {
            ...item,
            name: section.name,
            description: section.description,
            type: section.type,
            lockedFields: section.lockedFields,
            fields: setFields(item.fields),
          };
          if (section.placeholderValue) {
            // @ts-expect-error TS2769
            const val = _.get(entity, section?.property);
            const isBookingSection = this.isBookingSection(entity, section?.property);
            if (_.isArray(val) && val?.length) {
              for (let index = 0; index < val.length; index++) {
                const withSection = this.addSectionsToField({
                  updatedItem,
                  fields: item.fields,
                  sectionFieldsMapForNames,
                  index,
                });
                acc.push(withSection);
              }
            } else if (isBookingSection) {
              const withSection = this.addSectionsToField({
                updatedItem,
                fields: item.fields,
                sectionFieldsMapForNames,
                index: 0,
              });
              acc.push(withSection);
            }
          } else {
            acc.push(updatedItem);
          }
        } else if (sectionFieldsMap[item.ID]?.length) {
          // @ts-expect-error TS2532
          const fields = sectionFieldsMap[item.ID].map((field) => {
            if (deleteValuesIfHidden && !field.isVisible) {
              // @ts-expect-error values might not exist on expected type
              delete field.values;
            }
            return field;
          });
          acc.push(...fields);
          delete sectionFieldsMap[item.ID];
        }

        return acc;
      }, []);
    };

    if (supportSections) {
      spreadedFieldsToForm = setFields(sections);
    }

    const formFields = Object.values(sectionFieldsMap)
      .flat()
      .map((field) => {
        if (deleteValuesIfHidden && !field.isVisible) {
          // @ts-expect-error values might not exist on expected type
          delete field.values;
        }
        return field;
      });

    return [...formFields, ...spreadedFieldsToForm];
  }

  static async embedSectionsAndEvaluateFields({
    formFields,
    sections,
    ctx,
    supportSections = false,
    handler,
    deleteValuesIfHidden = false,
    entity,
    fieldsAll,
  }: {
    ctx: IContext;
    deleteValuesIfHidden: boolean;
    entity;
    fieldsAll: IFieldRecord[];
    formFields: (IFormField | IFormSection)[];
    handler: (formFields: IEvaluatedFieldType[]) => Promise<IEvaluatedFieldType[]>;
    sections: ISectionRecord[];
    supportSections: boolean;
  }) {
    const sectionsMap = _.keyBy(sections, "ID");
    // make deep copy of forms
    const formFieldsToEmbedProperties = _.cloneDeep(formFields);

    const {
      formFields: useFormFields,
      sectionFields,
      sections: mutatedSections,
      lockedFields,
    } = this.embedSectionsToForm({
      ctx,
      entity,
      fieldsOrSection: formFieldsToEmbedProperties,
      sectionsMap,
      fieldsAll,
    });

    let spreadFieldsToForm: IEvaluatedFieldType[] = [...useFormFields, ...sectionFields];
    if (handler) {
      spreadFieldsToForm = await handler(spreadFieldsToForm);
    }

    spreadFieldsToForm = Forms.spreadFieldsToForm({
      spreadFieldsToForm,
      sections: mutatedSections,
      sectionsMap,
      supportSections,
      entity,
      deleteValuesIfHidden,
    });

    if (supportSections) {
      spreadFieldsToForm = this.addFieldsWithoutSectionIntoExpenseDetailsSection(
        spreadFieldsToForm,
        entity.isASplit,
      );
    }
    spreadFieldsToForm = this.setReferenceIDInsteadOfID(spreadFieldsToForm, sectionsMap);

    spreadFieldsToForm = Forms.applyInheritedSectionProperties(ctx, spreadFieldsToForm);

    return {
      fields: spreadFieldsToForm,
      lockedFields,
    };
  }

  private static addFieldsWithoutSectionIntoExpenseDetailsSection(
    formFields: IEvaluatedFieldType[],
    isASplit: boolean,
  ): IEvaluatedFieldType[] {
    if (isASplit) {
      // we dont return a synthetic 'Expense Details' section for splits
      return formFields;
    }

    let mappedFormFields = formFields.reduce<IEvaluatedFieldType[]>((acc, field) => {
      const fieldType = "type" in field ? field.type : undefined;
      const fieldProperty = "property" in field ? field.property : undefined;
      const shouldEmbed = !["fields.travel.isTrip"].includes(fieldProperty ?? "");

      if (fieldType !== FormFieldItemType.SECTION) {
        // Allow fields to exists outside of section

        if (!shouldEmbed) acc.push(field);
        // Insert "Expense Details" section
        const expenseDetailsSection = acc.find(
          (item): item is IFormSection =>
            "type" in item &&
            item.type === FormFieldItemType.SECTION &&
            item.name === "Expense Details",
        );
        if (!expenseDetailsSection) {
          // Criar seção sintética "Expense Details"
          // Usando cast explícito via unknown pois esta é uma seção gerada dinamicamente
          const newSection = {
            ID: "",
            name: "Expense Details",
            fields: shouldEmbed ? [field as IFormField | IFormSection | IFormMessage] : [],
            isInline: false,
            isRequired: true,
            isVisible: true,
            isEnabled: true,
            type: FormFieldItemType.SECTION,
          } as unknown as IEvaluatedFieldType;
          return [...acc, newSection];
        }

        if (shouldEmbed && expenseDetailsSection.fields) {
          expenseDetailsSection.fields.push(field as IFormField | IFormSection | IFormMessage);
        }
        return acc;
      }

      return [...acc, field];
    }, []);

    const expenseDetailsSectionIndex = mappedFormFields.findIndex(
      (item): item is IFormSection =>
        "type" in item &&
        item.type === FormFieldItemType.SECTION &&
        item.name === "Expense Details",
    );

    if (expenseDetailsSectionIndex !== -1) {
      const section = mappedFormFields[expenseDetailsSectionIndex] as IFormSection;

      // splits field should be last because of create split/ add split buttons
      const splitsFieldIndex = section.fields?.findIndex(
        (f) => "property" in f && f.property === "splits",
      );

      if (splitsFieldIndex !== undefined && splitsFieldIndex !== -1 && section.fields) {
        const { fields } = section;
        const splitsField = fields[splitsFieldIndex];
        if (splitsField) {
          // Move splits field to the end
          section.fields = [
            ...fields.slice(0, splitsFieldIndex),
            ...fields.slice(splitsFieldIndex + 1),
            splitsField,
          ];
        }
      }

      // Move expense details section to the end
      const expenseDetailsSection = mappedFormFields[expenseDetailsSectionIndex];
      if (expenseDetailsSection) {
        mappedFormFields = [
          ...mappedFormFields.slice(0, expenseDetailsSectionIndex),
          ...mappedFormFields.slice(expenseDetailsSectionIndex + 1),
          expenseDetailsSection,
        ];
      }
    }

    return mappedFormFields;
  }

  static deleteDuplicateFormFieldsWithSameID(
    form: IFormRecord,
    ctx: IContext,
  ): (IFormField | IFormSection)[] {
    // Forms should not have duplicate fields with the same ID. If we want duplicates in a form, we need to use a referenceID.
    const uniqFormFields = _.uniqBy(form.fields, "ID");

    // @ts-expect-error TS18048
    if (form.fields.length !== uniqFormFields.length) {
      // @ts-expect-error TS18048
      const fieldIDs = form.fields.map(({ ID }) => ID);
      const duplicates = fieldIDs.filter((ID, index) => fieldIDs.indexOf(ID) !== index);
      ctx.logger.warn(
        `Form ${form.ID} has duplicate fields with the same ID. The following duplicates will be removed:`,
        { duplicates },
      );
      return uniqFormFields;
    }

    // @ts-expect-error TS2322
    return form.fields;
  }

  static setReferenceIDInsteadOfID(formFields, sectionsMap) {
    return formFields.map((field) =>
      sectionsMap[field.referenceID] ||
      (field.name === "Expense Details" && field.type === "Section")
        ? {
            ...field,
            fields: field.fields?.length
              ? this.setReferenceIDInsteadOfID(field.fields, sectionsMap)
              : field.fields,
          }
        : _.omit(
            {
              ...field,
              ID: field.referenceID ?? field.ID,
            },
            ["referenceID"],
          ),
    );
  }

  static getUserIDsFromFieldRules(formFields: (IFormField | IFormSection)[]): string[] {
    const usersIDs = new Set<string>();

    _.forEach(formFields, (formField) => {
      _.forEach(formField?.rules, (rule) => {
        _.forEach(rule?.conditions, (condition) => {
          if (condition?.property === "userID") {
            const value = parseIfJSON(condition?.value);
            if (_.isArray(value)) {
              value?.forEach((item: string) => usersIDs.add(item));
            } else {
              usersIDs.add(value as string);
            }
          }
        });
      });
    });

    return [...usersIDs];
  }

  static updateFieldRulesWithUsersData(
    formFields: (IFormField | IFormSection)[],
    usersMap: Partial<IUser>,
  ) {
    return _.map(formFields, (field) => {
      if (field?.rules?.length) {
        field.rules = _.map(field.rules, (rule) => {
          if (rule?.conditions?.length) {
            rule.conditions = _.map(rule.conditions, (condition) => {
              if (condition.property === "userID") {
                const value = parseIfJSON(condition?.value);
                condition.value = _.isArray(value)
                  ? value?.map((item: string) => usersMap[item])
                  : usersMap[value];
              }
              return condition;
            });
          }
          return rule;
        });
      }
      return field;
    });
  }

  static async injectUsersForRules(
    formFields: (IFormField | IFormSection)[],
    orgID: string,
    ctx: IContext,
  ) {
    const usersIDs = Forms.getUserIDsFromFieldRules(formFields);
    const users: Partial<IUser>[] = await Users.getBatchUsers_private(ctx, {
      userIDs: [...usersIDs],
      orgID,
      properties: ["ID", "firstName", "lastName"],
      includeArchived: true,
    });

    const usersMap = users.reduce((acc, item) => {
      // @ts-expect-error TS2538
      acc[item.ID] = { ID: item.ID, fullName: `${item.firstName} ${item.lastName}` };
      return acc;
    }, {});
    return Forms.updateFieldRulesWithUsersData(formFields, usersMap);
  }

  static async activateForm({
    formID,
    orgID,
    createdDateTime,
    standardSectionsSync = false,
    ctx,
  }: {
    createdDateTime: string | null;
    ctx: IContext;
    formID: string;
    orgID: string;
    standardSectionsSync?: boolean | string;
  }) {
    ctx.logger.verbose(`Getting forms by ${formID}...`);
    const formsForUpdate = await Forms.getFormsForUpdate(ctx, ctx.user.orgID, formID);
    if (!formsForUpdate) {
      throw ApiResponse.notFound("Invalid formID.");
    }

    // @ts-expect-error TS2322
    const activeOrgForm: IFormRecord = formsForUpdate.find(
      (f) => f.status === Status.Active && f.orgID === ctx.user.orgID,
    );
    const draftForms = formsForUpdate.filter(
      (f) => f.status === Status.Draft && f.orgID === ctx.user.orgID,
    );
    if (draftForms.length === 0) {
      // Nothing to update
      throw ApiResponse.noContent();
    }

    // Don't activate if caller didn't provide createdDateTime of last version
    let newForm = draftForms.find((df) => df.createdDateTime === createdDateTime);

    // Don't require createdDateTime comparison for standardSectionsSync endpoint - find latest draft
    if (standardSectionsSync) {
      [newForm] = [...draftForms].sort((a, b) =>
        b.createdDateTime.localeCompare(a.createdDateTime),
      );
    }

    if (!newForm) {
      throw ApiResponse.invalidRequest("The form is not last version.");
    }
    const updates = Forms.getUpdates(newForm, { status: Status.Active });

    // @ts-expect-error TS2345
    newForm = await Forms.update({ orgID, form: newForm, updates, eventType: "update", ctx });
    if (activeOrgForm) {
      await Forms.hardDelete(orgID, activeOrgForm, ctx);
    }
    ctx.logger.verbose("New active expense form", newForm);

    await SNSPublisher.publishDraftForm(formID, ctx);
    const allFields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    const allSections = await Sections.getByOrgID({
      orgID,
      ctx,
      showDeleted: true,
      showCenterManagedFields: true,
    });

    return _.head(Forms.deleteCenterManagedFields([newForm], allFields, allSections));
  }
}
