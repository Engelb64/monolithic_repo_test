import _ from "lodash";

import type { IExpense, IOrganization, IParentExpense, ISplit } from "@core/center-sdk";
import {
  Time,
  Utils,
  type IIntergrationInfo,
  type IUser,
  type IUserReference,
  type RoleCode,
} from "@core/common";
import { PaymentType } from "@core/rule-builder";
import { ApiResponse } from "@core/service";
import { Mocks } from "@core/test-utils";

import type { IEvaluatedRuleListItem } from "../rules";
import { allFields } from "./fields";

export class MockServiceRequest extends Mocks.ServiceRequest {
  send(): Promise<unknown> {
    switch (this.resourcePath) {
      case "/v3.0/{userID}": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID as string);
        return user ? Promise.resolve(user) : Promise.reject(ApiResponse.notFound());
      }
      case "/v3.0/{userID}/private": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID as string);
        return user ? Promise.resolve(user) : Promise.reject(ApiResponse.notFound());
      }
      case "/v3.0/batch/private": {
        const { userIDs } = this.body;
        const users = Users.getByIDs(userIDs as string[]);

        return userIDs ? Promise.resolve(users) : Promise.reject(ApiResponse.notFound());
      }
      case "/v3.0": {
        // GET or POST?
        if (this.httpMethod == "GET") {
          if (this.lambdaFunctionName.includes("users")) {
            return Promise.resolve({ items: Users.allUsers });
          } else if (this.lambdaFunctionName.includes("expenses")) {
            return Promise.resolve({ items: [] });
          }
        }
        throw new Error(
          `endpoint ${this.lambdaFunctionName} not handled - update MockServiceRequest`,
        );
      }
      case "/v3.0/private": {
        // GET or POST?
        if (this.httpMethod == "GET") {
          if (this.lambdaFunctionName.includes("users")) {
            return Promise.resolve(Users.allUsers);
          }
          if (this.lambdaFunctionName.includes("costcenters")) {
            const ccValues = [
              { ID: "cc1", name: "cc1" },
              { ID: "cc2", name: "cc2" },
            ];
            return Promise.resolve(ccValues);
          }
        }
        throw new Error(
          `endpoint ${this.lambdaFunctionName} not handled - update MockServiceRequest`,
        );
      }
      case "/v3.0/bulk": {
        return Promise.resolve(ApiResponse.noContent());
      }
      case "/v3.0/fields": {
        const allExpenseFields = Forms.getExpenseFields();

        const { filter } = this.queryParams;
        if (!_.isNil(filter) && !_.isEmpty(filter) && filter.includes("useMultiSetMap[eq]:true")) {
          // filter mapping configuration fields only
          const mappingConfigurationFields = allExpenseFields.filter(
            ({ useMultiSetMap }) => useMultiSetMap,
          );
          return Promise.resolve(mappingConfigurationFields);
        }
        return Promise.resolve(allExpenseFields);
      }
      case "/v3.0/ruleitems/evaluation": {
        const bodyRuleItems = this.body.ruleItems;

        const ruleItems = Forms.getEvaluateRuleItems(bodyRuleItems);
        return Promise.resolve(ruleItems);
      }
      case "/v3.0/values/{listItemID}": {
        const { listItemID } = this.pathParams;
        const listItem = Forms.getListItemByItemID(listItemID);
        return Promise.resolve(listItem);
      }
      case "/v3.0/values": {
        const listItems = {
          items: [
            { ID: "fieldItem1", name: "fieldItem1" },
            { ID: "fieldItem2", name: "fieldItem2" },
          ],
          pagination: { offset: null },
        };
        return Promise.resolve(listItems);
      }
      case "/v3.0/values/search": {
        const searchParams = this.body;
        const listItems = Forms.searchListItems(searchParams);
        return Promise.resolve(listItems);
      }
      case "/v3.0/search/{orgID}/private": {
        return Promise.resolve([]);
      }
      case "/v3.0/{organizationID}": {
        const orgID = this.pathParams.organizationID;
        const org = Organizations.getByID(orgID as string);
        return Promise.resolve(org);
      }
      default: {
        return Promise.reject(new Error(`Mock API not implemented for ${this.resourcePath}.`));
      }
    }
  }
}

export class Users {
  static allUsers: IUser[] = [];

  static create({
    lastName,
    firstName,
    roles,
    costCenterIDs,
    cards,
    emailAddress,
    defaultApprover,
    ID,
    integrationInfo,
    travelArrangerOf,
  }: {
    cards: IUser["cards"];
    costCenterIDs: string[];
    firstName: string;
    lastName: string;
    roles: RoleCode[];
    ID?: string | null;
    defaultApprover?: unknown;
    emailAddress?: string;
    integrationInfo?: IIntergrationInfo | null;
    travelArrangerOf?: { ID: string }[];
  }): IUser {
    // This is missing many properties compared to IUser, but has enough for tests to pass
    const spender = {
      ID: ID || Utils.newID(),
      orgID: "MOCK_ORG",
      lastName,
      firstName,
      fullName: `${firstName} ${lastName}`,
      emailAddress,
      loginID: emailAddress?.toLowerCase(),
      costCenterIDs,
      roles,
      cards,
      toggles: [],
      hasToggle: (t: string) => _.includes(spender.toggles, t),
    } as unknown as IUser;

    if (defaultApprover) {
      spender.defaultApprover = defaultApprover;
    }

    if (integrationInfo) {
      spender.integrationInfo = integrationInfo;
    }

    if (travelArrangerOf) {
      spender.travelArrangerOf = travelArrangerOf as unknown as IUserReference[];
    }

    Users.allUsers.push(spender);

    return spender;
  }

  static getByID(userID: string) {
    return _.find(Users.allUsers, (user) => {
      return user.ID === userID;
    });
  }

  static getByIDs(userIDs: string[]) {
    return _.filter(Users.allUsers, (user) => userIDs.includes(user.ID));
  }

  // static getAllIDs() {
  //   return ["valid-user-id-1", "valid-user-id-2", "valid-user-id-3", "valid-user-id-4"];
  // }
}

export class Expenses {
  static create(orgID: string, user?: IUser): IExpense {
    const defaultUser = {
      ID: "5c2f9efce8d4b10e77e2f5b1",
      userFullName: "Web Spender Five",
    };
    return {
      events: [],
      receiptAffidavit: {
        receiptAffidavitAvailable: false,
      },
      dateTime: Time.now(),
      isApproved: false,
      hasReceipts: false,
      status: "pendingSettlement",
      requiresAttention: true,
      transactionID: "460035045716763",
      isPersonal: false,
      // policyID: "988c39a2-81e7-4e40-be03-650f3c5299b4",
      isOOP: false,
      isMileage: false,
      isTransactionSettled: false,
      orgID,
      expenseTypeID: "ffff58f4-d35d-48e4-b103-fea2f990a903",
      splits: [],
      ID: Utils.newID(),
      relatedTransactions: [
        {
          type: 0,
          amount: 209,
          id: "1061918",
        },
      ],
      // @ts-expect-error TS2322
      flags: null,
      hasSplits: false,
      merchant: {
        name: "CENTER ID",
        categoryCode: "5734",
        ID: "20d1b5b1-cd90-460d-85b4-8f67d6f72b75",
        rawName: "CENTER ID                BELLEVUE     WA",
      },
      attendees: null,
      costCenterID: "88a4b4db-21eb-44e1-bc5c-01c723684eee",
      userID: user ? user.ID : defaultUser.ID,
      userFullName: user ? `${user.firstName} ${user.lastName}` : defaultUser.userFullName,
      // @ts-expect-error TS2322
      postedDateTime: null,
      amount: 209,
      isASplit: false,
      currencyCode: "USD",
      lastEventTimeStamp: "2020-02-04T01:16:58.596Z",
      approvals: [],
      costCenterName: "Spike",
      expenseTypeName: "Office Supplies",
      currentApprover: {
        user: {
          ID: "5c2f9f11f7c9b913e7830081",
          name: "SP 06 EA",
        },
      },
      paymentType: PaymentType.Card,
    };
  }

  static createWithSplits({
    orgID,
    split1,
    split2,
    user,
  }: {
    orgID: string;
    split1?: Partial<ISplit>;
    split2?: Partial<ISplit>;
    user?: IUser;
  }): IParentExpense {
    const expense = Expenses.create(orgID, user) as IParentExpense;

    return {
      ...expense,
      hasSplits: true,
      amount: 101,
      splits: [
        {
          ...(Expenses.create(orgID, user) as ISplit),
          isASplit: true,
          amount: 50,
          ...split1,
        },
        {
          ...(Expenses.create(orgID, user) as ISplit),
          isASplit: true,
          amount: 51,
          ...split2,
        },
      ],
    };
  }
}

export class Forms {
  static getEvaluateRuleItems(ruleItems: IEvaluatedRuleListItem[]) {
    const updateRuleItems = ruleItems.map((ruleItem) => {
      const evaluatedConditions = {};
      for (const key in ruleItem.conditions) {
        evaluatedConditions[key] = _.isArray(ruleItem.conditions[key])
          ? ruleItem.conditions[key]!.map((item) => ({ ID: item, name: item }))
          : ruleItem.conditions[key];
      }
      const evaluatedSet = {};
      for (const key in ruleItem.set) {
        evaluatedSet[key] = { ID: ruleItem.set[key], name: ruleItem.set[key] };
      }
      return { ...ruleItem, conditions: evaluatedConditions, set: evaluatedSet };
    });
    return updateRuleItems;
  }

  static getListItemByItemID(listItemID: string) {
    return { ID: listItemID, name: listItemID };
  }

  static getExpenseFields() {
    return allFields;
  }

  static searchListItems(searchParams: Record<string, unknown>[]) {
    const res = [];
    searchParams.forEach((item) => {
      res.push(
        // @ts-expect-error TS2345

        ...item.listItems.map((id: string) => ({
          fieldProperty: item.property,
          name: id.replace("{ID}", "{NAME}"),
          ID: id.replace("{NAME}", "{ID}"),
        })),
      );
    });
    return res;
  }
}

export class Organizations {
  static allOrgs: IOrganization[] = [];
  static create(name: string): IOrganization {
    const org: IOrganization = {
      ID: Utils.newID(),
      name,
      cardPrograms: [],
      currencyCode: "USD",
      fiscalYearStartDate: "2022-01-01",
      createdOn: new Date().toISOString(),
      kycAMLComplete: true,
      timeZone: "CTS",
      shippingAddress: {
        address1: "100 NE Any St",
        city: "Seattle",
        state: "WA",
        postalCode: "98012",
        country: "USA",
      },
    };
    Organizations.allOrgs.push(org);
    return org;
  }

  static getByID(ID: string): IOrganization {
    const org = Organizations.allOrgs.find((o) => o.ID === ID);
    // @ts-expect-error TS2322
    return org;
  }
}
