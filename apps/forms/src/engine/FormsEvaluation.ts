import _ from "lodash";

import { extract } from "@core/cache-injector";
import { BookingType, Expenses, GeneralLedger, SUBMITTED_STATUSES } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { Conditions, PaymentType, type ICondition } from "@core/rule-builder";

import { CIDElasticClient } from "../Elastic";
import { Fields } from "../Fields";
import { Forms, type IEvaluatedForm, type IFormRecord, type IReadyToSubmit } from "../Forms";
import {
  CanBeUsedOnType,
  FormFieldItemType,
  Snapshots,
  type ISnapshotResponse,
} from "../Snapshots";
import { BASE_PREFIX as lodgingBasePrefix } from "../standard-items/sections/hotel.section";
import {
  FieldDynamicDefaultValue,
  FieldUIType,
  Service,
  type EvaluatedCondition,
  type ICalculatedAmountProperty,
  type IEvaluatedFormField,
  type IEvaluatedRuleListItem,
  type IExpense,
  type IFieldRecord,
  type IFormField,
  type IRuleListItem,
  type ISectionRecord,
} from "../Types";
import { FieldActions } from "./FieldActions";
import ReadyToSubmitHelper from "./ReadyToSubmitHelper";

const MAX_AMOUNT_VALUE = 1000000000;

class FieldsCalculate {
  static amount({
    expense,
    propertyToLookAt,
    propertyToCalculate,
    rate = 0,
    baseCurrencyCode,
    multiplier = 1,
  }: {
    baseCurrencyCode: string;
    expense: IExpense;
    propertyToCalculate: string;
    propertyToLookAt: string;
    rate: number;
    multiplier?: number;
  }): ICalculatedAmountProperty {
    let fieldValue = _.get(expense, propertyToLookAt);

    if (!fieldValue) fieldValue = 0;

    fieldValue = multiplier * fieldValue;
    return {
      property: propertyToCalculate,
      rateCurrencyCode: baseCurrencyCode,
      rate,
      value: Math.round(rate * fieldValue),
    };
  }
}

export class FormsEvaluation {
  static hasReceipt(expense: IExpense & { hasReceiptAffidavit?: any; receipt?: any }) {
    if (!_.isNil(expense.receipt)) {
      return expense.receipt;
    }

    let hasReceiptAffidavit = false;
    if (
      _.isNil(expense?.hasReceiptAffidavit) &&
      expense?.receiptAffidavit?.receiptAffidavitAvailable
    ) {
      hasReceiptAffidavit = true;
    }

    return _.isNil(expense.receipt) && (expense.hasReceipts || hasReceiptAffidavit);
  }

  static async findAndEvaluateUsing({
    ctx,
    expense,
    orgID,
    fieldItemsLimit = null,
    skipValues,
    prioritizeRole,
    supportSections = false,
    formsAndFields,
    includeFormRefreshFields = false,
  }: {
    ctx: IContext;
    expense: IExpense;
    fieldItemsLimit: number | null;
    includeFormRefreshFields: boolean;
    orgID: string;
    prioritizeRole: string;
    skipValues: boolean;
    formsAndFields?: ISnapshotResponse;
    supportSections?: boolean;
  }): Promise<IEvaluatedForm> {
    let inFormsAndFields = formsAndFields;
    const entity: any = _.cloneDeep(expense);
    const isParent = !_.isEmpty(expense.splits);
    const formRefreshFields = new Set<string>();
    let isExpenseReadyToSubmit, notReadyToSubmitReasons;
    const areSplitsReadyToSubmit: IReadyToSubmit[] = [];
    // Additional setup to prepare for policy checks
    if (_.isNil(expense.hasSplits)) {
      entity.hasSplits = isParent;
    }
    if (
      _.isNil(entity?.hasReceiptAffidavit) &&
      expense?.receiptAffidavit?.receiptAffidavitAvailable
    ) {
      entity.hasReceiptAffidavit = true;
    }
    if (_.isNil(entity.receipt) && (entity.hasReceipts || entity.hasReceiptAffidavit)) {
      entity.receipt = true;
    }
    if (_.isNil(entity.isMileage)) {
      entity.isMileage = false;
    }
    if (_.isNil(entity.isPersonal)) {
      entity.isPersonal = false;
    }
    if (_.isNil(entity.paymentType)) {
      if (entity.isPersonal) {
        entity.paymentType = PaymentType.Personal;
      } else if (entity.isMileage) {
        entity.paymentType = PaymentType.Mileage;
      } else if (entity.isOOP) {
        entity.paymentType = PaymentType.Reimbursable;
      } else {
        entity.paymentType = PaymentType.Card;
      }
    }
    if (!inFormsAndFields) {
      inFormsAndFields = await Snapshots.getAllBy({
        orgID,
        includeDeletedFields: false,
        includeCenterManagedFields: true,
        ctx,
      });
    }

    let fields = inFormsAndFields[FormFieldItemType.FIELD] as IFieldRecord[];
    let actions = inFormsAndFields[FormFieldItemType.ACTION] as IFieldRecord[];
    const messages = inFormsAndFields[FormFieldItemType.MESSAGE] as IFieldRecord[];
    let forms = inFormsAndFields[FormFieldItemType.FORM] as IFormRecord[];
    const sections = inFormsAndFields[FormFieldItemType.SECTION] as ISectionRecord[];
    /* We need this condition until mobile will support action type on their end */
    if (!ctx.user.hasToggle("forms.travel.bookingMatching")) {
      actions = [];
    }

    //Return Actions with fields
    fields = [...fields, ...actions, ...messages];

    forms = forms.filter((form) => _.includes(form.canBeUsedOn, CanBeUsedOnType.ExpenseDetails));

    // @ts-expect-error TS2322
    const formToUse: IFormRecord =
      forms.find((form) =>
        (form.formSelectionConditions || []).some((condition) =>
          Conditions.match(entity, condition),
        ),
      ) || forms.find((form) => _.isEmpty(form.formSelectionConditions));
    const formVersionMap = forms.reduce((a, form) => {
      a[form.ID] = form.createdDateTime;
      return a;
    }, {});

    const { fields: evaluatedFields } = await Forms.embedSectionsAndEvaluateFields({
      // @ts-expect-error TS2345
      formFields: formToUse.fields,
      sections,
      ctx,
      supportSections,
      handler: async (formFields) => {
        const embedFields = await Forms.embedFieldProperties({
          formFields,
          fieldsAndSections: fields,
          ctx,
          skipValues,
          prioritizeRole,
          includeDeletedFields: false,
          spenderID: entity.userID,
          returnLegacyMileageProperties: this.returnLegacyMileageProperties(ctx),
        });

        let inEvaluatedFields = await FormsEvaluation.getEvaluatedFieldsFor({
          formFields: embedFields,
          expense: entity,
          ctx,
          supportSections,
          includeFormRefreshFields,
          formRefreshFields,
        });

        if (entity.isOOP) {
          const forexAmountField = inEvaluatedFields?.find((field) =>
            _.isEqual(field.property, "fields.forex.originatingCurrency.amountRaw"),
          );
          if (forexAmountField) {
            const calculatedAmount = forexAmountField?.calculatedProperties?.find((item) =>
              _.isEqual(item.property, "amount"),
            );
            if (calculatedAmount) entity.amount = calculatedAmount.value;
          }
        }

        if (!skipValues) {
          ctx.logger.info("Inserting applied visibility rules", {
            expenseID: expense.ID,
            fieldsToEvaluateCount: inEvaluatedFields.length,
            fieldItemsLimit,
          });
          const inserAppliedRulesStartTime = performance.now();
          inEvaluatedFields = await FormsEvaluation.insertAppliedVisibilityRulesIDs(
            entity,
            inEvaluatedFields,
            ctx,
          );
          const inserAppliedRulesFinishTime = performance.now();
          ctx.logger.info(
            `Time taken to insert applied visibility rules: ${
              inserAppliedRulesFinishTime - inserAppliedRulesStartTime
            } ms`,
          );

          const insertListItemsStartTime = performance.now();
          await Fields.insertListItemsAfterEvaluatingVisibilityRulesUsing({
            expense: entity,
            formFields: inEvaluatedFields,
            fieldItemsLimit: fieldItemsLimit!,
            orgID,
            ctx,
            prioritizeRole,
          });
          const insertListItemsFinishTime = performance.now();
          ctx.logger.info(
            `Time taken to insert list items: ${
              insertListItemsFinishTime - insertListItemsStartTime
            } ms`,
          );
        }

        if (isParent) {
          const hasReceipt = FormsEvaluation.hasReceipt(expense);
          for (const splitExpense of expense?.splits ?? []) {
            splitExpense.merchant = expense.merchant;
            splitExpense.userID = expense.userID;
            // virtual property only used for evaluation
            (splitExpense as any).receipt = hasReceipt;
            splitExpense.isASplit = true;
            // Adding a parent substitute to indicate that this expense is a split and removing it after getting policy
            splitExpense.parent = expense;

            const splitsResponse: IReadyToSubmit = {
              ID: splitExpense.ID,
              isExpenseReadyToSubmit: !splitExpense?.notReadyToSubmitReason,
              notReadyToSubmitReasons: splitExpense?.notReadyToSubmitReason?.split(",") ?? [],
            };

            if (
              // null or empty string mean that split is ready to be submitted
              // It is very important to skip form reevaluation for a split that is ready to submit
              // if neither form nor split changed since last evaluation
              // Otherwise most of the splits on the expense will be reevaluated every time
              // causing timeout errors for expenses with large amount of splits
              // In real life most of the time all splits but last one are fully filled out and ready
              // because users tend to fill in expense information top down
              // See e.g.: https://centerid.atlassian.net/browse/CV3-19451
              splitExpense?.notReadyToSubmitReason === undefined ||
              !splitExpense?.formVersion ||
              // @ts-expect-error TS2538
              !_.isEqual(splitExpense?.formVersion, formVersionMap[splitExpense?.policyID])
            ) {
              if (splitExpense?.notReadyToSubmitReason === undefined) {
                ctx.logger.verbose(
                  `Not ready to submit reason is not found on split ${splitExpense.ID}`,
                );
              } else {
                ctx.logger.verbose(
                  `Form ${splitExpense?.policyID} version ${splitExpense?.formVersion} changed to ${
                    // @ts-expect-error TS2538
                    formVersionMap[splitExpense?.policyID]
                  } since last evaluation`,
                  { formVersionMap },
                );
              }
              ctx.logger.verbose(
                `Checking if split ${splitExpense.ID} is ready to be submitted...`,
              );
              const evaluation = await FormsEvaluation.findAndEvaluateUsing({
                ctx,
                expense: splitExpense,
                orgID,
                fieldItemsLimit,
                skipValues: true,
                prioritizeRole,
                supportSections: true,
                formsAndFields: inFormsAndFields,
                includeFormRefreshFields,
              });
              splitsResponse.isExpenseReadyToSubmit = evaluation?.isExpenseReadyToSubmit;
              splitsResponse.notReadyToSubmitReasons = evaluation?.notReadyToSubmitReasons;
            }

            areSplitsReadyToSubmit.push(splitsResponse);
          }

          // Dedicated loop to remove parent from splits. DO NOT INSERT BREAKS! This loop must go through all the splits
          for (const splitExpense of expense.splits) {
            delete splitExpense.parent;
          }
        }

        if (
          // null or empty string mean that expense is ready to be submitted
          entity?.notReadyToSubmitReason !== undefined &&
          entity?.formVersion &&
          _.isEqual(entity?.formVersion, formVersionMap[entity?.policyID])
        ) {
          isExpenseReadyToSubmit = !entity?.notReadyToSubmitReason;
          notReadyToSubmitReasons = entity?.notReadyToSubmitReason?.split(",") ?? [];
        } else {
          const evaluation = ReadyToSubmitHelper.isExpenseReadyToSubmit(
            ctx,
            entity,
            inEvaluatedFields,
          );
          const {
            isExpenseReadyToSubmit: mapIsExpenseReadyToSubmit,
            notReadyToSubmitReasons: mapNotReadyToSubmitReasons,
          } = evaluation;
          isExpenseReadyToSubmit = mapIsExpenseReadyToSubmit;
          notReadyToSubmitReasons = mapNotReadyToSubmitReasons;
        }

        return inEvaluatedFields;
      },
      deleteValuesIfHidden: true,
      entity,
      fieldsAll: fields,
    });

    if (_.isEqual(expense?.status, "submitted")) {
      ctx.logger.verbose("clear notReadyToSubmitReasons...");

      notReadyToSubmitReasons = notReadyToSubmitReasons?.filter((reason) => {
        const inSections = [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel];
        let contain = false;
        for (const section of inSections) {
          if (reason.includes(section)) contain = true;
        }
        return !contain;
      });

      if (_.isEmpty(notReadyToSubmitReasons)) {
        isExpenseReadyToSubmit = true;
      }
    }

    const evaluatedForm: IEvaluatedForm = {
      ID: formToUse.ID,
      name: formToUse.name,
      fields: evaluatedFields as IEvaluatedFormField[],
      isExpenseReadyToSubmit,
      areSplitsReadyToSubmit,
      createdDateTime: formToUse.createdDateTime,
    };

    if (includeFormRefreshFields) {
      // Changing distance mode always changes form
      // Previously mobile clients had to rely on amount change
      // when distance mode changed to trigger form refresh
      if (entity.isMileage) {
        formRefreshFields.add("fields.mileage.distanceMode");
      }
      evaluatedForm.formRefreshFields = [...formRefreshFields];
    }

    if (isExpenseReadyToSubmit) {
      ctx.logger.verbose(`The expense ${entity.ID} is ready to be submitted.`);
    } else {
      ctx.logger.verbose(`The expense ${entity.ID} is not ready to be submitted.`, {
        notReadyToSubmitReasons,
      });

      evaluatedForm.notReadyToSubmitReasons = notReadyToSubmitReasons;
    }

    return evaluatedForm;
  }

  static async calculateFieldsFor({
    expense,
    fields,
    orgCurrencyCode,
    ctx,
    supportSections = false,
  }: {
    ctx: IContext;
    expense: IExpense;
    fields: IEvaluatedFormField[];
    orgCurrencyCode: string;
    supportSections?: boolean;
  }) {
    let innerFields = fields;
    const reimbursableRateFieldIndex = innerFields.findIndex((field) =>
      field.property?.includes("reimbursementRate"),
    );
    const reimbursableRateField =
      reimbursableRateFieldIndex > -1 ? innerFields[reimbursableRateFieldIndex] : null;
    const distanceField = innerFields.find((field) => /.distance$/.test(field.property));

    if (distanceField && reimbursableRateField) {
      const property = FieldsCalculate.amount({
        expense,
        propertyToLookAt: distanceField.property,
        propertyToCalculate: "amount",
        rate: Number(reimbursableRateField.defaultValue) || 0,
        baseCurrencyCode: orgCurrencyCode,
        multiplier: 0.01,
      }); // Think about making this more form controllable

      distanceField.calculatedProperties = [property];
      innerFields = [
        ...innerFields.slice(0, reimbursableRateFieldIndex),
        ...innerFields.slice(reimbursableRateFieldIndex + 1),
      ];
    }
    const fieldsMap = _.keyBy(innerFields, "property");

    const currencyCodeFieldName = "fields.forex.originatingCurrency.name";
    let currencyCodeValue = _.get(expense, currencyCodeFieldName) as unknown as string;

    if (!currencyCodeValue && !expense.isASplit) {
      currencyCodeValue = orgCurrencyCode;
    }

    const currencyFields = innerFields.filter(
      (field) => field.property === "fields.forex.originatingCurrency.amountRaw",
    );

    if (currencyCodeValue) {
      let currency;
      if (currencyCodeValue === orgCurrencyCode) {
        currency = {
          exchangeRate: 1,
        };
      } else if (expense.parentID || expense.parent) {
        currency = {
          exchangeRate: _.get(expense, "fields.forex.exchangeRate", 1),
        };
      } else if (expense.isOOP) {
        try {
          currency = await ctx?.params?.ForeignCurrencyClient.getCurrencyBy(
            ctx,
            currencyCodeValue,
            orgCurrencyCode,
            expense.dateTime,
          );
        } catch (err) {
          const errMsg = `Error in getting the currency ${currencyCodeValue} on ${expense.dateTime}. Org currency code is ${orgCurrencyCode}`;
          ctx.logger.error(errMsg, { error: err });

          // @ts-expect-error TS18046
          if (err.status === 400) {
            throw err;
          }
          throw new Error(errMsg);
        }
      }

      if (currency) {
        let property;
        const isValidExchangeRate =
          typeof expense.fields?.forex?.exchangeRate === "number" &&
          !Number.isNaN(expense.fields?.forex?.exchangeRate);
        const isValidBillingCcyAmount =
          typeof expense.fields?.forex?.billingCurrency?.amountRaw === "number" &&
          !Number.isNaN(expense.fields?.forex?.billingCurrency?.amountRaw);
        if (
          isValidExchangeRate &&
          isValidBillingCcyAmount &&
          expense.status &&
          SUBMITTED_STATUSES.includes(expense.status)
        ) {
          property = {
            property: "fields.forex.originatingCurrency.amountRaw",
            rateCurrencyCode: expense.fields?.forex?.billingCurrency?.name,
            rate: expense?.fields?.forex?.exchangeRate,
            value: expense.fields?.forex?.billingCurrency?.amountRaw,
          };
        } else {
          property = FieldsCalculate.amount({
            expense,
            propertyToLookAt: "fields.forex.originatingCurrency.amountRaw",
            propertyToCalculate: "amount",
            rate: currency.exchangeRate || 0,
            baseCurrencyCode: orgCurrencyCode,
          });

          if (property.value > MAX_AMOUNT_VALUE) {
            const errMsg = "The amount of the expense must not exceed $10 million.";
            ctx.logger.error(errMsg);
            throw {
              status: 400,
              message: errMsg,
            };
          }
        }

        for (const currencyField of currencyFields) {
          _.set(currencyField, "calculatedProperties", [property]);
        }
      }
    }

    const receiptField = fieldsMap["receipt"];
    const { hasSplits } = expense;
    const { isASplit } = expense;

    if (hasSplits) {
      return this.getParentFieldsOfExpense({
        expense,
        fields: innerFields,
        supportSections,
        fieldsMap,
      });
    }

    if (isASplit) {
      // Splits don't have receipt field
      return innerFields.filter((field) => !["receipt", "splits"].includes(field.property));
    }

    // If there is a receipt field, replace it with 2 fields
    const hasReceipts = _.get(expense, "hasReceipts");
    const hasReceiptAffidavit = _.get(expense, "receiptAffidavit.receiptAffidavitAvailable");

    if (receiptField && !supportSections) {
      innerFields = [
        ...innerFields.filter((field) => field !== receiptField),
        {
          ...receiptField,
          property: "receipt",
          isRequired: receiptField.isRequired && !hasReceiptAffidavit,
        },
        {
          ...receiptField,
          property: "hasReceiptAffidavit",
          name: "Receipt Affidavit",
          isRequired: receiptField.isRequired && !hasReceipts,
        },
      ];
    }
    return innerFields;
  }

  static sortFields(fields: { name: string }[]): { name: string }[] {
    return fields.sort((a, b) => {
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      if (nameA < nameB) {
        return -1;
      }
      if (nameA > nameB) {
        return 1;
      }
      return 0;
    });
  }

  static async getEvaluatedFieldsFor({
    formFields,
    expense,
    ctx,
    supportSections = false,
    includeFormRefreshFields = false,
    formRefreshFields,
  }: {
    ctx: IContext;
    expense: IExpense;
    formFields: IFormField[];
    formRefreshFields: Set<string>;
    includeFormRefreshFields?: boolean;
    supportSections?: boolean;
  }): Promise<IEvaluatedFormField[]> {
    let parentExpense = null;
    // if parent expense is passed with the API request, use it - don't make spare calls to expense service for every split
    if (expense.isASplit && expense.parent) {
      // In this case parentExpense might have a limited amount of properties, check before use

      // @ts-expect-error TS2322
      parentExpense = expense.parent;
    } else if (expense.isASplit && expense.parentID) {
      // This only happens if API call was made for specific split (parent expense was not provided)

      // @ts-expect-error TS2322
      parentExpense = await Expenses.getByID(ctx, {
        expenseID: expense.parentID,
      }).catch(() => null);
    }

    // @ts-expect-error TS18048
    const { currencyCode } = ctx.params.organization;
    // an undefined billingCurrencyAmountRaw indicates no level2data, so there should be no originatingCurrency
    const billingCurrencyAmountRaw = _.get(expense, "fields.forex.billingCurrency.amountRaw");

    const shouldRequireTraveler = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.loginID },
      },
      "release-require-traveler-on-expense",
    );

    const evaluatedFields = formFields.flatMap((field) => {
      if (!field.property) return [];
      const evaluatedField: IEvaluatedFormField = {
        // @ts-expect-error TS2322
        isEnabled: field.isEnabled,
        isRequired: field.isRequired,
        isVisible: field.isVisible,
        property: field.property,

        // @ts-expect-error TS2322
        name: field.name,
        description: field.description,

        // @ts-expect-error TS2322
        type: field.type,

        // @ts-expect-error TS2322
        uiType: field.uiType,
        defaultValue: field.defaultValue,
        values: field.values?.length
          ? this.sortFields(field.values.filter((item) => item.name))
          : field.values,
        valueType: field.valueType,

        // @ts-expect-error TS2322
        isUserDefined: field.isUserDefined,
        visibilityRules: field.visibilityRules,
        ID: field.ID,
        referenceID: field.referenceID,
        definitionParams: field?.definitionParams,
        isInteractive: field.isInteractive,
        data: field.data,
        visibilityRuleFields: field.visibilityRuleFields,
      };

      if (field.property === "fields.travel.travelerID") {
        evaluatedField.totalValuesSize = field.totalValuesSize;
        evaluatedField.offset = field.offset;
        evaluatedField.values = evaluatedField.values?.map(({ ID, name }) => ({ ID, name }));
      }

      if (field.valuesDataSource) {
        evaluatedField.valuesDataSource = field.valuesDataSource;
      }

      // insert field in the entity for evaluation using field-specific state rules for travel
      if (!expense.isASplit && evaluatedField.property.includes("travel"))
        FormsEvaluation.injectFieldsIntoEntity(expense, evaluatedField);
      const rules = (field.rules || []).filter((rule) => Conditions.match(expense, rule)).reverse();
      ctx.logger.verbose(`---All the rules for ${field.property}`, {
        rules: JSON.stringify(field.rules),
      });
      ctx.logger.verbose(`Applied rules for ${field.property}`, { rules: JSON.stringify(rules) });

      if (evaluatedField.defaultValue) {
        this.applyDynamicDefaultValue(evaluatedField, currencyCode, expense);
      }

      if (includeFormRefreshFields) {
        if (field.property === "receipt" && field.isRequired) {
          formRefreshFields.add("receiptAffidavit.receiptAffidavitAvailable");
        }
        field.rules?.forEach((rule) => {
          rule.conditions.forEach((condition: ICondition) => {
            if (!condition.property.startsWith("fieldsSection")) {
              formRefreshFields.add(condition.property);
            }
          });
        });
        field.visibilityRuleFields?.forEach((fld) => formRefreshFields.add(fld));
      }

      if (rules.length) {
        rules.forEach((rule) => {
          if (!_.isEmpty(rule.actions)) {
            FieldActions.execute({
              entity: evaluatedField,
              actions: rule.actions!,
              ctx,
              expense,
            });
          }
        });

        // TODO: https://centerid.atlassian.net/browse/CV3-23220
        // temporary behavior; remove on CV3-23220
        const readOnlyAirfareFields = ["issueDate", "issuingCarrier"];
        let shouldBeReadOnly = false;
        readOnlyAirfareFields.forEach((f) => {
          if (evaluatedField.property.includes(f)) shouldBeReadOnly = true;
        });

        // remove after TODO: https://centerid.atlassian.net/browse/CV3-23328
        if (
          !shouldBeReadOnly &&
          (evaluatedField.property.includes(BookingType.airfare) ||
            evaluatedField.property.includes(BookingType.vehicleRental)) &&
          !ctx.user.hasToggle("forms.travel.bookingMatching") &&
          !expense?.fields?.travel?.booking?.transaction?.hasLevel2
        ) {
          evaluatedField.isEnabled = false;
          evaluatedField.isRequired = false;
          evaluatedField.isVisible = false;
        }

        if (!supportSections) {
          if (
            expense.isOOP ||
            (!expense.isOOP &&
              ctx.user.hasToggle("forms.splits.forex") &&
              expense.isASplit &&
              expense.isPersonal)
          ) {
            if (
              evaluatedField.property === "fields.forex.originatingCurrency.name" ||
              evaluatedField.property === "fields.forex.originatingCurrency.amountRaw"
            ) {
              evaluatedField.isEnabled = true;
              evaluatedField.isRequired = true;
              evaluatedField.isVisible = true;
            }

            if (evaluatedField.property === "amount") {
              evaluatedField.isEnabled = false;
              evaluatedField.isRequired = false;
              evaluatedField.isVisible = false;
            }
          } else {
            if (
              evaluatedField.property === "fields.forex.originatingCurrency.name" ||
              evaluatedField.property === "fields.forex.originatingCurrency.amountRaw"
            ) {
              evaluatedField.isEnabled = false;
              evaluatedField.isRequired = false;
              evaluatedField.isVisible = false;
            }
          }
        }
      }

      if (!supportSections) {
        if (ctx.user.hasToggle("forms.splits.forex") && parentExpense) {
          if (evaluatedField.property === "fields.forex.originatingCurrency.amountRaw") {
            const currencyCodeFieldName = "fields.forex.originatingCurrency.name";
            const exchangeRateFieldName = "fields.forex.exchangeRate";

            // Copying currency code and exchange rate into a split
            _.set(expense, currencyCodeFieldName, _.get(parentExpense, currencyCodeFieldName));
            _.set(expense, exchangeRateFieldName, _.get(parentExpense, exchangeRateFieldName));
            evaluatedField.isEnabled = true;
            evaluatedField.isRequired = true;
            evaluatedField.isVisible = true;
            if (typeof billingCurrencyAmountRaw !== "number") delete evaluatedField.defaultValue;
          }

          if (evaluatedField.property === "amount") {
            evaluatedField.isEnabled = false;
            evaluatedField.isRequired = false;
          }
        }

        if (
          !expense.isOOP &&
          typeof billingCurrencyAmountRaw !== "number" &&
          (evaluatedField.property === "fields.forex.originatingCurrency.amountRaw" ||
            evaluatedField.property === "fields.forex.originatingCurrency.name")
        ) {
          evaluatedField.isEnabled = false;
          evaluatedField.isRequired = false;
          delete evaluatedField.defaultValue;
        }

        //TODO CV3-23922 (Disabled Booking Details Fields if toggle "forms.travel.tripContext" disabled)
        // if (isBookingDetailsField(evaluatedField) && !ctx.user.hasToggle('forms.travel.tripContext')) {
        // 	evaluatedField.isEnabled = false;
        // 	evaluatedField.isRequired = false;
        // 	evaluatedField.isVisible = false;
        // }
      }

      if (evaluatedField.type === FormFieldItemType.MESSAGE && !evaluatedField.isVisible) return [];

      // // TODO: remove when lodging is fully implemented
      if (
        field.property.includes(lodgingBasePrefix) &&
        !ctx.user.hasToggle("forms.travel.lodging")
      ) {
        evaluatedField.isEnabled = false;
        evaluatedField.isRequired = false;
        evaluatedField.isVisible = false;
      }

      if (
        shouldRequireTraveler &&
        evaluatedField.isVisible &&
        field.property === "fields.travel.travelerID"
      ) {
        evaluatedField.isRequired = true;
        evaluatedField.values = [
          {
            name: "Unspecified Traveler",
            ID: "Unspecified Traveler",
            firstName: "Unspecified",
            lastName: "Traveler",
          },
          ...(evaluatedField.values ?? []),
        ];
      }
      return evaluatedField;
    });

    return await this.calculateFieldsFor({
      expense,
      fields: evaluatedFields,
      orgCurrencyCode: currencyCode,
      ctx,
      supportSections,
    });
  }

  static applyDynamicDefaultValue(
    field: IEvaluatedFormField,
    orgCurrencyCode: string,
    expense: IExpense,
  ) {
    switch (field.defaultValue) {
      case FieldDynamicDefaultValue.orgCurrencyCode: {
        if (expense.isOOP) {
          field.defaultValue = orgCurrencyCode;
        } else {
          delete field.defaultValue;
        }
        break;
      }
    }
  }

  static async insertAppliedVisibilityRulesIDs(
    expense: IExpense,
    formFields: IEvaluatedFormField[],
    ctx: IContext,
  ) {
    const fieldsWithVisibilityRules = formFields.filter((formField) =>
      [FieldUIType.listSearch, FieldUIType.list].includes(formField.uiType),
    );
    if (!fieldsWithVisibilityRules?.length) {
      return formFields;
    }
    ctx.logger.info("Fields with visibility rules", {
      fieldsWithRulesCount: fieldsWithVisibilityRules.length,
    });
    const orgFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: false,
      insertVisibilityRules: false,
    });
    const filteredOrgFields = orgFields.filter(
      (item) =>
        !item.isDeleted &&
        item.canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule) &&
        [FieldUIType.listSearch, FieldUIType.list].includes(item.uiType),
    );
    const visibilityRulesFromElastic = await CIDElasticClient.getInstance(
      ctx,
    ).QueryVisibilityRulesForExpenseForm({
      fieldIDs: fieldsWithVisibilityRules.map((item) => item.referenceID || item.ID),
      orgID: ctx.user.orgID,
      filteredOrgFields,
      expense,
      limit: 10000,
    });
    return formFields.map((formField) => {
      if (![FieldUIType.listSearch, FieldUIType.list].includes(formField.uiType)) {
        return formField;
      }
      const visibilityRulesForField =
        visibilityRulesFromElastic[formField.referenceID || formField.ID] || [];
      const filteredVisibilityRules = visibilityRulesForField.filter((rule) =>
        Conditions.match(expense, rule),
      );

      const notMatchedCount = visibilityRulesForField.length - filteredVisibilityRules.length;
      if (notMatchedCount !== 0) {
        ctx.logger.warn(
          `Potential error in rule matching logic: ${notMatchedCount} visibility rules that matched elastic search query did not pass validation by rule-builder`,
        );
      }
      return {
        ...formField,
        visibilityRuleIDs: filteredVisibilityRules.map((item) => item.ID),
      };
    });
  }

  static async evaluateRuleItems(ctx: IContext, ruleItems: IRuleListItem[], showDeleted: boolean) {
    const requestsChecker = new Set<string>();
    const requests = new Set<Promise<any>>();
    const customFieldIDs = new Set<string>();

    const mapFieldToServicesConfig = {
      costCenterID: {
        service: Service.CostCenters,
        properties: ["ID", "name", "archived", "spenders"],
      },
      userID: {
        service: Service.Users,
        properties: ["ID", "firstName", "lastName"],
      },
    };

    // Create an array of promises to execute parallel queries
    for (const ruleItem of ruleItems) {
      for (const key in ruleItem.conditions) {
        switch (key) {
          case "costCenterID":
          case "userID":
          case "glCode":
            requestsChecker.add(key);
            break;
          default:
            _.isArray(ruleItem.conditions[key]) &&
              // @ts-expect-error TS2533
              ruleItem.conditions[key].forEach((customFieldID) =>
                customFieldIDs.add(customFieldID),
              );
            break;
        }
      }
      for (const key in ruleItem.set) {
        if (!_.isNil(ruleItem.set[key])) {
          customFieldIDs.add(ruleItem.set[key]);
        }
      }
    }

    // Checking and adding requests to an array
    if (requestsChecker.size) {
      if (requestsChecker.has("costCenterID")) {
        ctx.logger.verbose("Add cost centers request to requests array");
        requests.add(
          extract(
            mapFieldToServicesConfig.costCenterID.service,
            mapFieldToServicesConfig.costCenterID.properties,
            ctx.user.orgID,
            null,
            ctx,
          ),
        );
      }
      if (requestsChecker.has("userID")) {
        ctx.logger.verbose("Add users request to requests array");
        requests.add(
          extract(
            mapFieldToServicesConfig.userID.service,
            mapFieldToServicesConfig.userID.properties,
            ctx.user.orgID,
            null,
            ctx,
            // eslint-disable-next-line promise/prefer-await-to-then
          ).then((result) =>
            result.map((item) => ({ ID: item.ID, name: `${item.firstName} ${item.lastName}` })),
          ),
        );
      }
      if (requestsChecker.has("glCode")) {
        ctx.logger.verbose("Add general ledger accounts request to requests array");
        requests.add(
          // eslint-disable-next-line promise/prefer-await-to-then
          GeneralLedger.get(ctx).then(({ items }) =>
            _.isArray(items) ? items.map(({ ID, name }) => ({ ID, name })) : [],
          ),
        );
      }
    }
    if (customFieldIDs.size) {
      ctx.logger.verbose("Add custom fields request to requests array");
      requests.add(
        Fields.getListItemsByIDs({
          orgID: ctx.user.orgID,
          IDs: [...customFieldIDs],
          showDeleted,
          ctx,
          formatResult: true,
        }),
      );
    }

    // Executing requests
    let results;
    try {
      results = await Promise.all([...requests]);
    } catch (err) {
      ctx.logger.error("Error while getting lists:", { error: err });
      throw err;
    }

    // Combining arrays into one object
    const resultObject = _.keyBy<EvaluatedCondition>(results.flat(), "ID");

    // Evaluating Rules
    const evaluatedRuleItems: IEvaluatedRuleListItem[] = ruleItems.map((ruleItem) => {
      const evaluatedConditions = {};
      for (const key in ruleItem.conditions) {
        const condition = ruleItem.conditions[key];
        evaluatedConditions[key] = _.isArray(condition)
          ? condition.map((item) => resultObject[item])
          : condition;
      }
      const evaluatedSet = {};
      for (const key in ruleItem.set) {
        customFieldIDs.add(ruleItem.set[key]);
        evaluatedSet[key] = resultObject[ruleItem.set[key]] || ruleItem.set[key];
      }
      return { ...ruleItem, conditions: evaluatedConditions, set: evaluatedSet };
    });

    return evaluatedRuleItems;
  }

  static returnLegacyMileageProperties(ctx: IContext): boolean {
    const agentName = ctx.client?.userAgent?.os?.name?.toLowerCase();
    switch (agentName) {
      case "ios": {
        return !ctx.user.hasToggle("ios.mileage.gmaps");
      }
      case "android": {
        return !ctx.user.hasToggle("android.mileage.gmaps");
      }
      default: {
        return false;
      }
    }
  }

  // Taken from this.calculateFieldsFor function. We're hardcoding fields that are used for parent of hasSplits expenses
  // TODO: move this to be configurable
  static getParentFieldsOfExpense({
    expense,
    fields,
    supportSections,
    fieldsMap,
  }: {
    expense: IExpense;
    fields: IEvaluatedFormField[];
    fieldsMap: any;
    supportSections: boolean;
  }): IEvaluatedFormField[] {
    // Parent only has receipt and splits fields
    const splitsField = supportSections && fields.find((field) => field.property === "splits");
    const travelFields = supportSections
      ? fields.filter((field) => field.property.includes("fields.travel"))
      : [];
    const merchantField = fieldsMap["merchant.name"];
    const transactionDateField = fieldsMap["dateTime"];
    const amountField = fieldsMap["amount"];
    const forexCurrencyField = fieldsMap["fields.forex.originatingCurrency.name"];
    const receiptField = fieldsMap["receipt"];
    const currencyField = fieldsMap["fields.forex.originatingCurrency.amountRaw"];
    const actions = fields.filter((field) => _.isEqual(field.type, FormFieldItemType.ACTION));
    const messages = fields.filter((field) => _.isEqual(field.type, FormFieldItemType.MESSAGE));
    if (expense.isOOP) {
      // return all available fields, other settings will be provided by form rules
      const parentFields = [
        merchantField,
        transactionDateField,
        amountField,
        forexCurrencyField,
        currencyField,
        splitsField,
        receiptField,
        ...travelFields,
        ...actions,
        ...messages,
      ];
      // For OOP - parent of splits
      return parentFields.filter(Boolean);
    }

    // For card - parent of splits
    return [splitsField, receiptField, ...travelFields, ...actions, ...messages].filter(Boolean);
  }

  /**
   * Adds fieldsSection.<field property> to the expense entity for fields-related rules
   * @param entity
   * @param travelField
   */
  static injectFieldsIntoEntity(entity: IExpense, travelField: IEvaluatedFormField) {
    const bookingTypeSectionName = travelField?.property?.split(".")[3];
    // specifically inject travel-related fields

    // @ts-expect-error TS2345
    if (travelField?.property?.includes(bookingTypeSectionName)) {
      const pt = `fieldsSection.${travelField?.property}`;
      _.set(entity, pt, travelField);
    }
  }
}
