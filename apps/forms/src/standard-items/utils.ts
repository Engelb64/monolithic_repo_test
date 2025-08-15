import * as _ from "lodash";

import { BookingDataSource, type BookingType } from "@core/center-sdk";
import { Time, Utils } from "@core/common";
import { ConditionOperator, type IEvaluation } from "@core/rule-builder";

import type { IFormFieldEvaluation, IFormRecord } from "../Forms";
import { FormFieldItemType, standardItemsOrgID, Status } from "../Snapshots";
import {
  ValuesDataSource,
  type IAction,
  type IFieldRecord,
  type IFormField,
  type IFormFieldTemplate,
  type IFormSection,
  type ISectionRecord,
  type ISectionTemplate,
} from "../Types";

export type FieldsMap = Record<string, IFieldRecord>;
export type SectionsMap = Record<string, ISectionRecord>;
export type ActionsMap = Record<string, IAction>;

function convertStandardFieldRules(
  rules: (IEvaluation & { ID?: string })[],
): IFormFieldEvaluation[] {
  return rules.map((rule) => ({
    ...rule,
    // add IDs to rules, if there are no existing ones
    ID: rule.ID || Utils.newID(),
  }));
}

function convertFieldsToFormFields({
  intermediateFields,
  lockedFieldsProperties,
  fieldsMap,
  sectionsMap,
  actionsMap,
}: {
  fieldsMap: FieldsMap;
  intermediateFields: (IFormFieldTemplate | Omit<IFormSection, "ID">)[];
  lockedFieldsProperties: string[];
  sectionsMap: SectionsMap | Partial<ISectionTemplate>;
  actionsMap?: ActionsMap;
}): { formFields: (IFormField | IFormSection)[]; lockedFields: string[] } {
  const formFields: (IFormField | IFormSection)[] = [];
  const lockedFields: string[] = [];

  for (const item of intermediateFields) {
    let fieldOrSection;

    // @ts-expect-error TS2538
    if (sectionsMap[item.name]) {
      fieldOrSection = item as IFormSection;
      const standardSection = sectionsMap[fieldOrSection.name];
      const formSection = {
        ID: Utils.newID(),
        isRequired: fieldOrSection.isRequired,
        isVisible: fieldOrSection.isVisible,
        isEnabled: _.isBoolean(fieldOrSection.isEnabled) ? fieldOrSection.isEnabled : true,
        isInline: fieldOrSection.isInline,
        referenceID: standardSection.ID,
        rules: fieldOrSection.rules,
      };
      formFields.push(formSection);
      // } else if (actionsMap[item.property]) {
    } else {
      fieldOrSection = item as IFormField;
      let fieldFromMap = fieldsMap[fieldOrSection.property || fieldOrSection.name];
      if (!fieldFromMap) {
        // @ts-expect-error TS18048
        fieldFromMap = actionsMap[item.property]?.action as IFieldRecord;
      }
      if (fieldFromMap) {
        const formField = {
          ID: fieldFromMap.ID,
          isRequired: fieldOrSection.isRequired,
          isVisible: fieldOrSection.isVisible,
          decorations: null,
          isEnabled: _.isBoolean(fieldOrSection.isEnabled) ? fieldOrSection.isEnabled : true,
        };
        if (_.isEmpty(fieldOrSection.rules) === false) {
          _.set(formField, "rules", convertStandardFieldRules(fieldOrSection.rules));
        }

        if (fieldFromMap.type === FormFieldItemType.MESSAGE) {
          _.set(formField, "isInteractive", fieldOrSection.isInteractive);
        }

        // @ts-expect-error TS2345
        formFields.push(formField);
      }
    }
  }

  for (const fieldProperty of lockedFieldsProperties) {
    const standardField = fieldsMap[fieldProperty];
    const standardSection = sectionsMap[fieldProperty];
    if (standardField || standardSection) {
      lockedFields.push(standardField?.ID || standardSection?.ID);
    }
  }
  return { formFields, lockedFields };
}

export const StandardItemsUtils = {
  createFieldRecord(orgID: string, existingField: any, creatorID: string) {
    const newField: IFieldRecord = {
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      importedDateTime: Time.now(),
      creatorID,
      isUserDefined: existingField.isUserDefined || false,
      name: existingField.name || existingField.property,
      description: existingField.description,
      isDeleted: false,
      orgID,
      property: existingField.property,
      type: FormFieldItemType.FIELD,
      uiType: existingField.uiType,
      valueType: existingField.valueType,
      ID: Utils.newID(),
      canBeUsedOn: existingField.canBeUsedOn,
      defaultValue: existingField.defaultValue,
      connectorID: existingField.connectorID,
      connectorTypeCode: existingField.connectorTypeCode,
      isCenterManaged: existingField.isCenterManaged || false,
      status: existingField.staus || Status.Active,
      importStartedDateTime: existingField.importStartedDateTime || null,
    };

    if (_.isArray(existingField.values) && !_.isEmpty(existingField.values)) {
      newField.values = existingField.values;
      newField.valuesDataSource = ValuesDataSource.formsResponse;
    }

    if (existingField.valuesDataSource) newField.valuesDataSource = existingField.valuesDataSource;

    if (existingField.rules) newField.rules = existingField.rules;

    return newField;
  },

  createMessageRecord(orgID: string, existingMessage: any, creatorID: string) {
    const newMessage: IFieldRecord = {
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      importedDateTime: Time.now(),
      creatorID,
      isUserDefined: existingMessage.isUserDefined || false,
      name: existingMessage.name || existingMessage.property,
      description: existingMessage.description,
      isDeleted: false,
      orgID,
      property: existingMessage.property,
      type: FormFieldItemType.MESSAGE,
      uiType: existingMessage.uiType,
      valueType: existingMessage.valueType,
      ID: Utils.newID(),
      canBeUsedOn: existingMessage.canBeUsedOn,
      defaultValue: existingMessage.defaultValue,
      connectorID: existingMessage.connectorID,
      connectorTypeCode: existingMessage.connectorTypeCode,
      isCenterManaged: existingMessage.isCenterManaged || false,
      status: existingMessage.staus || Status.Active,
      importStartedDateTime: existingMessage.importStartedDateTime || null,
      data: existingMessage.data,
    };

    if (existingMessage.rules) newMessage.rules = existingMessage.rules;

    return newMessage;
  },

  createStandardForm({
    formOrSection,
    standardFieldsMap,
    creatorID,
    standardSectionsMap = {},
    standardActionsMap,
    placeholderValue,
  }: {
    creatorID: string;
    formOrSection: any;
    standardActionsMap: ActionsMap;
    standardFieldsMap: FieldsMap;
    standardSectionsMap: SectionsMap | Partial<ISectionTemplate>;
    placeholderValue?: string;
  }): IFormRecord | ISectionRecord {
    // TODO: Try to replace `convertFieldsToFormFields` with `Forms.embedFieldProperties`
    const { formFields, lockedFields } = convertFieldsToFormFields({
      intermediateFields: formOrSection.fields,
      lockedFieldsProperties: formOrSection.lockedFields,
      fieldsMap: standardFieldsMap,
      sectionsMap: standardSectionsMap,
      actionsMap: standardActionsMap,
    });
    formOrSection.ID = formOrSection.ID ?? Utils.newID();
    formOrSection.creatorID = creatorID;
    formOrSection.orgID = standardItemsOrgID;
    formOrSection.createdDateTime = Time.now();
    formOrSection.fields = formFields;
    formOrSection.lockedFields = lockedFields;
    formOrSection.placeholderValue = placeholderValue;

    return formOrSection;
  },
};

export const StandardRulesUtils = {
  hasFeatureFlagRule: (featureFlag, bool = true) => ({
    operator: bool ? ConditionOperator.INCLUDES : ConditionOperator.NOTINCLUDES,
    property: "toggles",
    value: featureFlag,
  }),

  isOrgIntegratedWithSpotnanaRule: (bool: boolean) => ({
    // NOTE: needs refactoring if there's work to create states on org integration like "active"/"inactive"
    // ATM: if an org has a Spotnana integration and they'd like to deactivate it, we just remove partnerFields.spotnana.orgID
    property: "organization.partnerFields.spotnana.orgID",
    operator: bool ? ConditionOperator.EXISTS : ConditionOperator.NOTEXISTS,
    value: true,
  }),

  hasUserBookingSource: (bool: boolean) => ({
    property: "fields.travel.booking.sourceIDs",
    operator: bool ? ConditionOperator.CONTAINSENTRY : ConditionOperator.NOTCONTAINSENTRY,
    value: { sourceName: BookingDataSource.user },
  }),

  hasL2BookingSource: (bool: boolean) => ({
    operator: ConditionOperator.EQ,
    property: "fields.travel.booking.transaction.hasLevel2",
    value: bool,
  }),

  hasTMCBookingSource: (bool: boolean) => ({
    operator: ConditionOperator.EQ,
    property: "fields.travel.booking.tmc.hasTMC",
    value: bool,
  }),

  hasBookingTypeOf: (types: BookingType[]) => ({
    operator: ConditionOperator.OF,
    property: "fields.travel.booking.type",
    value: types,
  }),

  hasBookingTypeNotOf: (types: BookingType[]) => ({
    operator: ConditionOperator.NOF,
    property: "fields.travel.booking.type",
    value: types,
  }),

  isExternalBooking: (bool: boolean) => ({
    operator: bool ? ConditionOperator.EQ : ConditionOperator.OF,
    property: "fields.travel.booking.isUnmanaged",
    value: bool ? true : [false, null],
  }),

  isOOP: (bool: boolean) => ({
    operator: ConditionOperator.EQ,
    property: "isOOP",
    value: bool,
  }),

  isBooking: (bool: boolean) => ({
    operator: ConditionOperator.EQ,
    property: "fields.travel.isBooking",
    value: bool,
  }),

  hasStatusOf: (statusList: string[], bool: boolean) => ({
    operator: bool ? ConditionOperator.OF : ConditionOperator.NOF,
    property: "status",
    value: statusList,
  }),

  isZeroAmount: {
    operator: ConditionOperator.EQ,
    property: "amount",
    value: 0,
  },

  isMerchantNameEqual: (merchant) => ({
    operator: ConditionOperator.EQ,
    property: "merchant.name",
    value: merchant,
  }),

  hasTravelRelatedMerchant: (bool: boolean) => ({
    property: "hasTravelRelatedMerchant",
    operator: ConditionOperator.EQ,
    value: bool,
  }),

  /**
   * Checks field properties injected by FormsEvaluation.injectFieldsIntoEntity()
   * @param propertyName
   * @param bool
   * @returns
   */
  hasTravelFieldRequired: (propertyName: string, bool = true) => ({
    property: propertyName,
    operator: ConditionOperator.EQ,
    value: bool,
  }),

  /**
   * Checks the entity if the value exists
   * @param propertyName
   * @param bool
   * @returns
   */
  hasValueInField: (propertyName: string, bool = true) => {
    const property = propertyName.includes("*") ? propertyName.replace(/[*]/g, "0") : propertyName;
    return {
      property,
      operator: bool ? ConditionOperator.EXISTS : ConditionOperator.NOTEXISTS,
      value: true,
    };
  },
};

export const StandardActionUtils = {
  shouldBeVisible: (bool: boolean) => ({
    property: "isVisible",
    value: bool,
    operator: "set",
  }),
  shouldBeEnabled: (bool: boolean) => ({
    property: "isEnabled",
    value: bool,
    operator: "set",
  }),
  shouldBeRequired: (bool: boolean) => ({
    property: "isRequired",
    value: bool,
    operator: "set",
  }),
};
