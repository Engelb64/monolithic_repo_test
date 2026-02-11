import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";
import _ from "lodash";
import moment from "moment";
import type { Db } from "mongodb";
import { afterAll, beforeAll, expect, vi } from "vitest";

import { clearCache } from "@core/cache-injector";
import { type ICard } from "@core/cards-sdk";
import {
  APPROVED_STATUSES,
  DistanceModeType,
  parseMerchantNameAndLocation,
  SUBMITTED_STATUSES,
  type ExpenseStatusType,
  type ICostCenter,
  type IExpense,
  type IExpenseSummary,
} from "@core/center-sdk";
import type { ICardTransactionElement, ICardTransactionEventEnvelope } from "@core/comdata";
import {
  ApiResponse,
  FeatureTogglesV2,
  RoleCode,
  Time,
  UserBase,
  Utils,
  type IContext,
  type IUser,
} from "@core/common";
import { getDBClient, type IDBEventItem } from "@core/dynamodb";
import { fake } from "@core/fake-data";
import type {
  FeatureFlag,
  FeatureFlagContext,
  LaunchDarklyClient,
} from "@core/feature-flags/src/server";
import { MongoInstance, transformToMongoID, type IDatabaseCreate } from "@core/mongo";
import { i2cMsg } from "@core/processor-client";
import type { LambdaApi } from "@core/service";
import { QueueType } from "@core/sqs";
import { Expect, LocalDynamoDBHelper, Mocks, MockSQSClient } from "@core/test-utils";
import {
  EventStoreDDL,
  ExpensePoliciesDDL,
  ExpensePolicyMapsDDL,
  ExpenseTypesDDL,
  FeatureTogglesDDL,
} from "@core/test-utils/src/DynamoSchemas";

import { API } from "../api";
import { EventStore } from "../EventStore";
import allExpenseTypes from "../expense-types.json";
import type { IExpenseType } from "../ExpenseTypes";
import allMerchantCategories from "../merchant-categories.json";
//Load the sample policies...
import defaultPolicy from "../policies/default.json";
import flagPolicy from "../policies/flag-expense.json";
import hotelPolicy from "../policies/hotel.json";
import mealsPolicy from "../policies/meals.json";
import personalPolicy from "../policies/personal.json";
import { RepositoryProvider } from "../repository/RepositoryProvider";
import { expensesSchema } from "../schema";
import OpenAPI from "../swagger.json";
import type { NextExpenseIDsRequestParams, ViewName } from "../Types";
import event0 from "./event0-create.json";
import event1 from "./event1-update.json";
import event2 from "./event2-update.json";
import event3 from "./event3-settle.json";
import event4 from "./event4-settle.json";
import flags from "./flags.json";
// reimbursement aggregation test
import { dwollaTransferSchemaMock } from "./mongo-mocks/DwollaTransferSchemaMock";
import {
  getDwollaTransfersMock,
  getDwollaTransfersWithStatusFromExpenseID as getDwollaTransfersWithStatusFromExpenses,
} from "./mongo-mocks/DwollaTransfersMock";

allExpenseTypes.forEach((x) => {
  // @ts-expect-error TS2339
  x.mccs = allMerchantCategories
    .filter(({ expenseType: et }) => et.ID === x.ID)
    .map(({ merchantCategory }) => merchantCategory.code);
});

export const TEST_ORG_ID = "00000000-0000-0000-0000-000000000000";

export const GLOBAL_FEATURE_TOGGLES = [
  "expense.types.useRecommendationService",
  "expenses.reimbursement.direct",
];

export class Cards {
  static allCards = [
    {
      ID: "370cbcbc-7ff2-46ee-a317-3afc60d717ca",
      cardReferenceID: "216000055584",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bb25ee8e5f26f2707800f19",
      last4: "4592",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "Open",
      limit: 100000,
    },
    {
      ID: "id-closed-card",
      cardReferenceID: "216000077096",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bad65826f63f333d3ca66dd",
      last4: "6654",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "Closed",
      limit: 500000,
      replacementFor: "cbc33f98-18ad-4835-adb6-a60042e99b37",
      reissued: {
        reasonCode: "lost",
      },
    },
    {
      ID: "id-spender-card",
      cardReferenceID: "216000055585",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bb25ee8e5f26f2707800f19",
      last4: "4592",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "Open",
      limit: 100000,
    },
    {
      ID: "id-spender2-card",
      cardReferenceID: "216000055586",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bb25ee8e5f26f2707800f19",
      last4: "4592",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "Open",
      limit: 100000,
    },
    {
      ID: "id-financeManager-card",
      cardReferenceID: "216000055588",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bb25ee8e5f26f2707800f19",
      last4: "4592",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "Open",
      limit: 100000,
    },
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
      cardReferenceID: "216000083027",
      orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
      cardholderID: "5bd20e8ebab6306950eadf86",
      last4: "7231",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "debit",
      statusCode: "IssuedInactive",
      limit: 500,
    },
  ];

  /**
   * Remove an element from allCards
   */
  static removeByID(id: string) {
    let idx: number | undefined = undefined;
    while (idx !== -1) {
      idx = Cards.allCards.findIndex((c) => c.ID == id);
      if (idx >= 0) {
        Cards.allCards.splice(idx, 1);
      }
    }
  }

  static getAll() {
    return Cards.allCards;
  }

  static getByID(cardID: string) {
    return _.find(Cards.allCards, (card) => {
      return card.ID === cardID;
    });
  }

  static getByIDs(cardIDs: string[]) {
    return _.filter(Cards.allCards, (card) => {
      return !!_.some(cardIDs, (id) => {
        return id == card.ID;
      });
    });
  }

  static getCardByCardReferenceID(refID: string) {
    return _.find(Cards.allCards, (card) => {
      return card.cardReferenceID === refID;
    });
  }
}

export class CostCenters {
  static allCostCenters: ICostCenter[] = [];

  static assignApprover(costCenter: ICostCenter, approver: { ID: string }) {
    if (!costCenter.approvers) costCenter.approvers = [];
    costCenter.approvers.push(approver.ID);
  }

  static create(name: string, parentID?: string) {
    const costCenter: ICostCenter = {
      ID: Utils.newID(),
      name,
      parentID,
      approvers: [],
      spenders: ["*"],
      archived: false,
    };

    CostCenters.allCostCenters.push(costCenter);

    return costCenter.ID;
  }

  static find(name: string) {
    const costCenter = _.find(CostCenters.allCostCenters, (c) => {
      return c.name === name;
    });
    if (!costCenter) {
      throw new Error(`Failed to find cost center in test data: ${name}`);
    }
    return costCenter;
  }

  static getAll() {
    return CostCenters.allCostCenters;
  }

  static getByID(costCenterID: string) {
    const costCenter = _.find(CostCenters.allCostCenters, (c) => {
      return c.ID === costCenterID;
    });
    if (!costCenter) {
      throw new Error(`Failed to find cost center in test data: ${costCenterID}`);
    }
    return costCenter;
  }
}

export class Flags {
  static allFlags = flags;

  static getAll() {
    return Flags.allFlags;
  }
}

export class Organizations {
  private static org = {
    ID: Utils.newID(),
    createdOn: new Date().toISOString(),
    name: "Bubbles Test",
    cardPrograms: [],
    currencyCode: "USD",
    timeZone: "America/Chicago",
    fiscalYearStartDate: "2022-01-01",
    kycAMLComplete: true,
    shippingAddress: {
      address1: "123 Any St",
      city: "Seattle",
      state: "WA",
      postalCode: "98021",
      country: "US",
    },
    partnerFields: {
      dwolla: {
        name: "name",
        label: "label",
        customerID: Utils.newID(),
        isDirectReimbursable: true,
        fundingSources: [{ id: Utils.newID() }],
      },
    },
  };

  static getOrg(orgID?: string) {
    const org = structuredClone(Organizations.org);
    if (orgID) {
      org.ID = orgID;
    }
    return org;
  }

  static updateOrg(isDirectReimbursableEnabled: boolean) {
    Organizations.org.partnerFields.dwolla.isDirectReimbursable = isDirectReimbursableEnabled;
  }
}

export class Merchants {
  static getByName() {
    return {
      items: [
        {
          ID: "26bbeeb5-db47-4b91-888d-e93523fa3307",
          friendlyName: "Mileage",
          orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
          name: "Mileage",
        },
        {
          ID: "38fa957f-b3c5-4682-8537-c0a8dcc90e4f",
          friendlyName: "Mileage",
          orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
          name: "Mileage",
        },
      ],
      pagination: {
        first: "https://dev2-api.centercard.com/merchants/v3.0/?prefix=Mileage",
        next: null,
        offset: null,
        pages: 1,
        previous: null,
        previousOffset: null,
        last: null,
        limit: 25,
        totalItems: 2,
      },
    };
  }
}

export class Forms {
  static generalID = Utils.newID();
  static mileageID = Utils.newID();
  static personalID = Utils.newID();

  static mileageForm = (
    returnCustomField = false,
    returnFieldWithInvalidValue = false,
    shouldHideDistanceMode = false,
    expenseBody?: { customFields?: { distance?: number }; fields?: { mileage?: { distance?: number } } },
  ) => {
    const distance =
      _.get(expenseBody, "fields.mileage.distance") ?? _.get(expenseBody, "customFields.distance") ?? 0;
    const rate = 57.5;
    const calculatedAmount = distance ? Math.round((rate * distance) / 100) : 0;

    return {
    ID: Forms.mileageID,
    name: "Mileage Expense Form",
    isExpenseReadyToSubmit: true,
    fields: [
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "dateTime",
        name: "Transaction date",
        uiType: "input-date-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "expenseTypeID",
        name: "Expense Type",
        uiType: "input-dropdown-list",
        isUserDefined: false,
        isFieldValueValid: !returnFieldWithInvalidValue,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "costCenterID",
        name: "Cost Center",
        uiType: "input-dropdown-list",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "purpose",
        name: "Business Purpose",
        uiType: "input-text-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "notes",
        description: "Additional Notes",
        uiType: "input-text-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: `${returnCustomField ? "customFields" : "fields.mileage"}.distance`,
        name: "Distance",
        uiType: "input-text-field",
        valueType: "int",
        isUserDefined: false,
        ...(calculatedAmount > 0
          ? { calculatedProperties: [{ property: "amount", value: calculatedAmount, rate }] }
          : {}),
      },
      {
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        property: `${returnCustomField ? "customFields" : "fields.mileage"}.distanceUnits`,
        name: "Distance units",
        uiType: "input-dropdown-list",
        defaultValue: "mi",
        values: [
          {
            ID: "01234567-1234-1234-1234-1234567890ab",
            name: "mi",
          },
        ],
        valueType: "string",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: !shouldHideDistanceMode,
        property: `${returnCustomField ? "customFields" : "fields.mileage"}.distanceMode`,
        name: "Distance Mode",
        uiType: "input-dropdown-list",
        defaultValue: DistanceModeType.Manually,
        values: [{ name: DistanceModeType.Manually }, { name: DistanceModeType.Calculated }],
        valueType: "string",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: `${returnCustomField ? "customFields" : "fields.mileage"}.isRoundTrip`,
        name: "Round Trip",
        uiType: "input-toggle",
        defaultValue: false,
        valueType: "bool",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: `${returnCustomField ? "customFields" : "fields.mileage"}.route`,
        name: "Route",
        uiType: "input-route-field",
        defaultValue: [],
        valueType: "array",
        isUserDefined: false,
      },
      {
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        property: "amount",
        name: "Amount",
        uiType: "input-currency-field",
        valueType: "int",
        isUserDefined: false,
      },
      {
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        property: "fields.mileage.reimbursementRate",
        name: "Distance",
        uiType: "input-text-field",
        defaultValue: 57.5,
        valueType: "float",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.notes",
        name: "Custom Notes",
        uiType: "input-text-field",
        defaultValue: null,
        valueType: "string",
        isUserDefined: true,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.airlines_123",
        name: "Airlines",
        uiType: "input-dropdown-list",
        defaultValue: "other",
        valueType: "string",
        isUserDefined: true,
        visibilityRules: [
          {
            ID: "5432112345",
            condition: {
              property: "amount",
              operator: "eq",
              value: 2000,
            },
            if: "all",
          },
        ],
      },
    ],
  };
  };

  static personalForm = (returnFieldWithInvalidValue = false) => ({
    ID: Forms.personalID,
    name: "Personal Expense Form",
    isExpenseReadyToSubmit: true,
    fields: [
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "dateTime",
        name: "Transaction date",
        uiType: "input-date-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "expenseTypeID",
        name: "Expense Type",
        uiType: "input-dropdown-list",
        isUserDefined: false,
        isFieldValueValid: !returnFieldWithInvalidValue,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "costCenterID",
        name: "Cost Center",
        uiType: "input-dropdown-list",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "purpose",
        name: "Business Purpose",
        uiType: "input-text-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "notes",
        description: "Additional Notes",
        uiType: "input-text-field",
        isUserDefined: false,
      },
      {
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        property: "amount",
        name: "Amount",
        uiType: "input-currency-field",
        valueType: "int",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.notes",
        name: "Custom Notes",
        uiType: "input-text-field",
        defaultValue: null,
        valueType: "string",
        isUserDefined: true,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.airlines_123",
        name: "Airlines",
        uiType: "input-dropdown-list",
        defaultValue: "other",
        valueType: "string",
        isUserDefined: true,
        visibilityRules: [
          {
            ID: "1432112345",
            condition: {
              property: "amount",
              operator: "eq",
              value: 2200,
            },
            if: "all",
          },
        ],
      },
    ],
  });

  static addValuesToField = (field, values) => {
    return {
      ...field,
      values,
    };
  };

  static generalForm = (returnFieldWithInvalidValue = false) => ({
    ID: Forms.generalID,
    name: "General Expense Form",
    isExpenseReadyToSubmit: true,
    fields: [
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "dateTime",
        name: "Transaction date",
        uiType: "input-date-field",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "expenseTypeID",
        name: "Expense Type",
        uiType: "input-dropdown-list",
        isUserDefined: false,
        isFieldValueValid: !returnFieldWithInvalidValue,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "costCenterID",
        name: "Cost Center",
        uiType: "input-dropdown-list",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: true,
        isVisible: true,
        property: "purpose",
        name: "Business Purpose",
        uiType: "input-text-field",
        isUserDefined: false,
        visibilityRules: [],
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "notes",
        description: "Additional Notes",
        uiType: "input-text-field",
        isUserDefined: false,
      },
      {
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        property: "amount",
        name: "Amount",
        uiType: "input-currency-field",
        valueType: "int",
        isUserDefined: false,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.notes",
        name: "Custom Notes",
        uiType: "input-text-field",
        defaultValue: null,
        valueType: "string",
        isUserDefined: true,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.airlines_123",
        name: "Airlines",
        uiType: "input-dropdown-list",
        defaultValue: "other",
        valueType: "string",
        isUserDefined: true,
        visibilityRules: [
          {
            ID: "3432112345",
            condition: {
              property: "amount",
              operator: "eq",
              value: 1000,
            },
            if: "all",
          },
        ],
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "attendees",
        name: "Attendees",
        type: "array",
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: true,
        property: "customFields.seller",
        name: "Seller",
        uiType: "input-text-field",
        defaultValue: null,
        valueType: "string",
        isUserDefined: true,
      },
      {
        isEnabled: true,
        isRequired: false,
        isVisible: false,
        property: "customFields.testHidden",
        name: "Test Hidden",
        uiType: "input-text-field",
        defaultValue: null,
        valueType: "string",
        isUserDefined: true,
      },
    ],
  });

  static getListItemsByProperty(property: string) {
    if (property === "expenseTypeID") {
      return {
        items: allExpenseTypes,
      };
    } else if (property === "purpose") {
      return {
        items: [
          {
            name: "test 1",
            ID: "9c509dd1-3ab3-43a9-bbd4-918589358ee5",
            ruleIDs: [],
            isDeleted: false,
          },
          {
            name: "test 2",
            ID: "d78d3fca-29bf-44ef-b066-79461d952ee4",
            ruleIDs: [],
            isDeleted: false,
          },
          {
            name: "test 3",
            ID: "5c52d03f-eb23-41a8-82b6-1e2b88cd67ae",
            ruleIDs: [],
            isDeleted: false,
          },
        ],
        pagination: {
          first: "https://stage2-api.centercard.com/forms/v3.0/values?property=purpose",
          next: null,
          offset: null,
          pages: 1,
          previous: null,
          previousOffset: null,
          limit: 1000,
          totalItems: 3,
        },
      };
    } else {
      return new Error("Can not find list items");
    }
  }

  static getRateFromDate(date: string) {
    return new Date(date).getTime() / 1000000000;
  }
}

const glAccounts = [
  {
    name: "CPUs",
    ID: "aa326262",
    code: "2324",
  },
  {
    name: "Fans",
    ID: "ba34212",
    code: "1980",
  },
];

class MockDataSource<T = any, K extends T = T> {
  private currentValue: T | null | undefined;

  constructor(
    private readonly defaulValue: T,
    private transform?: (intermediateEntity: K) => T,
  ) {}

  public getData(): T {
    return this.currentValue ?? this.defaulValue;
  }

  public setData(values: K | null | undefined): void {
    this.currentValue = _.isFunction(this.transform) && values ? this.transform(values) : values;
  }
}

export const transformFieldListValues = (names: string[]) =>
  names.map((name) => ({ ID: Utils.newID(), name, externalID: "", ruleIDs: [] }));

export class MockDataSources {
  public static Fields = new MockDataSource<any[]>(Forms.generalForm().fields);

  public static FieldByID = new MockDataSource(null);

  public static FieldListValueByID = new MockDataSource(null);

  public static FieldListValues = new MockDataSource<any[], string[]>(
    [
      {
        ID: "5a931e1c-4119-450a-b7d1-3cade6316c9e",
        name: "test 5",
        externalID: "",
        ruleIDs: [],
      },
    ],
    transformFieldListValues,
  );

  public static FieldListValuesSearch = new MockDataSource<any[], string[]>([
    {
      name: "test 1",
      ID: "9c509dd1-3ab3-43a9-bbd4-918589358ee5",
      ruleIDs: [],
      isDeleted: false,
    },
    {
      name: "test 2",
      ID: "d78d3fca-29bf-44ef-b066-79461d952ee4",
      ruleIDs: [],
      isDeleted: false,
    },
    {
      name: "test 3",
      ID: "5c52d03f-eb23-41a8-82b6-1e2b88cd67ae",
      ruleIDs: [],
      isDeleted: false,
    },
  ]);
}

export class MockServiceRequest extends Mocks.ServiceRequest {
  async send(): Promise<any> {
    switch (this.resourcePath) {
      case "/v3.0/{glAccountID}": {
        const { glAccountID } = this.pathParams;
        const account = _.find(glAccounts, ({ ID }) => ID === glAccountID);
        if (!account) throw ApiResponse.notFound();

        return account;
      }

      case "/v3.0/private": {
        if (this.lambdaFunctionName.includes("users")) {
          const needOnlyIDs = _.get(this, "queryParams.ids");
          return needOnlyIDs ? Users.getAllIDs() : Users.allUsers;
        } else if (this.lambdaFunctionName.includes("generalledger")) {
          return {
            items: glAccounts,
            pagination: {
              offset: null,
            },
          };
        } else if (this.lambdaFunctionName.includes("costcenters")) {
          return CostCenters.getAll();
        } else {
          throw new Error(
            `Mock API not implemented for ${this.lambdaFunctionName} ${this.resourcePath}.`,
          );
        }
      }

      case "/v3.0/{userID}": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID);

        if (user) return user;
        else throw ApiResponse.notFound();
      }
      case "/v3.0/batch/private": {
        const { userIDs } = this.body;
        const users = Users.getByIDs(userIDs);

        if (userIDs) return users;

        return ApiResponse.notFound();
      }
      case "/v3.0/{userID}/private": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID);

        if (user) return user;
        else throw ApiResponse.notFound();
      }
      case "/v3.0/{costCenterID}": {
        const { costCenterID } = this.pathParams;
        const costCenter = CostCenters.getByID(costCenterID);
        if (costCenter) {
          return costCenter;
        } else {
          throw ApiResponse.notFound();
        }
      }
      case "/v3.0/{organizationID}": {
        return Organizations.getOrg(this.ctx.user.orgID);
      }
      case "/v3.0/transfer/expense/{expenseID}": {
        const { expenseID } = this.pathParams;
        return await Transfers.findTransferByExpenseID(expenseID);
      }
      case "/v3.0": {
        // GET or POST?
        if (this.httpMethod == "GET") {
          // cards or costcenters?
          if (this.lambdaFunctionName.includes("costcenters")) {
            return CostCenters.getAll();
          } else if (this.lambdaFunctionName.includes("cards")) {
            const cardIDs = this.queryParams["cardids"].split(",");
            const toReturn = Cards.getByIDs(cardIDs);
            return { items: toReturn, pagination: { totalItems: toReturn.length } };
          } else if (this.lambdaFunctionName.includes("flags")) {
            return Flags.getAll();
          } else if (this.lambdaFunctionName.includes("users")) {
            const needOnlyIDs = _.get(this, "queryParams.ids");
            return needOnlyIDs ? Users.getAllIDs() : { items: Users.allUsers };
          } else if (this.lambdaFunctionName.includes("merchants")) {
            return Merchants.getByName();
          }
        } else if (this.httpMethod == "POST" && this.lambdaFunctionName.includes("merchants")) {
          // just return a merchant
          const merchants = [
            {
              ID: Utils.newID(),
              transID: Utils.newID().slice(8),
              friendlyName: "Dixies BBQ",
              merchantCategoryCode: "1234",
              merchantCode: "8976543321",
            },
          ];
          return {
            items: merchants,
          };
        }
        throw `endpoint ${this.lambdaFunctionName} not handled - update MockServiceRequest`;
      }
      case "/v3.0/search":
        {
          // GET or POST?
          if (this.httpMethod == "POST") {
            if (this.lambdaFunctionName.includes("merchants")) {
              // return the mileage merchant
              const merchants = [
                {
                  ID: "26bbeeb5-db47-4b91-888d-e93523fa3307",
                  friendlyName: "Mileage",
                },
              ];
              return {
                items: merchants,
              };
            }
            throw `endpoint ${this.lambdaFunctionName} not handled - update MockServiceRequest`;
          }
        }
        break;
      case "/v3.0/{cardReferenceID}/private": {
        const { cardReferenceID } = this.pathParams;
        return Cards.getCardByCardReferenceID(cardReferenceID);
      }
      case "/v3.0/expense/workflow/execution": {
        if (this.httpMethod == "POST" && this.body.status === "submitted") {
          const outlier = (this.body.approvers || []).find((approver) =>
            ["unsubmitted", "rejected", "pending", "conditional"].includes(approver.status),
          );
          const approved = (this.body.approvers || []).find(
            (approver) => approver.status === "approved",
          );
          if (approved && !outlier) {
            const user = Users.getByID(this.body.userID);
            return {
              approve: {
                ID: this.body.ID,
                status: "approved",
                userID: this.body.userID,
                userFullName: `${user.firstName} ${user.lastName}`,
              },
            };
          }
        }
        return {};
      }

      case "/v3.0/expense/evaluation": {
        const returnFieldWithInvalidValue = _.get(
          this.ctx,
          "params.returnFieldWithInvalidValue",
          false,
        );
        const hasForex =
          typeof _.get(this.body, "fields.forex.billingCurrency.amountRaw") === "number";
        const hasForexFieldConditions =
          this.body.isOOP || (this.ctx.user.hasToggle("forms.splits.forex") && hasForex);
        const shouldHideDistanceMode = _.get(this.ctx, "params.shouldHideDistanceMode", false);

        // const hasTravelFieldConditions = this.ctx.user.hasToggle("travel.related.transaction") &&  hasBooking;
        let rate = Forms.getRateFromDate(this.body.dateTime);
        if (
          this.body &&
          (this.body.isOOP || (this.body.isASplit && this.body.parent?.fields)) &&
          this.body?.parent?.fields?.forex?.exchangeRate
        ) {
          rate = this.body?.parent?.fields?.forex?.exchangeRate;
        }

        const forexFields = [
          {
            isEnabled: true,
            isRequired: this.body.isOOP,
            isVisible: this.body.isOOP || this.ctx.user.hasToggle("forms.splits.forex"),
            property: "fields.forex.originatingCurrency.name",
            name: "Currencies",
            uiType: "input-dropdown-list-search",
            defaultValue: "USD",
            isUserDefined: false,
          },
          {
            isEnabled: true,
            isRequired: this.body.isOOP,
            isVisible: this.body.isOOP || this.ctx.user.hasToggle("forms.splits.forex"),
            property: "fields.forex.originatingCurrency.amountRaw",
            name: "Amount",
            uiType: "input-currency-field",
            isUserDefined: false,
            defaultValue: hasForexFieldConditions ? 0 : undefined,
            calculatedProperties: [
              {
                property: "amount",
                rateCurrencyCode: "USD",
                rate,
                value: Math.round(
                  _.get(this, "body.fields.forex.originatingCurrency.amountRaw", 0) * rate,
                ),
              },
            ],
          },
        ];

        const travelRelatedToggle = [
          {
            isEnabled: true,
            isRequired: this.ctx.user.hasToggle("travel.related.transactions"),
            isVisible: this.ctx.user.hasToggle("travel.related.transactions"),
            property: "fields.travel.isTravelRelated",
            isCenterManaged: true,
            name: "Trip Related Expense Toggle",
            uiType: "input-toggle",
            isUserDefined: false,
          },
        ];

        const hasTravel = _.get(this.body, "fields.travel.isTravelRelated");
        const hasTravelFieldConditions =
          this.ctx.user.hasToggle("travel.related.transactions") && hasTravel;

        const travelFields = [
          {
            isEnabled: false,
            isRequired: hasTravelFieldConditions,
            isVisible: hasTravelFieldConditions,
            property: "fields.travel.travelerID",
            name: "Traveler",
            uiType: "input-dropdown-list",
            defaultValue: hasTravelFieldConditions ? this.body.userID : undefined,
            isUserDefined: false,
          },
        ];

        if (this.body?.isMileage) {
          return Forms.mileageForm(
            false,
            returnFieldWithInvalidValue,
            shouldHideDistanceMode,
            this.body,
          );
        }
        if (this.body?.isPersonal) {
          return {
            ...Forms.personalForm(returnFieldWithInvalidValue),
            fields: [...Forms.personalForm(returnFieldWithInvalidValue).fields, ...forexFields],
          };
        }
        /*
    				Mocks the form that's produced from cloud/services/forms/v3.0/src/engine/FormsEvaluation.ts
    				*/
        if (this.body && (this.body.isOOP || (this.body.isASplit && this.body.parent?.fields))) {
          return {
            ...Forms.generalForm(returnFieldWithInvalidValue),
            fields: [...Forms.generalForm(returnFieldWithInvalidValue).fields, ...forexFields],
          };
        }
        if (this.body && !this.body.hasSplits && !this.body.isASplit && this.body.amount > 1000) {
          return {
            ...Forms.generalForm(returnFieldWithInvalidValue),
            fields: [
              ...Forms.generalForm(returnFieldWithInvalidValue).fields,
              {
                isEnabled: true,
                isRequired: true,
                isVisible: true,
                property: "receipt",
                name: "Receipt",
                uiType: "object",
                isUserDefined: false,
              },
            ],
          };
        }
        return {
          ...Forms.generalForm(returnFieldWithInvalidValue),
          fields: [
            ...Forms.generalForm(returnFieldWithInvalidValue).fields,
            ...travelRelatedToggle,
            ...travelFields,
          ],
        };
      }
      case "/v3.0/fields": {
        return MockDataSources.Fields.getData();
      }
      case "/v3.0/fields/{fieldID}": {
        return MockDataSources.FieldByID.getData();
      }
      case "/v3.0/fields/{fieldID}/visibilityRules": {
        return {
          ID: "17df281e-b722-4155-87cd-a19a93a4e0f8",
        };
      }
      case "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}": {
        return {
          ID: "17df281e-b722-4155-87cd-a19a93a4e0f8",
        };
      }
      case "/v3.0/fields/{fieldID}/values": {
        switch (this.httpMethod) {
          case "POST": {
            return {
              appliedChanges: MockDataSources.FieldListValues.getData(),
            };
          }
          default: {
            return {
              items: MockDataSources.FieldListValues.getData(),
            };
          }
        }
      }
      case "/v3.0/fields/{fieldID}/values/{listItemID}": {
        const { listItemID } = this.pathParams;
        return listItemID === "234-5"
          ? {
              ID: "234-5",
              name: "delta",
            }
          : MockDataSources.FieldListValueByID.getData();
      }
      case "/v3.0/fields/{fieldID}/values/list": {
        return {
          items: MockDataSources.FieldListValues.getData(),
        };
      }
      case "/v3.0/values": {
        switch (this.httpMethod) {
          case "GET": {
            const { property } = this.queryParams;
            const result = Forms.getListItemsByProperty(property);
            this.ctx.logger.verbose(`Mocked list items for propert ${property}`, { result });
            return result;
          }
          default: {
            throw new Error(
              `Mock API not implemented for "${this.httpMethod}" ${this.resourcePath}.`,
            );
          }
        }
      }
      case "/v3.0/values/search": {
        return MockDataSources.FieldListValuesSearch.getData();
      }
      case "/v3.0/imageuris": {
        const onlyCount = this.queryParams.onlycount;
        return onlyCount ? { count: 1 } : [];
      }
      case "/v3.0/deletereceipts": {
        return {};
      }
      case "/v3.0/sendmail": {
        return {};
      }
      case "/v3.0/{organizationID}/dwolla": {
        return Organizations.getOrg();
      }
      case "/v3.0/fields/{fieldID}/values/private": {
        return allExpenseTypes;
      }
      case "/v3.0/bookings":
        throw new Error("Use vi.spyOn instead");
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

export class SNS {
  static messageId = 0;

  // Unused. Kept for posterity
  // static i2cToWebhook(data) {
  // 	if (!data || !data.Card || !data.Transaction) {
  // 		return null;
  // 	}
  // 	return {
  // 		contentType: 'application/json',
  // 		cardToken: data.Card.CardReferenceID,
  // 		content: {
  // 			type: data.Transaction.MessageType === '0100' ? 'AUTHORIZATION' : 'POST',
  // 			approvalCode: data.Transaction.AuthorizationCode,
  // 			preAuthAmount: -(data.Transaction.TransactionAmount / 100),
  // 			postedAmount: -(data.Transaction.TransactionAmount / 100),
  // 			idMatchNumber: data.Transaction.TransferID,
  // 			reversalFlag: 'N',
  // 			transactionTime: `${data.Transaction.Date} ${data.Transaction.Time}`,
  // 			authorizationTime: `${data.Transaction.Date} ${data.Transaction.Time}`,
  // 			card: {
  // 				employeeNumber: data.Card.MemberId,
  // 				token: data.Card.CardReferenceID,
  // 				cardLastFour: '1592',
  // 				misc1: data.Transaction.Additional?.Data1 || null,
  // 				misc2: data.Transaction.Additional?.Data2 || null,
  // 			},
  // 			merchant: {
  // 				mcc: data.Transaction.CardAcceptor.MCC,
  // 				name: data.Transaction.CardAcceptor.NameAndLocation,
  // 				address: {},
  // 			},
  // 			pos: {
  // 				acceptorId: data.Transaction.CardAcceptor.MCC,
  // 				acceptLocation: data.Transaction.CardAcceptor.NameAndLocation,
  // 				entryType: 0,
  // 				entryDescription: 'posEntryDescription',
  // 			},
  // 		},
  // 		customer: {
  // 			id: data.Card.MemberId || data.Card.CustomerId,
  // 			accountNumber: data.Card.CardProgramID || 'accountNumber',
  // 			name: data.Card.LastName || 'customerName',
  // 			accountName: data.Card.CardProgramID || 'accountName',
  // 		},
  // 	};
  // }

  static async sendWebhookMessage(
    api: LambdaApi,
    message: IDBEventItem | ICardTransactionEventEnvelope,
    eventSource = "aws:sns",
  ): Promise<any> {
    // const webhook = SNS.i2cToWebhook(message);
    // if (webhook) {
    return await SNS.sendMessage({ api, message, eventSource, arn: "card-transaction" });
    //}

    // return api.invoke({ Records: [record] }, lambdaContext);
  }

  static async sendMessage({
    api,
    message,
    eventSource = "aws:sns",
    arn,
  }: {
    api: LambdaApi;
    arn: string;
    message: IDBEventItem | ICardTransactionEventEnvelope;
    eventSource?: string;
  }): Promise<any> {
    const lambdaContext = Mocks.LambdaContext;
    const record: any = {
      Sns: {
        MessageId: (SNS.messageId++).toString(),
        Message: message,
        TopicArn: `:::::${arn}-${process.env.TSID_ENVIRONMENT}`,
        timeStamp: Time.now(),
      },
      EventSource: eventSource,
    };

    return await api.invoke({ Records: [record] }, lambdaContext);
  }
}

export class FeatureFlagsManager {
  private featureToggles = [];

  constructor() {
    this.setDefault();
  }

  injectFeatureFlags(items: string[], user) {
    if (_.isEmpty(this.featureToggles)) {
      // @ts-expect-error TS2322
      this.featureToggles = [...items];
      user.toggles = this.featureToggles;
    } else {
      // @ts-expect-error TS2322
      this.featureToggles = _.union([...user.toggles, ...items]);
      user.toggles = this.featureToggles;
    }
  }

  withdrawFeatureFlags(items: string[], user) {
    if (!_.isEmpty(user.toggles)) {
      this.featureToggles = this.featureToggles.filter((toggle) => !items.includes(toggle));
      user.toggles = this.featureToggles;
    }
  }

  getFeatureFlags() {
    return this.featureToggles;
  }

  reset(users: IUser[]) {
    this.setDefault();
    for (const user of users) {
      user.toggles = this.featureToggles;
    }
  }

  private setDefault() {
    // @ts-expect-error TS2322
    this.featureToggles = [...GLOBAL_FEATURE_TOGGLES];
  }
}

export const FeatureFlags = new FeatureFlagsManager();

export class Users {
  static allUsers: IUser[] = [];

  static create({
    lastName,
    firstName,
    roles,
    // costCenterIDs,
    cards,
    orgID = TEST_ORG_ID,
  }: {
    cards: (Partial<ICard> & Pick<ICard, "ID">)[];
    // costCenterIDs: string[];
    firstName: string;
    lastName: string;
    roles: RoleCode[];
    orgID?: string;
  }): IUser {
    const emailAddress = fake.internet.email();
    const newUser = new UserBase({
      ID: Utils.newID(),
      orgID,
      lastName,
      firstName,
      loginID: emailAddress,
      emailAddress,
      // costCenterIDs,
      roles,
      cards,
      toggles: FeatureFlags.getFeatureFlags(),
    });

    Users.allUsers.push(newUser);

    return newUser;
  }

  static getByID(userID: string): IUser {
    // @ts-expect-error TS2322
    return _.find(Users.allUsers, (user) => {
      return user.ID === userID;
    });
  }

  static getByIDs(userIDs: string[]) {
    return _.filter(Users.allUsers, (user) => userIDs.includes(user.ID));
  }

  static getAllIDs() {
    return ["valid-user-id-1", "valid-user-id-2", "valid-user-id-3", "valid-user-id-4"];
  }
}

export const { UnitTestRequest, S3 } = Mocks;

export const SQS = new MockSQSClient({ type: QueueType.Expenses, name: "expenses-processor" });

export const testPolicies = {
  defaultPolicy,
  flagPolicy,
  hotelPolicy,
  mealsPolicy,
  personalPolicy,
};

export const acceptorId = "336715000292300";
export const acceptLocation = "HARVARD BUS HBR.ORG    617-783-7500  MA";

export const settlementMerchant = (mcc) => {
  const parsed = parseMerchantNameAndLocation(acceptLocation);
  return {
    mcc,
    name: parsed.name, // mimic how data is provided to us
    location: parsed.location, // mimic how data is provided to us
    address: {
      addressLine1: "Test settelment transaction merchant",
      city: "NEW YORK",
      state: "NY",
      country: "USA",
      zip: "10018",
    },
  };
};

export const authorizationMerchant = (mcc) => {
  const parsed = parseMerchantNameAndLocation(acceptLocation);
  return {
    mcc,
    name: parsed.name, // mimic how data is provided to us
    location: parsed.location, // mimic how data is provided to us
    address: {
      addressLine1: "Test authorization transaction merchant",
      city: "NEW YORK",
      state: "NY",
      country: "USA",
      zip: "10018",
    },
  };
};

const testUserID = Utils.newID();
const splitID1 = Utils.newID();
const splitID2 = Utils.newID();

// projector tests (fork)
const forkEvents: any[] = [];
forkEvents.push(event0, event1, event2, event3, event4);

vi.stubEnv("CID_LOG_LEVEL", "error");

export const dynamoHelper = new LocalDynamoDBHelper("expenses");

// We would normally pass these params into getTestAPI() but the way we use
// Expenses() below and in tests (e.g. setting specific ctx.params values inside
// of tests and checking them in Expenses) means that we need to ensure the API
// uses the same instance of params as ctx, throughout all calls to
// UnitTestRequest.callAPI.
export const ctx = Mocks.getMockContext({
  service: "expenses-tests",
  useLogger: true,
  params: {
    dbClient: dynamoHelper.DBClientFactory(),
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3,
    eventStoreClient: EventStore.createEventStore(),
    IsUnitTest: true,
    OpenAPI,
    ReceiptsDataProcessorSQS: new MockSQSClient({
      type: QueueType.ReceiptsDataProcessor,
      name: "receipts-automation-generator",
      overrideName: `receipts-automation-data-processor_${process.env.TSID_ENVIRONMENT}`,
    }),
    TinyBirdEventsSQS: new MockSQSClient({
      type: QueueType.TinyBird,
      name: "tinybird-expenses-queue",
    }),
    featureFlags: {
      getAllFlags: async function () {
        return Promise.resolve({});
      },
      getFlagValue: async function <T extends FeatureFlag>(
        _featureFlagContext: FeatureFlagContext,
        key: T,
      ) {
        if (key === "kill-switch-disable-notifications") {
          return Promise.resolve(false);
        }
        return Promise.resolve({});
      },
    } as unknown as LaunchDarklyClient,
  },
  mockConfigs: {
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});
Expect.exists(ctx.params);

ctx.user.orgID = TEST_ORG_ID;

export const mockCtx = ctx;

vi.stubEnv("CID_CONFIG_BUCKET", mockCtx.config.buckets!.config);
vi.stubEnv("TSID_ENVIRONMENT", mockCtx.env);

export const api = new API(ctx.params);

export const callAPI = <T = any>(request) => UnitTestRequest.callAPI<T>(api, request, mockCtx);

//Create some test users...
const root = Users.create({
  lastName: "Root",
  firstName: "Center",
  roles: [RoleCode.CR],
  cards: [],
});
const financeManager = Users.create({
  lastName: "Manager",
  firstName: "Finance",
  roles: [RoleCode.FM],
  cards: [{ ID: "id-financemanager-card" }],
});
const approver1 = Users.create({
  lastName: "One",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  cards: [],
});
const approver2 = Users.create({
  lastName: "Two",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  cards: [],
});
const spender = Users.create({
  lastName: "Dudette",
  firstName: "Spender",
  roles: [RoleCode.SP],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
});
const spenderInAnotherOrg = Users.create({
  lastName: "Competitor",
  firstName: "Vicious",
  roles: [RoleCode.SP],
  cards: [],
  orgID: Utils.newID(),
});
const expenseDelegate = Users.create({
  lastName: "Delegate",
  firstName: "Ed",
  roles: [RoleCode.SP, RoleCode.expenseDelegate],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
});
const traveler = Users.create({
  lastName: "Traveler",
  firstName: "Traveler",
  roles: [RoleCode.SP, RoleCode.traveler],
  cards: [],
});
const travelManager = Users.create({
  lastName: "Travel",
  firstName: "Manager",
  roles: [RoleCode.TM],
  cards: [],
});
const travelArranger = Users.create({
  lastName: "Travel",
  firstName: "Arranger",
  roles: [RoleCode.travelArranger],
  cards: [],
});
const travelerAndIV = Users.create({
  lastName: "Traveler IV",
  firstName: "Traveler IV",
  roles: [RoleCode.SP, RoleCode.traveler, RoleCode.insightsViewer],
  cards: [],
});

const spenderInAnotherEnvironment = _.cloneDeep(spender);
spenderInAnotherEnvironment.ID = Utils.newID();

export const testUsers = {
  approver1,
  approver2,
  expenseDelegate,
  financeManager,
  root,
  spender,
  spenderInAnotherOrg,
  spenderInAnotherEnvironment,
  traveler,
  travelManager,
  travelArranger,
  travelerAndIV,
};

//Create some test cost centers...
const companyCCID = CostCenters.create("Company");
CostCenters.create("Engineering", companyCCID);
const engineeringCC = CostCenters.find("Engineering");

//Assign the approvers to the Engineering cost center
CostCenters.assignApprover(engineeringCC, approver1);
CostCenters.assignApprover(engineeringCC, approver2);

export const testET: Record<string, IExpenseType | undefined> = {
  airfareExpenseType: undefined,
  diningExpenseType: undefined,
  fuelExpenseType: undefined,
  vehicleServicesExpenseType: undefined,
};

let costType1 = {
  costCenterID: engineeringCC.ID,
};
let costType2 = {
  costCenterID: companyCCID,
};
let purpose1 = {
  purpose: "Purpose 1",
};
let purpose2 = {
  purpose: "Purpose 2",
};

let expenseBaseFields = {
  merchantName: "Arco",
  dateTime: Time.now(),
  amount: 15000,
};

export async function setupBase() {
  await createMongoInstance(ctx);

  const tableSchemas: DocumentClient.CreateTableInput[] = [];
  tableSchemas.push(
    EventStoreDDL,
    ExpensePoliciesDDL,
    ExpensePolicyMapsDDL,
    ExpenseTypesDDL,
    FeatureTogglesDDL,
  );

  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);

  clearCache(mockCtx.user.orgID, "expenseTypes");

  const types = await ExpenseTypes.getAll(200);
  expect(types).to.exist;

  testET.airfareExpenseType = ExpenseTypes.find("Airfare");
  testET.diningExpenseType = ExpenseTypes.find("Dining & Meals");
  testET.fuelExpenseType = ExpenseTypes.find("Fuel");
  testET.vehicleServicesExpenseType = ExpenseTypes.find("Vehicle Services");

  mockCtx.user = testUsers.spender;

  // Fix the card so that ctx.user is the cardHolder
  const cardReferenceID = "216000055585";
  const card = Cards.allCards.find((c) => c.cardReferenceID === cardReferenceID);
  // @ts-expect-error TS18048
  card.cardholderID = mockCtx.user.ID;
}

export async function createMongoInstance(
  currentCtx: IContext,
  schemas = [expensesSchema],
): Promise<Db> {
  const dbName = "Center";

  if (!(await MongoInstance.databaseExists(currentCtx, dbName))) {
    const params: IDatabaseCreate = {
      name: dbName,
      collections: [...schemas],
    };
    console.info(`Trying to create database ${dbName}`);
    return await MongoInstance.createDatabase(currentCtx, params, false);
  }

  console.info(`Database ${dbName} already exists`);

  const mongo = new MongoInstance(currentCtx, dbName);

  for (const schema of schemas) {
    if (await mongo.collectionExists(schema.name)) {
      console.info(`Trying to delete collection ${schema.name}`);
      await mongo.dropCollection(schema.name);
    }
    await mongo.createCollection(schema, false);
  }

  return await mongo.getDb();
}

export async function teardown() {
  // Close mongodb connection
  console.info("Close mongo connection...");
  await MongoInstance.close();
}

export async function setupLegacyPolicies() {
  // Create Policies
  let response: any = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
  testPolicies.defaultPolicy.ID = response.body.ID;

  response = await ExpensePolicies.create(testPolicies.hotelPolicy, 200);
  testPolicies.hotelPolicy.ID = response.body.ID;

  response = await ExpensePolicies.create(testPolicies.mealsPolicy, 200);
  testPolicies.mealsPolicy.ID = response.body.ID;

  response = await ExpensePolicies.create(testPolicies.personalPolicy, 200);
  testPolicies.personalPolicy.ID = response.body.ID;

  await ExpensePolicies.createMapping({
    policyID: testPolicies.defaultPolicy.ID!,
    isPersonal: false,
    expectedStatusCode: 200,
  });

  const expenseType = ExpenseTypes.find("Dining & Meals");
  await ExpensePolicies.createMapping({
    policyID: testPolicies.mealsPolicy.ID!,
    expenseTypeID: expenseType.ID,
    isPersonal: false,
    expectedStatusCode: 200,
  });

  await ExpensePolicies.createMapping({
    policyID: testPolicies.personalPolicy.ID!,
    isPersonal: true,
    expectedStatusCode: 200,
  });
}

export async function setupExpenses(): Promise<string> {
  // Get a copy of ctx.user so we can restore it later
  const startingUser = ctx.user;

  const expenseType1 = {
    expenseTypeID: testET.fuelExpenseType!.ID,
  };
  const expenseType2 = {
    expenseTypeID: testET.diningExpenseType!.ID,
  };
  const customFields1: { customFields?: { seller?: string } } = {
    customFields: {
      seller: "Apple Store",
    },
  };
  const customFields2: { customFields?: { seller?: string } } = {
    customFields: {
      seller: "Starbucks Store",
    },
  };
  const notes1: { notes?: string } = {
    notes: "Important Notes 1",
  };
  const notes2: { notes?: string } = {
    notes: "Important Notes 2",
  };
  const attendees1: { attendees?: { fullName: string; relationship: string }[] } = {
    attendees: [
      {
        fullName: "1",
        relationship: "Client",
      },
      {
        fullName: "2",
        relationship: "Client",
      },
    ],
  };
  const attendees2: { attendees?: { fullName: string; relationship: string }[] } = {
    attendees: [
      {
        fullName: "3",
        relationship: "Client",
      },
      {
        fullName: "4",
        relationship: "Client",
      },
    ],
  };

  // Create expenses
  mockCtx.user = testUsers.spender;
  let request: any = {
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  let updateExpenses = {
    splits: [
      {
        ID: splitID1,
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose1,
        ...notes1,
        ...attendees1,
        ...customFields1,
      },
      {
        ID: splitID2,
        ...expenseBaseFields,
        ...expenseType1,
        ...costType1,
        ...purpose1,
        ...notes1,
        ...attendees1,
        ...customFields1,
      },
    ],
  };
  const response = await Expenses.create(request, 200);
  const expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  await Expenses.update(expenseID, updateExpenses, 200);

  mockCtx.user = testUsers.spender;
  request = {
    merchantName: "Arco",
    amount: 99000,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  updateExpenses = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose1,
        ...notes1,
        ...attendees1,
        ...customFields1,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose1,
        ...notes1,
        ...attendees1,
        ...customFields1,
      },
    ],
  };
  let createdResponse = await Expenses.create(request, 200);
  let createdExpenseID = createdResponse.body.ID;
  await Expenses.update(createdExpenseID, updateExpenses, 200);

  request = {
    merchantName: "Test",
    amount: 100000,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 2)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    fields: {
      mileage: {
        distance: 50,
        distanceUnits: "miles",
      },
    },
    isTransactionSettled: true,
  };
  updateExpenses = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType1,
        ...purpose2,
        ...notes1,
        ...attendees1,
        ...customFields1,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
        ...notes2,
        ...attendees2,
        ...customFields2,
      },
    ],
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.update(createdExpenseID, updateExpenses, 200);

  request = {
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "Expense Purpose",
    isTransactionSettled: true,
  };
  updateExpenses = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose1,
        ...notes2,
        ...attendees2,
        ...customFields2,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose1,
        ...notes2,
        ...attendees2,
        ...customFields2,
      },
    ],
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.update(createdExpenseID, updateExpenses, 200);

  request = {
    isOOP: true,
    merchantName: "Arco",
    amount: 99,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 4)),
    purpose: "Expense Purpose",
  };
  await Expenses.create(request, 200);

  request = {
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 5)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  updateExpenses = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose1,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType2,
        ...purpose2,
      },
    ],
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await Expenses.update(createdExpenseID, updateExpenses, 200);

  ctx.user = startingUser;

  return expenseID;
}

export async function createReimbursableExpense({
  user,
  expenseStatus = "unsubmitted",
  daysReimbursementScheduled = 0, // - integer for past, + integer for future day(s)
  amount = 100,
  merchantName = "merchantName",
  purpose = "purpose",
}: {
  user: IUser;
  amount?: number;
  daysReimbursementScheduled?: number;
  expenseStatus?: ExpenseStatusType;
  merchantName?: string;
  purpose?: string;
}): Promise<string> {
  mockCtx.user = user;
  const request: any = {
    merchantName,
    amount,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose,
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: false,
    isMileage: false,
    fields: {
      reimbursement: {
        isReimbursable: true,
        status: "Unpaid",
      },
    },
  };

  const createdResponse = await Expenses.create(request, 200);
  const createdExpenseID = createdResponse.body.ID;

  if (SUBMITTED_STATUSES.includes(expenseStatus)) {
    await Expenses.submit(createdExpenseID, 200);
    await EventBus.receiveReimbursementScheduled(
      createdExpenseID,
      mockCtx.user.orgID,
      Time.addMilliseconds(Time.now(), 1000 * 24 * 60 * 60 * daysReimbursementScheduled),
    );
    await EventBus.receiveEvent(createdExpenseID);
  }
  if (APPROVED_STATUSES.includes(expenseStatus)) {
    if (!mockCtx.user.hasRole(RoleCode.FM)) {
      mockCtx.user = { ...mockCtx.user, roles: [...mockCtx.user.roles, RoleCode.FM] };
    }

    await Expenses.approve(createdExpenseID, 200);
  }
  if (expenseStatus == "readyToPost") {
    await Expenses.archive(createdExpenseID, 200);
  }
  return createdExpenseID;
}

export async function setupReimbursableExpenses() {
  mockCtx.user = testUsers.spender;
  let request: any = {
    ID: "fc36d67a-c657-42ff-a2f1-5c4853cc366f", // paid expense
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  let createdResponse = await Expenses.create(request, 200);
  let createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60)), // one day ago
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  mockCtx.user = testUsers.spender;
  request = {
    ID: "0cab7326-0643-40a9-b84b-d4cb2a8f3b07", // paid expense
    merchantName: "Arco",
    amount: 9900,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 2)), // two days ago
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  mockCtx.user = testUsers.approver1;
  request = {
    ID: "bbf48171-f22d-4734-b80a-2f2a3f839141",
    merchantName: "Test",
    amount: 100000,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 2)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)), // three days ago
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  request = {
    ID: "1605e804-05e2-4b95-9564-f04e182f047d",
    merchantName: "Arco",
    amount: 1234,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 2)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)), // three days ago
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  mockCtx.user = testUsers.approver2;
  request = {
    ID: "06d2b350-1d41-4fcd-89f1-b58cbf8ab0db",
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "Expense Purpose",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60)), // one day ago
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  mockCtx.user = testUsers.approver2;
  request = {
    ID: "3d8aebca-5b08-4db2-a6a2-e8dc47a485db",
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "Expense Purpose",
    isTransactionSettled: true,
    isOOP: true,
    isPersonal: true,
    isMileage: false,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  await EventBus.receiveReimbursementScheduled(
    createdExpenseID,
    mockCtx.user.orgID,
    Time.addMilliseconds(Time.now(), 1000 * 24 * 60 * 60), // plus one day
  );
  await EventBus.receiveEvent(createdExpenseID);

  mockCtx.user = testUsers.financeManager;
  await Expenses.approve(createdExpenseID, 200);

  request = {
    ID: "3ec52ddd-7da5-4bf3-8e49-3136141b790d",
    isOOP: true,
    merchantName: "Arco",
    amount: 99,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 4)),
    purpose: "Expense Purpose",
  };
  await Expenses.create(request, 200);
}

export async function setupDwollaTransfersAndExpenses() {
  const dbInstance = await createMongoInstance(mockCtx, [expensesSchema, dwollaTransferSchemaMock]);

  await setupReimbursableExpenses();

  const dwollaTransferCollection = dbInstance.collection<any>(dwollaTransferSchemaMock.name);

  await dwollaTransferCollection.insertMany(getDwollaTransfersMock(testUsers.spender));
}

export class Transfers {
  private static dwollaTransferCollection;

  static async createTransferCollection(): Promise<void> {
    const dbInstance = await createMongoInstance(ctx, [dwollaTransferSchemaMock]);
    Transfers.dwollaTransferCollection = dbInstance.collection<any>(dwollaTransferSchemaMock.name);
  }

  // eslint-disable-next-line max-params
  static async addTransferWithExpense(
    user: IUser,
    expenseID: string,
    reimbursementStatus: string,
    errorDetails?: { code: string; description: string; explanation: string },
  ) {
    const response = await Expenses.getByID(expenseID, 200);
    const expense = response.body;
    await Transfers.dwollaTransferCollection.insertMany(
      getDwollaTransfersWithStatusFromExpenses({
        user,
        expenses: [{ ID: expenseID, amount: expense.amount }],
        status: reimbursementStatus,
        errorDetails,
      }),
    );
  }

  static async addTransferWithExpenses(
    user: IUser,
    expenses: { ID: string; amount: number }[],
    reimbursementStatus,
  ) {
    await Transfers.dwollaTransferCollection.insertMany(
      getDwollaTransfersWithStatusFromExpenses({ user, expenses, status: reimbursementStatus }),
    );
  }

  static async findTransferByExpenseID(expenseID) {
    const query = {
      "expenses.ID": {
        ID: transformToMongoID(expenseID),
        orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
      },
    };
    const aggregation = [
      {
        $match: query,
      },
      {
        $set: {
          paymentDateTime: {
            $dateToString: {
              date: "$paymentDateTime",
            },
          },
        },
      },
    ];

    const transfers = await Transfers.dwollaTransferCollection.aggregate(aggregation);
    const transferArray = await transfers.toArray();

    return transferArray;
  }
}

export async function setupExpensesWithTrips(expensesProps = {}) {
  mockCtx.user = testUsers.spender;
  let request: any = {
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {
      travel: {
        tripID: "75d28f55-17be-42a5-8352-4d7afa790d03",
        booking: {
          type: "vehicleRental",
        },
      },
    },
    ...expensesProps,
  };
  let createdResponse = await Expenses.create(request, 200);
  let createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  request = {
    merchantName: "Arco",
    amount: 100,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {
      travel: {
        tripID: "75d28f55-17be-42a5-8352-4d7afa790d03",
        booking: {
          type: "airfare",
        },
      },
    },
    ...expensesProps,
  };
  await Expenses.create(request, 200);
  request = {
    merchantName: "Arco",
    amount: 500,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {
      travel: {
        tripID: "9647b7d9-4108-4f0a-821e-83cf3046d660",
      },
    },
    ...expensesProps,
  };
  createdResponse = await Expenses.create(request, 200);
  createdExpenseID = createdResponse.body.ID;
  await Expenses.submit(createdExpenseID, 200);
  request = {
    merchantName: "Arco 1",
    amount: 200,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    status: "readyToSubmit",
    isPersonal: true,
    isMileage: false,
    fields: {
      travel: {
        tripID: "75d28f55-17be-42a5-8352-4d7afa790d05",
        booking: {
          type: "airfare",
        },
      },
    },
    ...expensesProps,
  };
  await Expenses.create(request, 200);
  request = {
    merchantName: "Arco 2",
    amount: 300,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    status: "readyToSubmit",
    isPersonal: true,
    isMileage: false,
    fields: {
      travel: {
        tripID: "75d28f55-17be-42a5-8352-4d7afa790d05",
        booking: {
          type: "airfare",
        },
      },
    },
    ...expensesProps,
  };
  await Expenses.create(request, 200);
}

export async function setupRejectedAndApprovedExpenses(expensesProps = {}) {
  const spenderWithMongo = testUsers.spender;
  const fmWithMongo = testUsers.financeManager;

  mockCtx.user = spenderWithMongo;
  let request: any = {
    merchantName: "Hotel",
    amount: 100,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {},
    ...expensesProps,
  };
  let response = await Expenses.create(request, 200);
  let expenseID = response.body.ID;
  mockCtx.user = fmWithMongo;
  await Expenses.updateStatus(expenseID, "rejected", 200);
  mockCtx.user = spenderWithMongo;

  request = {
    merchantName: "Hotel 2",
    amount: 101,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {},
    ...expensesProps,
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  mockCtx.user = fmWithMongo;
  await Expenses.updateStatus(expenseID, "approved", 200);
  mockCtx.user = spenderWithMongo;

  request = {
    merchantName: "Hotel 3",
    amount: 103,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {},
    ...expensesProps,
  };

  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  mockCtx.user = fmWithMongo;
  await Expenses.updateStatus(expenseID, "rejected", 200);
  await Expenses.updateStatus(expenseID, "readyToPost", 200);
  mockCtx.user = spenderWithMongo;

  request = {
    merchantName: "Hotel 4",
    amount: 104,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
    isPersonal: true,
    isMileage: false,
    fields: {},
    ...expensesProps,
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  mockCtx.user = fmWithMongo;
  await Expenses.updateStatus(expenseID, "approved", 200);
  await Expenses.updateStatus(expenseID, "readyToPost", 200);
}

export function setup(...additionalSetup) {
  let FeatureTogglesStub;
  let FeatureTogglesTableStub;
  beforeAll(async () => {
    FeatureFlags.reset(Object.values<IUser>(testUsers));
    FeatureTogglesStub = vi
      .spyOn(FeatureTogglesV2, "getForOrg")
      .mockImplementation(() => Promise.resolve(FeatureFlags.getFeatureFlags()));
    FeatureTogglesTableStub = vi.spyOn(FeatureTogglesV2, "getTableName").mockImplementation(() => {
      return dynamoHelper.getTableName(FeatureTogglesV2.TABLE, ctx);
    });

    await setupBase();
    for (const setupFunc of additionalSetup) {
      await setupFunc();
    }
  }, 15000);
  afterAll(async () => {
    FeatureTogglesStub.mockRestore();
    FeatureTogglesTableStub.mockRestore();
    await teardown();
  });
}

export class Transactions {
  static notificationEventId = 1;

  static generateMiscFields(env: string, userID: string): { misc1: string; misc2: string } {
    const misc = `${env}:${userID}`;
    const misc1 = misc.slice(0, 15).toUpperCase();
    const misc2 = misc.slice(15).toUpperCase();
    return { misc1, misc2 };
  }

  // '2018-10-31' + '12:00:00' => '2022-11-17 14:00:19.032434'
  static dateTimeToComdataFormat(isoDate: string, isoTime: string): string {
    return `${isoDate} ${isoTime}`;
  }

  // 362W43V6U9|04HHTQ5LR8|625435|POST|P|2022-11-17|11:58:55|49296
  static idMatchNumberFromEvent(envelope: ICardTransactionEventEnvelope): string {
    const e: ICardTransactionElement = envelope.content;
    //const transactionId = `${e.card.token}|${e.idMatchNumber}|${e.approvalCode}|${e.type}`;
    //return transactionId;
    return e.idMatchNumber;
  }

  static createAuthorizationTransaction(options: {
    amountInPennies: number;
    isoDate: string;
    isoTime: string;
    mcc: string;
    spenderUserID: string;
    cardReferenceID?: string;
    currencyCode?: string;
    deviceType?: number;
    transferID?: string;
  }): ICardTransactionEventEnvelope {
    Transactions.notificationEventId++;

    const {
      isoDate,
      isoTime,
      mcc,
      amountInPennies,
      cardReferenceID,
      transferID,
      deviceType,
      currencyCode,
    } = options;

    const misc = Transactions.generateMiscFields(mockCtx.env, spender.ID);
    const timeStamp = Transactions.dateTimeToComdataFormat(isoDate, isoTime);
    const cardToken = cardReferenceID || Utils.newID();
    const amountAsDollars = Number(i2cMsg.penniesToDollarString(amountInPennies));

    return {
      env: "test",
      userID: testUserID,
      cardToken,
      contentType: "test-content-type",
      content: {
        bin: "12435",
        type: "AUTHORIZATION",
        approvalCode: 10000 + Transactions.notificationEventId,
        preAuthAmount: amountAsDollars,
        postControlNumber: 0,
        postedAmount: 0,
        idMatchNumber: transferID || `test-${Transactions.notificationEventId}`,
        reversalFlag: "N",
        transactionTime: timeStamp,
        authorizationTime: timeStamp,
        expirationDate: "2010-10-20",
        acquirerId: "test-acquirer-id",
        card: {
          employeeNumber: cardToken,
          token: cardToken,
          cardHolderFirstName: "test-card-fname",
          cardHolderLastName: "test-card-lname",
          cardLastFour: "0987",
          misc1: misc.misc1,
          misc2: misc.misc2,
          bin: "556305",
        },
        merchant: authorizationMerchant(mcc),
        transactionCurrency: currencyCode,
        pos: {
          acceptorId: "336715000292300",
          acceptLocation: "HARVARD BUS HBR.ORG    617-783-7500  MA",
          entryType: deviceType || 81,
          entryDescription: "ECOMMERCE",
        },
      },
      customer: {
        id: "YE5DC",
        name: "WSI",
        accountNumber: "B-835",
        accountName: "PIZZA SPECIALISTS, LL",
      },
    };
  }

  static createSettlementTransaction(options: {
    amountInPennies: number;
    isoDate: string;
    isoTime: string;
    mcc: string;
    spenderUserID: string;
    transactionID: number;
    cardReferenceID?: string;
    currencyCode?: string;
    transferID?: string;
  }): ICardTransactionEventEnvelope {
    Transactions.notificationEventId++;

    const {
      isoDate,
      isoTime,
      mcc,
      amountInPennies,
      transactionID,
      cardReferenceID,
      transferID,
      currencyCode,
    } = options;

    const misc = Transactions.generateMiscFields(mockCtx.env, spender.ID);
    const timeStamp = Transactions.dateTimeToComdataFormat(isoDate, isoTime);
    const cardToken = cardReferenceID || Utils.newID();
    const amountAsDollars = Number(i2cMsg.penniesToDollarString(amountInPennies));

    return {
      env: "test",
      userID: testUserID,
      cardToken,
      contentType: "test-content-type",
      content: {
        bin: "1235",
        type: "POST",
        approvalCode: transactionID,
        preAuthAmount: amountAsDollars,
        postControlNumber: transactionID,
        postedAmount: amountAsDollars,
        idMatchNumber: transferID || `test-${Transactions.notificationEventId}`,
        reversalFlag: "N",
        transactionTime: timeStamp,
        authorizationTime: timeStamp,
        expirationDate: "2010-10-20",
        acquirerId: "test-acquirer-id",
        card: {
          employeeNumber: cardToken,
          token: cardToken,
          cardHolderFirstName: "test-card-fname",
          cardHolderLastName: "test-card-lname",
          cardLastFour: "0987",
          misc1: misc.misc1,
          misc2: misc.misc2,
          bin: "556305",
        },
        merchant: settlementMerchant(mcc),
        transactionCurrency: currencyCode,
        pos: {
          acceptorId: "336715000292300",
          acceptLocation: "HARVARD BUS HBR.ORG    617-783-7500  MA",
          entryType: 81,
          entryDescription: "ECOMMERCE",
        },
      },
      customer: {
        id: "YE5DC",
        name: "WSI",
        accountNumber: "B-835",
        accountName: "PIZZA SPECIALISTS, LL",
      },
    };
  }

  static createDeclineTransaction({
    isoDate,
    isoTime,
    spender: transactionSpender,
    amountInPennies,
    cardReferenceID,
    transferID,
  }: {
    amountInPennies: number;
    isoDate: string;
    isoTime: string;
    spender: string;
    cardReferenceID?: string;
    transferID?: string;
  }): ICardTransactionEventEnvelope {
    Transactions.notificationEventId++;

    const misc = Transactions.generateMiscFields(mockCtx.env, transactionSpender);
    const timeStamp = Transactions.dateTimeToComdataFormat(isoDate, isoTime);
    const cardToken = cardReferenceID ?? Utils.newID();

    return {
      env: "test",
      userID: testUserID,
      cardToken,
      contentType: "test-content-type",
      content: {
        bin: "12435",
        type: "DECLINE",
        approvalCode: 798219,
        preAuthAmount: -amountInPennies,
        postControlNumber: 0,
        postedAmount: 0,
        declineCode: "54",
        declineMessage: "CARD IS NOT ACTIVE",
        //correctiveAction: "VERIFY CARD STATUS AND ACTIVATE CARD",
        idMatchNumber: transferID ?? `test-${Transactions.notificationEventId}`,
        reversalFlag: "N",
        transactionTime: timeStamp,
        authorizationTime: timeStamp,
        expirationDate: "2010-10-20",
        acquirerId: "test-acquirer-id",
        card: {
          employeeNumber: cardToken,
          token: cardToken,
          cardHolderFirstName: "test-card-fname",
          cardHolderLastName: "test-card-lname",
          cardLastFour: "0987",
          misc1: misc.misc1,
          misc2: misc.misc2,
          bin: "556305",
        },
        merchant: {
          mcc: "5942",
        },
        pos: {
          acceptorId: "336715000292300",
          acceptLocation: "HARVARD BUS HBR.ORG    617-783-7500  MA",
          entryType: 81,
          entryDescription: "ECOMMERCE",
        },
      },
      customer: {
        id: "YE5DC",
        name: "WSI",
        accountNumber: "B-835",
        accountName: "PIZZA SPECIALISTS, LL",
      },
    };
  }
}

export function expectUser(expense, user) {
  expect(expense.userID).to.equal(user.ID);
  expect(expense.userFullName).to.equal(`${user.firstName} ${user.lastName}`);
}

export function expectItemsSortedByPostedDateTime(items, oldestToNewest = true) {
  let lastDateTime = null;
  items.forEach((expense) => {
    if (lastDateTime) {
      if (oldestToNewest)
        expect(!expense.postedDateTime || expense.postedDateTime <= lastDateTime).to.be.true;
      else expect(!lastDateTime || expense.postedDateTime >= lastDateTime).to.be.true;
    }

    lastDateTime = expense.postedDateTime;
  });
}

export function expectItemsSortedByKey(items, key, oldestToNewest = true) {
  let lastItem = null;
  items.forEach((expense) => {
    const currentItem = _.get(expense, key);
    if (lastItem) {
      if (oldestToNewest) expect(currentItem <= lastItem).to.be.true;
      else expect(currentItem >= lastItem).to.be.true;
    }

    lastItem = currentItem;
  });
}

export function getExpenseLabelByKey(expense, key, value) {
  let label = null;

  if (expense.splits && expense.splits.length > 0) {
    const [firstItem] = expense.splits;
    // checking split has an ID (it's needed because cloud sometime decides that IDs are not important)
    if (firstItem.ID) {
      label = _.every(expense.splits, (item) => _.isEqual(_.get(item, key), _.get(firstItem, key)))
        ? _.get(firstItem, value)
        : "Multiple";
    }
  }

  return label ?? _.get(expense, value) ?? "Unassigned";
}

export function findExpenseInResponse(response, expenseID) {
  return _.find(response.body.items, (expense) => {
    return expense.ID === expenseID;
  });
}

export async function viewExpense(user, expenseID, currentCtx) {
  testLog("Checking if expense is returned when user asks for expenses...");

  currentCtx.user = user;
  const response = await Expenses.getAll({
    expectedStatusCode: 200,
  });
  const match = _.find(response.body.items, (item) => {
    return item.ID === expenseID;
  });
  return !!match;
}

export function testLog(text) {
  console.log();
  console.log(text);
  console.log();
}

export class EventBus {
  static async mockEvent({
    api: mockApi,
    entityType,
    eventType,
    orgID,
    data,
    changes = null,
  }: {
    api: LambdaApi;
    data: Record<string, any>;
    entityType: string;
    eventType: string;
    orgID: string;
    changes?: string[] | null;
  }): Promise<void> {
    if (data.orgID && data.orgID != orgID) {
      throw new Error("mock event data.orgID doesn't match provided orgID");
    }
    const attachEvent: any = {
      entityType,
      eventType,
      key: orgID,
      data,
    };
    if (changes) {
      attachEvent.changes = changes;
    }
    const topicArn = `arn:aws:sns:us-west-2:555555555555:eventbus-${entityType}-${eventType}-${process.env.TSID_ENVIRONMENT}`;
    await SNS.sendMessage({
      api: mockApi,
      message: attachEvent,
      eventSource: "aws:sns",
      arn: topicArn,
    });
  }

  static async receiveEvent(entityID?: string, event?: IDBEventItem) {
    await EventBus.receiveEventFromMongo(entityID, event);
  }

  static async receiveEventFromMongo(entityID?: string, event?: IDBEventItem) {
    if (entityID) {
      // To apply policy rules
      const updatedEvent = {
        entityType: "expense",
        eventType: "update",
        timeStamp: moment().utc().toISOString(),
        immediate: "expense",
        key: mockCtx.user.orgID,
        data: { ID: entityID },
      };
      await SNS.sendWebhookMessage(api, updatedEvent);
    } else if (event) {
      testLog(
        `Specific ${event.entityType}.${event.eventType} event received from the event bus for ID ${event.data.ID}...`,
      );
      await SNS.sendWebhookMessage(api, event);
    }
  }

  static async receiveAttachReceiptEvent(expenseID: string, orgID: string, currentCtx: IContext) {
    await this.receiveReceiptEvent({ expenseID, orgID, eventType: "attach", ctx: currentCtx });
  }

  static async receiveDetachReceiptEvent(expenseID: string, orgID: string, currentCtx: IContext) {
    await this.receiveReceiptEvent({ expenseID, orgID, eventType: "detach", ctx: currentCtx });
  }

  static async receiveDetachLastReceiptEvent(
    expenseID: string,
    orgID: string,
    currentCtx: IContext,
  ) {
    await this.receiveReceiptEvent({ expenseID, orgID, eventType: "detachlast", ctx: currentCtx });
  }

  static async receiveReceiptEvent({
    expenseID,
    orgID,
    eventType,
    ctx: currentCtx,
  }: {
    ctx: IContext;
    eventType: string;
    expenseID: string;
    orgID: string;
  }) {
    const attachEvent = {
      entityType: "receipt",
      eventType,
      key: orgID,
      data: {
        userID: currentCtx.user.ID,
        expenseID,
      },
    } as IDBEventItem;
    await SNS.sendWebhookMessage(api, attachEvent);
  }

  static async receiveReimbursementStatus({
    expenseID,
    orgID,
    userID,
    status,
  }: {
    expenseID: string;
    orgID: string;
    status: string;
    userID: string;
  }): Promise<void> {
    const event: IDBEventItem = {
      key: orgID,
      timeStamp: Time.now(),
      entityType: "reimbursement",
      eventType: "status",
      data: {
        expenseID,
        status,
        timestamp: Time.now(),
        userID,
      },
    };
    await SNS.sendWebhookMessage(api, event);
  }

  static async receiveReimbursementPaid(
    expenseID: string,
    orgID: string,
    userID: string,
  ): Promise<void> {
    const event: IDBEventItem = {
      key: orgID,
      timeStamp: Time.now(),
      entityType: "reimbursement",
      eventType: "status",
      data: {
        expenseID,
        status: "paid",
        timestamp: Time.now(),
        userID,
      },
    };
    await SNS.sendWebhookMessage(api, event);
  }

  static async receiveReimbursementScheduled(
    expenseID: string,
    orgID: string,
    scheduledPaymentDateTime = Time.now(),
  ): Promise<void> {
    const event: IDBEventItem = {
      key: orgID,
      timeStamp: Time.now(),
      entityType: "expense",
      eventType: "update",
      data: {
        ID: expenseID,
        fields: {
          reimbursement: {
            isOrgDirectPolicy: true,
            scheduledPaymentDateTime,
          },
        },
      },
    };
    testLog(`Send update event for expense ID ${expenseID}...`);
    await SNS.sendWebhookMessage(api, event);
  }

  static async receiveBookingEvent(
    orgID: string,
    eventType: "created" | "updated",
    data: Record<string, any>,
  ): Promise<void> {
    testLog(`Submit booking ${eventType} event for expense ID ${data.expenseID}...`);
    await EventBus.mockEvent({
      api,
      entityType: "booking",
      eventType,
      orgID,
      data,
    });
  }

  static async receiveLevel2DataMatchedEvent(orgID: string, data: IExpenseSummary): Promise<void> {
    testLog(`Submit level2datamatched event for expense ID ${data.ID}...`);
    await EventBus.mockEvent({
      api,
      entityType: "expense",
      eventType: "level2datamatched",
      orgID,
      data,
    });
  }

  static async receiveAuthorization({
    dateTime,
    mcc,
    amount,
    spenderUserID,
    cardReferenceID,
    transferID,
    deviceType,
    currencyCode,
  }: {
    amount: number;
    cardReferenceID: string;
    dateTime: string;
    mcc: string;
    spenderUserID: string;
    currencyCode?: string;
    deviceType?: number;
    transferID?: string;
  }) {
    testLog("Authorization event received from card processor...");

    const [date, time] = dateTime.split("T");

    const cardEvent = Transactions.createAuthorizationTransaction({
      isoDate: date!,
      isoTime: time!,
      spenderUserID,
      mcc,
      amountInPennies: amount,
      cardReferenceID,
      transferID,
      deviceType,
      currencyCode,
    });
    await SNS.sendWebhookMessage(api, cardEvent);
    return Transactions.idMatchNumberFromEvent(cardEvent);
  }

  static async receiveSettlement({
    dateTime,
    mcc,
    amountInPennies,
    spenderUserID,
    transactionID,
    cardReferenceID,
    transferID,
    currencyCode,
  }: {
    amountInPennies: number;
    dateTime: string;
    mcc: string;
    spenderUserID: string;
    transactionID: number;
    cardReferenceID?: string;
    currencyCode?: string;
    transferID?: string;
  }) {
    testLog("Settlement event received from card processor...");

    const [date, time] = dateTime.split("T");

    const settleEvent = Transactions.createSettlementTransaction({
      isoDate: date!,
      isoTime: time!,
      spenderUserID,
      mcc,
      amountInPennies,
      transactionID,
      cardReferenceID,
      transferID,
      currencyCode,
    });
    await SNS.sendWebhookMessage(api, settleEvent);
    return Transactions.idMatchNumberFromEvent(settleEvent);
  }
}

export class ExpenseForms {
  static async get({
    expenseTypeID,
    amount,
    isPersonal,
    expectedStatusCode,
    ismileage = "false",
    customfieldsdistance,
  }: {
    amount: number;
    expectedStatusCode: number;
    expenseTypeID: string;
    isPersonal: boolean;
    customfieldsdistance?: number;
    ismileage?: string;
  }) {
    testLog("Getting expense policy...");

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/policies/forms",
      queryParams: {
        expensetypeid: expenseTypeID,
        amount,
        personal: isPersonal,
        ismileage,
        customfieldsdistance,
      },
    };
    const response: any = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static findField(form, propertyName) {
    return _.find(form.fields, (field: any) => {
      return field.property === propertyName;
    });
  }

  static getFormField(form, propertyName) {
    return _.find(form.fields, (field) => {
      return field.property === propertyName;
    });
  }
}

export class ExpensePolicies {
  static async create(policy, expectedStatusCode) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/policies",
      body: policy,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode === 200) expect(response.body.ID).to.exist;
    return response;
  }

  static async delete(policyID, expectedStatusCode) {
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/policies/{policyID}",
      pathParams: { policyID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async createMapping({
    policyID,
    expenseTypeID,
    isPersonal,
    groupID,
    costCenterID,
    expectedStatusCode,
  }: {
    isPersonal: boolean;
    policyID: string;
    costCenterID?: string;
    expectedStatusCode?: number;
    expenseTypeID?: string;
    groupID?: string;
  }) {
    testLog("Mapping expense policy...");

    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/policies/mappings",
      body: {
        effectiveDateTime: Time.now(),
        isPersonal,
        policyID,
      },
    };

    if (costCenterID) request.body.costCenterID = costCenterID;
    if (expenseTypeID) request.body.expenseTypeID = expenseTypeID;
    if (groupID) request.body.groupID = groupID;

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async deleteMapping(mappingID, expectedStatusCode) {
    testLog("Deleting expense policy mapping...");

    const request: any = {
      httpMethod: "DELETE",
      url: "/v3.0/policies/mappings/{mappingID}",
      pathParams: { mappingID },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async executePolicyRules(orgID, expenseID, expectedStatusCode) {
    testLog("Executing policy rules...");

    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/policyrun",
      pathParams: { expenseID },
      queryParams: { orgid: orgID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async getAll(expectedStatusCode) {
    const request: any = { httpMethod: "GET", url: "/v3.0/policies" };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async getByID(policyID, expectedStatusCode) {
    testLog(`Getting expense policy ${policyID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies/{policyID}",
      pathParams: { policyID },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(policyID);
    }

    return response;
  }

  static async update(policyID, policy, expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/policies/{policyID}",
      pathParams: { policyID },
      body: policy,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.body?.errorMessage) {
      return response;
    }
  }
}

export class Purposes {
  static async getByUserID(userID: string, returnObjects: boolean, expectedStatusCode: number) {
    testLog(`Getting purposes for user ${userID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/purposes",
      queryParams: { userid: userID, returnobjects: String(returnObjects) },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async remove({
    userID,
    fieldID,
    listItemID,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    fieldID: string;
    listItemID: string;
    userID: string;
  }) {
    testLog(`Removing purpose ${listItemID} from user ${userID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/purposes",
      queryParams: { userid: userID, fieldid: fieldID, listitemid: listItemID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }
}

export class Expenses {
  static async addComment({
    expenseID,
    comment,
    expectedStatusCode,
    queryParams,
  }: {
    comment: string;
    expectedStatusCode: number;
    expenseID: string;
    queryParams?: Record<string, string>;
  }) {
    testLog("Adding comment to expense...");

    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/comments",
      pathParams: { expenseID },
      body: {
        comment,
      },
      queryParams,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 204) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async approve(expenseID, expectedStatusCode) {
    testLog(`Approving expense ${expenseID}...`);
    return await Expenses.updateStatus(expenseID, "approved", expectedStatusCode);
  }

  static async approveAsRole(expenseID, prioritizeRole, expectedStatusCode) {
    testLog(`Approving expense ${expenseID} as ${prioritizeRole}...`);
    return await Expenses.updateStatusAsRole({
      expenseID,
      status: "approved",
      prioritizeRole,
      expectedStatusCode,
    });
  }

  static async create(expense, expectedStatusCode) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0",
      body: expense,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
      await EventBus.receiveEvent(response.body.ID);
    }

    return response;
  }

  static async delete(expenseID: string, expectedStatusCode: number) {
    testLog("Delete expense...");

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
  }

  static async expenseHasPostedDate(transactionID, expectedStatusCode) {
    testLog(`Getting expense for transaction ID ${transactionID}...`);

    const request: any = { httpMethod: "GET", url: "/v3.0" };
    request.queryParams = { transactionid: transactionID };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body.items.length).to.equal(1);
      expect(response.body.items[0].postedDateTime).to.exist;
    }
    return response;
  }

  static async getAll({
    expectedStatusCode,
    includeParentsOfSplits,
  }: {
    expectedStatusCode: number;
    includeParentsOfSplits?: boolean;
  }) {
    testLog("Getting all expenses...");

    const request = includeParentsOfSplits
      ? {
          httpMethod: "GET",
          url: "/v3.0",
          queryParams: { splitparent: includeParentsOfSplits, limit: 100 },
        }
      : {
          httpMethod: "GET",
          url: "/v3.0",
          queryParams: { limit: 100 },
        };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) Expect.paginatedResponse(response);
    return response;
  }

  static async getByID(expenseID, expectedStatusCode, expectedExpenseStatus?) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(expenseID);

      if (expectedExpenseStatus) expect(response.body.status).to.equal(expectedExpenseStatus);
    }

    return response;
  }

  static async getByStatus(status) {
    testLog(`Getting expenses with status ${status}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { status },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    const expenses = response.body.items;
    const requestedStatusCodes = status.split(",");

    expenses.forEach((expense) => {
      expect(requestedStatusCodes).to.include(expense.status);
    });

    return response;
  }

  static async getByTransactionID(transactionID, expectedStatusCode, expectedExpenseStatus?) {
    const request: any = { httpMethod: "GET", url: "/v3.0" };
    request.queryParams = { transactionid: transactionID };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body.items.length).to.equal(1);
      if (expectedExpenseStatus)
        expect(response.body.items[0].status).to.equal(expectedExpenseStatus);
    }
    return response;
  }

  static async getExpenses(queryParams: any) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams,
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    return response;
  }

  static async getMine(status?: string, limit?) {
    testLog(`Getting expenses with status ${status}...`);

    const request: any = { httpMethod: "GET", url: "/v3.0/me" };
    request.queryParams = {};
    if (status) request.queryParams.status = status;
    if (limit) request.queryParams.limit = limit;

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    if (status) {
      const expenses = response.body.items;
      const requestedStatusCodes = status.split(",");

      expenses.forEach((expense) => {
        expect(requestedStatusCodes).to.include(expense.status);
      });
    }

    return response;
  }

  static async getNextExpenseIDs(body: NextExpenseIDsRequestParams) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/nextexpenseids",
      body,
    };

    const response = await callAPI(request);
    Expect.arrayResponse<{ ID: string }>(response);

    return response;
  }

  static async getExpensesByView(viewName: ViewName) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/view/{viewName}",
      pathParams: { viewName },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    return response;
  }

  static async getExpensesByViewAndQuery(viewName: ViewName, queryParams: Record<string, unknown>) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/view/{viewName}",
      pathParams: { viewName },
      queryParams,
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    return response;
  }

  static async reject(expenseID, expectedStatusCode) {
    testLog(`Rejecting expense ${expenseID}...`);
    return await Expenses.updateStatus(expenseID, "rejected", expectedStatusCode);
  }

  static async archive(expenseID, expectedStatusCode) {
    testLog(`Archiving expense ${expenseID}...`);
    return await Expenses.updateStatus(expenseID, "readyToPost", expectedStatusCode);
  }

  static async unarchive(expenseID, expectedStatusCode) {
    testLog(`Unarchiving expense ${expenseID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/unarchive",
      pathParams: { expenseID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async unsubmit(expenseID, expectedStatusCode) {
    testLog(`Sending back expense ${expenseID}...`);
    return await Expenses.updateStatus(expenseID, "unsubmitted", expectedStatusCode);
  }

  static async setApprovers(expenseID: string, currentCtx) {
    const response = await Expenses.getByID(expenseID, 200, "submitted");
    const expense = response.body;
    expense.orgID = currentCtx.user.orgID;
    const updates: Partial<IExpense> = {
      ID: expenseID,
      approvers: [
        {
          userID: testUsers.approver1.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
      currentApprover: {
        user: {
          name: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };
    await RepositoryProvider.getInstance(currentCtx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });
    await EventBus.receiveEvent(expenseID);
  }

  static async setApprover({
    expenseID,
    user,
    costCenter,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    expenseID: string;
    costCenter?: ICostCenter;
    user?: IUser;
  }) {
    testLog(`Setting approver for expense ${expenseID}...`);

    const request: any = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/approver",
      pathParams: { expenseID },
      body: {},
    };

    if (user) request.body.userID = user.ID;
    if (costCenter) request.body.costCenterID = costCenter.ID;

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(
      expectedStatusCode,
      `setApprover got ${response.statusCode}: ${response.body}`,
    );

    await EventBus.receiveEvent(expenseID);
    return response;
  }

  static async spendKPI({
    viewID,
    filter,
    prioritizeRole,
    approvalStatus,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    filter: string;
    viewID: string;
    approvalStatus?: string;
    prioritizeRole?: string;
  }) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/spendkpi",
      queryParams: {
        viewID,
        filter,
        prioritizerole: prioritizeRole,
        approvalstatus: approvalStatus,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode, `Something went wrong here: ${JSON.stringify(response)}`).to.equal(
      expectedStatusCode,
    );
    return response;
  }

  static async submit(expenseID, expectedStatusCode) {
    return await Expenses.updateStatus(expenseID, "submitted", expectedStatusCode);
  }

  static async update(expenseID, requestBody, expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID },
      body: requestBody,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async updateV2({
    expenseID,
    splitID,
    requestBody,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    expenseID: string;
    requestBody: Record<string, any>;
    splitID: string;
  }) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/splits/{splitID}",
      pathParams: { expenseID, splitID },
      body: requestBody,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static getAttendees(currentCtx: IContext) {
    const request = { httpMethod: "GET", url: "/v3.0/attendees" };
    return UnitTestRequest.callAPI(api, request, currentCtx);
  }

  static async createSplit(expenseID, requestBody, expectedStatusCode) {
    testLog(`Create expense ${expenseID} split...`);
    const request = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/splits",
      pathParams: { expenseID },
      body: requestBody,
    };
    const context = _.clone(mockCtx);
    if (context.user.hasToggle("forms.splits.forex")) {
      // @ts-expect-error TS18048
      const index = context.user.toggles.indexOf("forms.splits.forex");
      // @ts-expect-error TS18048
      if (index > -1) context.user.toggles.splice(index, 1);
    }
    const response = await UnitTestRequest.callAPI(api, request, context);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async removeCustomField(orgID, fieldProperty, expectedStatusCode) {
    testLog(`Remove custom field ${fieldProperty} from expenses for org ${orgID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/fields",
      queryParams: { orgid: orgID },
      body: { fieldProperty },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(expectedStatusCode);
  }

  static async updateStatus(expenseID, status, expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/status",
      pathParams: { expenseID },
      body: {
        status,
      },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async updateStatusAsRole({
    expenseID,
    status,
    prioritizeRole,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    expenseID: string;
    prioritizeRole: string;
    status: string;
  }) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/status",
      pathParams: { expenseID },
      queryParams: { prioritizerole: prioritizeRole },
      body: {
        status,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async sendBackExpense(expenseID, expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/sendback",
      pathParams: { expenseID },
      body: {
        comment: "Sendback unit test",
      },
    };

    const response = await callAPI(request);
    if (response.statusCode != expectedStatusCode) {
      testLog(JSON.stringify(response, null, 2));
    }
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async getReimbursementExpensesByOrgID({
    orgID,
    expectedStatusCode,
    targetDateTime = new Date().toISOString(),
    status,
    userID,
  }: {
    expectedStatusCode: number;
    orgID: string;
    status?: string;
    targetDateTime?: string;
    userID?: string;
  }) {
    testLog(`Getting reimbursement expenses for org ${orgID}...`);

    const queryParams: Record<string, string> = { targetdatetime: targetDateTime };

    if (status) queryParams.status = status;
    if (userID) queryParams.userID = userID;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/reimbursement/{orgID}",
      pathParams: { orgID },
      queryParams,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }
}

export class ExpenseTypes {
  static allExpenseTypes: IExpenseType[] = [];

  static async markAsDeleted(expenseTypeID, expectedStatusCode) {
    testLog(`Deleting expense type ${expenseTypeID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/expensetypes/{expenseTypeID}",
      pathParams: { expenseTypeID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static find(name: string): IExpenseType {
    // @ts-expect-error TS2322
    return _.find(ExpenseTypes.allExpenseTypes, (expenseType: any) => {
      return expenseType.name === name;
    });
  }

  static async getAll(expectedStatusCode, options = {}) {
    testLog("Getting all expense types...");

    const response = await UnitTestRequest.callAPI(
      api,
      { httpMethod: "GET", url: "/v3.0/expensetypes", ...options },
      mockCtx,
    );
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode === 200) ExpenseTypes.allExpenseTypes = response.body;
    return response;
  }

  static async getByID(expenseTypeID, expectedStatusCode) {
    testLog(`Getting expense type ${expenseTypeID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/expensetypes/{expenseTypeID}",
      pathParams: { expenseTypeID },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async setVersion(orgID, version, expenseTypes?) {
    if (version < 1 || version > 2) throw new Error("Version can only be 1 or 2.");

    const tableName = "ExpenseTypes";

    mockCtx.logger.verbose(`Setting expense type mapping to v${version}.`);

    if (version === 1) {
      await getDBClient(mockCtx).write({
        tableName,
        keyToDelete: { orgID },
      });
    } else {
      const item = { orgID, data: { version: 2, expenseTypes: [] } };
      if (expenseTypes) item.data.expenseTypes = expenseTypes;
      await getDBClient(mockCtx).write({
        tableName,
        itemToPut: item,
      });
    }
  }
}

export class Receipts {
  static async simulateUpload(expenseID: string, orgID: string, currentCtx: IContext) {
    testLog(`Simulating uploading receipt for expense ${expenseID}...`);

    await EventBus.receiveAttachReceiptEvent(expenseID, orgID, currentCtx);
    await EventBus.receiveEvent(expenseID);
  }
}

export class Splits {
  static async create(expenseID, body, expectedStatusCode) {
    testLog(`Creating split on expense ${expenseID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/splits",
      pathParams: {
        expenseID,
      },
      body,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async update({
    expenseID,
    splitID,
    body,
    expectedStatusCode,
  }: {
    body: Record<string, any>;
    expectedStatusCode: number;
    expenseID: string;
    splitID: string;
  }) {
    testLog(`Updating split ${splitID} on expense ${expenseID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{expenseID}/splits/{splitID}",
      pathParams: {
        expenseID,
        splitID,
      },
      body,
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }

  static async delete(expenseID, splitID, expectedStatusCode) {
    testLog(`Deleting split ${splitID} on expense ${expenseID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/{expenseID}/splits/{splitID}",
      pathParams: {
        expenseID,
        splitID,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      await EventBus.receiveEvent(expenseID);
    }
    return response;
  }
}

export class ExpenseSeeder {
  static createBody({
    ID,
    idMatchNumber,
    cardToken,
    approvalCode,
    transactionType = "Posted",
    reversalFlag = "N",
    date,
    time,
    amount,
    expenseTypeID,
    merchantName,
    purpose,
    fields,
    splits = [],
    type = 3,
  }: any) {
    return {
      ID: ID || Utils.newID(),
      amount,
      dateTime: `${date}T${time}`,
      expenseTypeID,
      merchantName,
      purpose,
      isTransactionSettled: transactionType === "Posted",
      transactionID: idMatchNumber,
      relatedTransactions: [
        {
          amount,
          id: `${idMatchNumber}|${cardToken}|${approvalCode}|${transactionType}|${reversalFlag}|${date}|${time}|${amount}`,
          type,
          responseCode: "00",
        },
      ],
      fields,
      splits,
    };
  }

  static createLevel2({
    expenseID,
    cardToken,
    last4 = "9856",
    idMatchNumber,
    approvalCode,
    date,
    time,
    crossBorderFee,
    exchangeRate,
    postedAmount,
    foreignAmount,
    foreignCurrencyCode = "EUR",
    billingCurrencyCode = "USD",
  }: any): IExpenseSummary {
    return {
      ID: expenseID,
      orgID: mockCtx.user.orgID,
      cardToken,
      last4,
      controlNumber: 1234,
      idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode,
      transactionDateTime: `${date} ${time}`,
      postedDateTime: `${date} ${time}`,
      type: "Debit",
      product: [],
      level2Data: {
        forex: [
          {
            foreignCurrencyCode,
            billingCurrencyCode,
            crossBorderFee,
            exchangeRate,
            postedAmount,
            foreignAmount,
          },
        ],
      },
    };
  }

  static currencyField(amountRaw: number, amountTotal: number | null = null, name: string) {
    return {
      amountRaw,
      amountTotal,
      name,
    };
  }

  static forexField(originatingCurrency, billingCurrency, exchangeRate) {
    return {
      fields: {
        forex: {
          originatingCurrency,
          billingCurrency,
          exchangeRate,
        },
      },
    };
  }
}

export async function setupExpensesForApprovals() {
  const expenseType1 = {
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
  };
  const expenseType2 = {
    // @ts-expect-error TS18047
    expenseTypeID: testET.diningExpenseType.ID,
  };
  costType1 = {
    costCenterID: engineeringCC.ID,
  };
  costType2 = {
    costCenterID: companyCCID,
  };
  purpose1 = {
    purpose: "Purpose 1",
  };
  purpose2 = {
    purpose: "Purpose 2",
  };

  expenseBaseFields = {
    merchantName: "Arco",
    dateTime: Time.now(),
    amount: 15000,
  };

  // Create expenses
  mockCtx.user = testUsers.spender;
  let request: any = {
    merchantName: "Arco",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.now(),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  let updateRequest: any = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType1,
        ...purpose1,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
      },
    ],
  };
  let response = await Expenses.create(request, 200);
  let expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  mockCtx.user = testUsers.financeManager;
  await Expenses.setApprovers(expenseID, mockCtx);
  await Expenses.update(expenseID, updateRequest, 200);

  mockCtx.user = testUsers.spender;
  request = {
    isOOP: true,
    merchantName: "Arco_1",
    amount: 99000,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "Expense purpose 1",
    isTransactionSettled: true,
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  mockCtx.user = testUsers.financeManager;
  await Expenses.setApprovers(expenseID, mockCtx);

  mockCtx.user = testUsers.spender;
  request = {
    merchantName: "Test",
    amount: 100000,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 2)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isMileage: true,
    fields: {
      mileage: {
        distance: 50,
      },
    },
    isTransactionSettled: true,
  };
  updateRequest = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType1,
        ...purpose1,
      },
    ],
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  mockCtx.user = testUsers.financeManager;
  await Expenses.update(expenseID, updateRequest, 200);
  await Expenses.setApprovers(expenseID, mockCtx);

  mockCtx.user = testUsers.spender;
  request = {
    merchantName: "Arco_2",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 3)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  updateRequest = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType1,
        ...costType1,
        ...purpose1,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
      },
    ],
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  mockCtx.user = testUsers.financeManager;
  await Expenses.update(expenseID, updateRequest, 200);
  await Expenses.setApprovers(expenseID, mockCtx);

  mockCtx.user = testUsers.spender;
  request = {
    merchantName: "Arco_3",
    amount: 99,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 4)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "💻",
    isTransactionSettled: true,
  };
  updateRequest = {
    splits: [
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
      },
      {
        ID: Utils.newID(),
        ...expenseBaseFields,
        ...expenseType2,
        ...costType2,
        ...purpose2,
      },
    ],
  };
  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);
  mockCtx.user = testUsers.financeManager;
  await Expenses.update(expenseID, updateRequest, 200);
  await Expenses.setApprovers(expenseID, mockCtx);
  mockCtx.user = testUsers.approver1;
  await Expenses.approve(expenseID, 200);

  mockCtx.user = testUsers.spender;
  request = {
    isOOP: true,
    merchantName: "Arco_4",
    amount: 990,
    dateTime: Time.now(),
    postedDateTime: Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60 * 5)),
    // @ts-expect-error TS18047
    expenseTypeID: testET.fuelExpenseType.ID,
    purpose: "Expense purpose 4",
    isMileage: true,
    fields: {
      mileage: {
        distance: 100,
      },
    },
    isTransactionSettled: true,
  };

  response = await Expenses.create(request, 200);
  expenseID = response.body.ID;
  await Expenses.submit(expenseID, 200);

  mockCtx.user = testUsers.financeManager;
  await Expenses.setApprovers(expenseID, mockCtx);
  mockCtx.user = testUsers.approver1;
  await Expenses.approve(expenseID, 200);
}

export function setOrgDirectReimbursablePolicy(isDirectReimbursableEnabled) {
  Organizations.updateOrg(isDirectReimbursableEnabled);
}
export function enableReimbursementFeatureFlag(isEnabled, user) {
  if (isEnabled) {
    FeatureFlags.injectFeatureFlags(["expenses.reimbursement.direct"], user);
  } else {
    FeatureFlags.withdrawFeatureFlags(["expenses.reimbursement.direct"], user);
  }
}

export { default as rawEvents } from "./events.json";
