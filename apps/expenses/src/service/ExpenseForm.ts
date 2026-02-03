import _ from "lodash";

import { Forms, REVIEWED_STATUSES, type IExpense } from "@core/center-sdk";
import { ApiResponse, type IContext } from "@core/common";

import {
  DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST,
  EXCLUDED_NON_CLEARED_MILEAGE_FIELDS_LIST,
} from "./consts";
import { Level2DataEnrichment } from "./Level2DataEnrichment";

export class ExpenseForm {
  static getCalculatedPropertiesForKey(key, form): ICalculatedProperty[] {
    const match = _.find(form.fields, (field: IFormField) => {
      return field.property === key && !_.isEmpty(field.calculatedProperties);
    });

    return match ? match.calculatedProperties : [];
  }

  static getPropertyNameForKey(key, expense, formFields) {
    if (key === "merchantName") return "merchant.name";
    if (key === "merchantCategoryCode") return "merchant.categoryCode";
    if (key === "merchantID") return "merchant.ID";
    if (key === "receipt") return "hasReceipts";

    //If the key exists on the expense, then the key is the property name.
    if (key in expense) return key;

    //If the key exists in the form properties, then the key is the property name.
    const match = _.find(formFields, (field: IFormField) => {
      return field.property === key;
    });
    return match ? match.property : null;
  }

  static getPropertyValueForKey(key, expense, form) {
    const propertyName = ExpenseForm.getPropertyNameForKey(key, expense, form.fields);
    return _.get(expense, propertyName);
  }

  static async setDefaultAndCalculatedValuesOnFields(
    ctx: IContext,
    {
      body,
      form,
      expense,
      event,
    }: {
      body: any;
      form: IExpenseForm;
      event?: any;
      expense?: IExpense;
    },
  ): Promise<boolean> {
    let isExpenseChanged = false;
    // Set default value
    _.forEach(form.fields, (field) => {
      const isDefaultValueDefined = !_.isNil(field.defaultValue);
      const isExcludedField =
        [
          ...DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST,
          ...EXCLUDED_NON_CLEARED_MILEAGE_FIELDS_LIST,
        ].includes(field.property) || field.property.startsWith("fields.forex");

      if (
        isDefaultValueDefined &&
        _.get(expense, String(field.property)) === undefined &&
        (isExcludedField || !field.hidden)
      ) {
        if (expense) _.set(expense, String(field.property), field.defaultValue);
        if (event) _.set(event, String(field.property), field.defaultValue);
        isExpenseChanged = true;
      }
    });

    if (expense) {
      for (const field of form.fields) {
        const currencyCodeField = "fields.forex.originatingCurrency.amountRaw";

        // calculate distance field, which hidden on mileage form when distanceMode is Calculated
        const forceCalculatedFields = ["fields.mileage.distance"];
        // Invisible fields should not have an ability to set values from calculatedProperties, except forceCalculatedFields (for google map calculated distance)
        if (
          !field.calculatedProperties ||
          (field.hidden && !forceCalculatedFields.includes(field.property))
        ) {
          continue;
        }

        // Do not update amount unless the distance is changed for reviewed mileage expenses
        // As a result, reimbursement rate change + any field (except for distance) update won't recalculate reviewed expense's amount
        // TODO: Store reimbursement rate directly on expenses (and do not update it past reviewed expense status)
        // TODO: so that we could remove this if statement and use expense's rate inside Form service while calculating amount
        if (
          ["fields.mileage.distance", "customFields.distance"].includes(field.property) &&
          REVIEWED_STATUSES.includes(body.status ?? expense.status) &&
          _.isNil(_.get(body, "fields.mileage.distance"))
        ) {
          continue;
        }

        for (const calculatedProperty of field.calculatedProperties) {
          let forexFields = _.get(body, "fields.forex");
          if (!forexFields) forexFields = _.get(expense, "fields.forex");

          const expenseForexAmountRaw = _.get(
            expense,
            "fields.forex.originatingCurrency.amountRaw",
            0,
          );
          const originatingCurrencyAmountRaw = Math.round(
            _.get(forexFields, "originatingCurrency.amountRaw", expenseForexAmountRaw),
          );

          if (
            _.get(expense, calculatedProperty.property) !== calculatedProperty.value ||
            calculatedProperty.value === 0 ||
            expenseForexAmountRaw !== originatingCurrencyAmountRaw
          ) {
            ctx.logger.verbose(
              `Recalculated ${calculatedProperty.property}. New value is ${calculatedProperty.value}`,
            );
            isExpenseChanged = true;
            _.set(expense, calculatedProperty.property, calculatedProperty.value);
            if (event) _.set(event, calculatedProperty.property, calculatedProperty.value);

            // Duplicating OOP forex information into the same location that we use for card forex
            const currencyCodeName = _.get(forexFields, "originatingCurrency.name");

            if (field.property === currencyCodeField && currencyCodeName) {
              _.set(forexFields, "exchangeRate", calculatedProperty.rate);
              _.set(forexFields, "originatingCurrency.name", currencyCodeName);
              _.set(forexFields, "originatingCurrency.crossBorderFee", 0);
              _.set(forexFields, "billingCurrency.name", calculatedProperty.rateCurrencyCode);
              _.set(forexFields, "billingCurrency.amountRaw", Math.round(calculatedProperty.value));
              _.set(forexFields, "billingCurrency.crossBorderFee", 0);
              if (expense.isOOP) {
                _.set(forexFields, "originatingCurrency.amountRaw", originatingCurrencyAmountRaw);
                _.set(forexFields, "originatingCurrency.amountTotal", originatingCurrencyAmountRaw);
              }
              await ExpenseForm.enrichExpense(ctx, { forexFields, expense, event });
            }
          }
        }
      }
    }

    return isExpenseChanged;
  }

  static async enrichExpense(
    ctx: IContext,
    {
      forexFields,
      expense,
      event,
      body,
    }: {
      forexFields: any;
      body?: any;
      event?: any;
      expense?: IExpense;
    },
  ) {
    const enriched = await Level2DataEnrichment.enrichForEx(ctx, forexFields, true);

    if (enriched) {
      const forexData = {
        fields: {
          forex: enriched,
        },
      };
      _.merge(expense, forexData);
      if (event) {
        _.merge(event, forexData);
      }
      if (body) {
        _.merge(body, forexData);
      }
    }
  }

  static async setValueByKey(
    ctx: IContext,
    {
      key,
      body,
      form,
      expense,
      event,
    }: {
      body: any;
      form: IExpenseForm;
      key: string;
      event?: any;
      expense?: IExpense;
    },
  ) {
    let value = _.get(body, key);
    const property = ExpenseForm.getPropertyNameForKey(key, expense, form.fields);

    // Lookup value by ID in Forms service
    if (property && value) {
      const field = (form.fields || []).find((f) => f.property == property)!;
      if (field?.custom && ["dropdown-list-search", "dropdown-list"].includes(field.type)) {
        const listItem =
          field &&
          (await Forms.getListItemByID(ctx, {
            listItemID: value,
            fieldID: field.ID,
          }));
        if (listItem) {
          value = listItem.name;
        }
      }
    }
    const oldValue = _.get(expense, property);

    // Don't overwrite an existing value with null/undefined (risks overwriting defaults/fallbacks)
    if (oldValue && (value === null || value === undefined)) {
      return;
    }

    if (property && expense && !_.isEqual(oldValue, value)) {
      ctx.logger.verbose(
        `Updating ${property} from ${JSON.stringify(oldValue)} to ${JSON.stringify(value)}`,
      );
      if (expense) _.set(expense, property, value);
      if (event) _.set(event, property, value);
    }
  }

  static async useFormToSetValues(
    ctx: IContext,
    {
      body,
      form,
      expense,
      event,
    }: {
      body: any;
      event: any;
      expense: IExpense;
      form: IExpenseForm;
    },
  ): Promise<boolean> {
    const relatedFieldsToCurrent = {
      expenseTypeID: ["expenseTypeName"],
    };

    const defaultValuesWasChanged = await ExpenseForm.setDefaultAndCalculatedValuesOnFields(ctx, {
      body,
      form,
      expense,
      event,
    });

    const fieldsToUpdate = Object.keys(body);
    if (fieldsToUpdate.length === 1) {
      const modifiedReadonlyFields = form.fields
        .filter(
          (field) =>
            field.readOnly && field.property !== "fields.forex.originatingCurrency.amountRaw",
        )
        .map((field) => field.property)
        .map((property) => [property, _.get(body, property)])
        .filter(([, value]) => value !== undefined)
        .map(([property]) => property);

      if (!_.isEmpty(modifiedReadonlyFields)) {
        const fieldNoun = modifiedReadonlyFields.length > 1 ? "fields" : "field";

        throw ApiResponse.invalidRequest(
          `Readonly ${fieldNoun} ${modifiedReadonlyFields.join(", ")} cannot be modified`,
        );
      }
    }

    for (const key of fieldsToUpdate) {
      if (key === "customFields") {
        // Handle customFields - but only those defined in the form
        // This is by design - you cannot set arbitrary properties on expense
        if (body.customFields && typeof body.customFields === "object") {
          for (const customFieldKey of Object.keys(body.customFields)) {
            // Check if this customField is defined in the form
            const fieldProperty = `customFields.${customFieldKey}`;
            const field = _.find(form.fields, (f) => f.property === fieldProperty);
            
            // Only process if the field exists in the form
            if (field) {
              const newValue = body.customFields[customFieldKey];
              const originalValue = _.get(expense, `customFields.${customFieldKey}`);
              // Allow update if values are different
              // null is used to remove/clear a value (by design)
              if (!_.isEqual(newValue, originalValue)) {
                _.set(expense, `customFields.${customFieldKey}`, newValue);
                if (event) {
                  // Ensure customFields exists in event
                  if (!event.customFields) {
                    event.customFields = {};
                  }
                  event.customFields[customFieldKey] = newValue;
                }
              }
            }
          }
        }
      } else if (key === "fields") {
        // We want to keep whatever we have in fields already
        expense.fields = _.mergeWith(expense.fields, body.fields, (originalValue, newValue) => {
          // if we're merging two arrays then we don't want to merge them directly
          // just return new array
          if (_.isArray(originalValue) && _.isArray(newValue)) {
            return newValue;
          }
        });
        if (event) _.set(event, key, body[key]);
      } else if (
        ![
          "currencyCode",
          "customFields",
          "events",
          "fields",
          "ID",
          "policyID",
          "requiresAttention",
          "splits",
          "status",
        ].includes(key)
      ) {
        await ExpenseForm.setValueByKey(ctx, { key, body, form, expense, event });
      }
    }

    let invalidFieldExists = false;
    if (expense) {
      form.fields.forEach((field) => {
        if (_.isBoolean(field.isFieldValueValid) && field.isFieldValueValid === false) {
          ctx.logger.verbose(`${field.property} is invalid`);
          invalidFieldExists = true;
          // undefined would be ignored by projector and would trigger setting default value on next update
          // so set field to null to indicate that it was deleted
          _.set(expense, field.property, null);
          if (relatedFieldsToCurrent[field.property]) {
            relatedFieldsToCurrent[field.property].forEach((p) => {
              _.set(expense, p, null);
              if (event) _.set(event, p, null);
            });
          }
          if (event) _.set(event, field.property, null);
        }
      });
    }
    return defaultValuesWasChanged || invalidFieldExists || fieldsToUpdate?.includes("attendees");
  }

  static validatePolicyDefinedFieldType(body, form: IExpenseForm): string[] {
    const fieldsValidationErrors = [];
    for (const field of form.fields) {
      const providedValue = _.get(body, field.property);
      if (providedValue) {
        switch (field.type) {
          case "dropdown-list-search":
          case "dropdown-list": {
            break;
          }
          case "toggle": {
            if (_.isBoolean(providedValue) === false) {
              if (field.errors === undefined) field.errors = [];
              const err = `Property ${field.property} of type "${
                field.type
              }" has value of incorrect type "${typeof providedValue}".`;
              field.errors.push({ message: err });
              // @ts-expect-error TS2345
              fieldsValidationErrors.push(err);
            }
            break;
          }
          case "string": {
            if (
              field.valueType === "Int" &&
              field.limit !== 0 && // @ts-expect-error TS18048
              field.limit < providedValue
            ) {
              if (field.errors === undefined) field.errors = [];
              const err = `Property ${field.property} has value above the set limit of "${field.limit}".`;
              field.errors.push({ message: err });
              // @ts-expect-error TS2345
              fieldsValidationErrors.push(err);
            }
            break;
          }
        }
      }
    }

    return fieldsValidationErrors;
  }
}

export type IExpenseForm = {
  ID: string;
  fields: IFormField[];
  name: string;
  notReadyToSubmitReason: string;
  areSplitsReadyToSubmit?: IReadyToSubmit[];
  createdDateTime?: string;
};

export type IReadyToSubmit = {
  isExpenseReadyToSubmit: boolean;
  ID?: string;
  notReadyToSubmitReasons?: string[];
};

export type ICalculatedProperty = {
  property: string;
  value: any;
  rate?: number;
  rateCurrencyCode?: number;
};

export type IFormField = {
  ID: string;
  custom: boolean;
  description: string;
  property: string;
  required: boolean;
  type: string;
  calculatedProperties?: ICalculatedProperty[];
  defaultValue?: string;
  errors?: any[];
  hidden?: boolean;
  isFieldValueValid?: boolean;
  items?: {
    properties: object;
    type: string;
  };
  limit?: number;
  rate?: string;
  readOnly?: boolean;
  valueType?: string;
  values?: any[];
};
