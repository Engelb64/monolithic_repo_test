import { createHmac } from "crypto";
import type * as dwolla from "dwolla-v2";
import _ from "lodash";

import type { IDwollaFields, IOrganization, IParentExpense } from "@core/center-sdk";
import {
  ApiResponse,
  Time,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IDwollaIntegretion,
  type IUser,
  type RoleCode,
} from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance, type IDatabaseCreate } from "@core/mongo";
import { Mocks } from "@core/test-utils";

import { dwollaTransferCollection } from "../schema";
import type {
  ICustomer,
  IDwollaTransfer,
  IDwollaWebhookEvent,
  IFundingSourceItem,
  IHalLinks,
  IUserDetails,
  TDwollaEvent,
  Transfer,
} from "../types";
import { mockOrganization } from "./mocks";

export type TDwollaCredentials = {
  org: { ID: string; customerID: string };
  spender: { ID: string; customerID: string };
};

export class MongoTest {
  public static async createMongoInstance(ctx, schemas = [dwollaTransferCollection]) {
    const dbName = "Center";
    if (!(await MongoInstance.databaseExists(ctx, dbName))) {
      const params: IDatabaseCreate = {
        name: dbName,
        collections: [...schemas],
      };
      console.info(`Trying to create database ${dbName}`);
      return MongoInstance.createDatabase(ctx, params, false);
    }
    console.info(`Database ${dbName} already exists`);

    const mongo = new MongoInstance(ctx, dbName);

    for (const schema of schemas) {
      if (await mongo.collectionExists(schema.name)) {
        console.info(`Trying to delete collection ${schema.name}`);
        await mongo.dropCollection(schema.name);
      }
      await mongo.createCollection(schema, false);
    }
    return mongo.getDb();
  }

  public static async setupMongo(ctx: IContext) {
    //Create Expense instance
    await MongoTest.createMongoInstance(ctx);
  }
}
// TODO: This should be exported by cid-common
type IFundingSource = {
  accountName: string;
  accountType: string;
  bankName: string;
  id: string;
  isVerified: boolean;
  uses: "REIMBURSEMENTS" | null;
};

export class MockServiceRequest extends Mocks.ServiceRequest {
  static sentParams: any[] = [];

  static reset() {
    this.sentParams = [];
  }

  send(): Promise<any> {
    MockServiceRequest.sentParams.push({
      forPath: this.resourcePath,
      queryParams: this.queryParams,
    });

    switch (this.resourcePath) {
      case "/v3.0": {
        return Promise.resolve(fake.expenses.expense());
      }
      case "/v3.0/reimbursement/{orgID}": {
        return Promise.resolve(prepareExpenseFinderMock());
      }
      case "/v3.0/{organizationID}": {
        return Promise.resolve(mockOrganization);
      }
      case "/v3.0/{userID}/private": {
        const user = users[this.pathParams.userID];
        if (!user) {
          return Promise.resolve(ApiResponse.notFound());
        }
        return Promise.resolve(user);
      }
      case "/v3.0/{expenseID}/sendback": {
        const expenseId = this.pathParams.expenseID;
        updateExpenseById(expenseId, { status: "readyToSubmit" });
        return Promise.resolve();
      }
    }
    return Promise.reject("unhandled MockServiceRequest");
  }
}

export function testLog(message) {
  const text = typeof message === "string" ? message : JSON.stringify(message, null, 2);
  console.log();
  console.log(text);
  console.log();
}

export async function delay(ms: number) {
  return await new Promise((resolve) => setTimeout(resolve, ms));
}

// eslint-disable-next-line max-params
export async function withRetry(
  cb: () => Promise<any>,
  maxRetryCount = 0,
  path: string,
  expectedResult: any,
  msDelayAfterCompleted = 0,
): Promise<any> {
  const response = await cb();
  const result = _.get(response, path);
  if (maxRetryCount <= 0 || _.isEqual(result, expectedResult)) {
    if (msDelayAfterCompleted) {
      await delay(msDelayAfterCompleted);
    }
    return result;
  }
  await delay(2000);
  return await withRetry(cb, maxRetryCount - 1, path, expectedResult);
}

// eslint-disable-next-line max-params
export function createWebhookBody(
  orgID: string,
  userID: string,
  customerID: string,
  dwollaTransferID: string,
  mongoTransferID: string,
  topic: string,
) {
  const webhookID = Utils.newID();
  return {
    _links: {
      account: {
        href: "https://api-sandbox.dwolla.com/accounts/2892e33e-e19e-4c00-a503-15614cc2eab3",
      },
      customer: {
        href: `https://api-sandbox.dwolla.com/customers/${customerID}`,
      },
      resource: {
        href: `https://api-sandbox.dwolla.com/transfers/${dwollaTransferID}`,
      },
      self: {
        href: `https://api-sandbox.dwolla.com/events/${webhookID}`,
      },
    },
    correlationId: `${orgID}.${userID}.${mongoTransferID}`,
    created: Time.now(),
    id: webhookID,
    resourceId: dwollaTransferID,
    timestamp: Time.now(),
    topic,
  };
}

const users: Record<string, Partial<IUser>> = {
  ["62880163157537006e1484f6"]: {
    ID: "62880163157537006e1484f6",
    firstName: "JM",
    lastName: "FM",
    integrationInfo: {
      dwolla: {
        externalID: "6bd6008e-0afa-44f4-ad79-5592e667db36",
        fundingSources: [
          {
            id: "6c3a7189-83b6-4320-9a07-92943b193b2b",
          },
        ],
      },
    },
  },
  ["634f5032f5a5e83529a5e093"]: {
    ID: "634f5032f5a5e83529a5e093",
    firstName: "Delegate",
    lastName: "One",
    integrationInfo: {
      dwolla: {
        externalID: "ce4efb7c-6e28-48da-8846-b6967604479d",
        fundingSources: [
          {
            id: "c59b3bd0-fbdd-4c86-9287-9ca398ad5bd6",
          },
        ],
      },
    },
  },
  ["628801bf23520500696fcfaa"]: {
    ID: "628801bf23520500696fcfaa",
    firstName: "Spender",
    lastName: "One",
    integrationInfo: {
      dwolla: {
        externalID: "27a54551-8f7d-4f38-a88a-720e8b35f1f1",
        fundingSources: [
          {
            id: "e6e74db1-f578-4d26-afb5-f04245221673",
          },
        ],
      },
    },
  },
  ["62881b5c9b9ff700677c7b5b"]: {
    ID: "62881b5c9b9ff700677c7b5b",
    firstName: "Cuba",
    lastName: "Gooding",
    integrationInfo: {
      dwolla: {
        externalID: "a9438a77-7256-4c8a-941f-f36209150b58",
        fundingSources: [
          {
            id: "62df8370-dedf-4bd1-866f-db9bd7368416",
          },
        ],
      },
    },
  },
  ["630d3c30b0fc901568499f5a"]: {
    ID: "630d3c30b0fc901568499f5a",
    firstName: "David",
    lastName: "Kahn",
    integrationInfo: {
      dwolla: {
        externalID: "3d75a932-52f6-4fa7-acca-ae26effa6284",
        fundingSources: [
          {
            id: "28e85ff3-441d-447a-bf13-257acddf87db",
          },
        ],
      },
    },
  },
};

export const mockExpenses: Partial<IParentExpense>[] = [
  {
    ID: "52b94772-3f8a-4ca0-b85b-5f46a6102dc3",
    amount: 113,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "0916a70d-fcdf-41e7-baa6-8651581610cd",
    amount: 565,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "17dfccc2-3abf-48c0-a1e4-74e3e67f8946",
    amount: 916,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "ef305743-4a54-4d4e-acd4-3b4315582def",
    amount: 1000023,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "68822dc5-8f25-4bd2-9d3b-0a167fe86039",
    amount: 1111,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "0f6b1a42-8244-4b41-b509-3784c3fcd6cb",
    amount: 100,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "d11feb1f-3ba1-47d9-a531-9865212c17ec",
    amount: 212,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "c3807e86-070e-42bf-ba04-b16caad5bcd6",
    amount: 101,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "dabc6c3f-6463-4426-8623-4ddcd4fe884e",
    amount: 301,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "5ad72733-c781-488d-9e29-2901bea94de0",
    amount: 306,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "882a3368-f6d4-4af0-8aab-9f97645460d9",
    amount: 105,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "32e60539-49de-4598-812d-b95a7f057843",
    amount: 5000,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "9dc2475f-e4a4-4d27-9cd1-438a430612ef",
    amount: 323,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "521b8a40-32dc-42d8-9299-933703692b5b",
    amount: 333,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "c73512d2-939d-4736-b99e-b2bdf2a5fca7",
    amount: 333,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "b2e839a3-a70b-43d4-9b1a-4f3c1bf274e0",
    amount: 333,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "1c602b10-4415-4a2c-8d36-ddd0a0784827",
    amount: 333,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "79570bfd-0e13-4e53-a76d-f00148e21d5b",
    amount: 333,
    currencyCode: "USD",
    userID: "62880163157537006e1484f6",
    userFullName: "JM FM",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "f8a7fec3-3583-4923-9b4d-092db7d1ffdb",
    amount: 100,
    currencyCode: "USD",
    userID: "634f5032f5a5e83529a5e093",
    userFullName: "Delegate One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "6fe81ece-68eb-43f1-be42-930b90a98b16",
    amount: 1115,
    currencyCode: "USD",
    userID: "634f5032f5a5e83529a5e093",
    userFullName: "Delegate One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "1573ff20-d959-4535-9b14-66440713c0c2",
    amount: 1116,
    currencyCode: "USD",
    userID: "634f5032f5a5e83529a5e093",
    userFullName: "Delegate One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "8cce42a9-e8a7-42e5-8464-ee1b53effede",
    amount: 303,
    currencyCode: "USD",
    userID: "634f5032f5a5e83529a5e093",
    userFullName: "Delegate One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "0080fa65-5f78-4e75-8b4d-0ee2a4e107fa",
    amount: 1114,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "0289febc-2cfe-4388-8cdc-869ec93e097a",
    amount: 99910,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "d8b9c9a7-9b58-4280-a907-25b93128b904",
    amount: 4025,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "24b76361-0532-400a-9148-e1c69c2e9663",
    amount: 999999,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "27afa2a0-b3cf-4a63-b1b1-af1f73e489ab",
    amount: 7700,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "22900e40-7d81-47ef-8e91-a8d412b8795c",
    amount: 12345,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "16527166-1ae8-4633-ad32-5c5cd6a5bf7e",
    amount: 302,
    currencyCode: "USD",
    userID: "628801bf23520500696fcfaa",
    userFullName: "Spender One",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "2330ae3f-1032-4bbb-9045-0249e228cea6",
    amount: 12345,
    currencyCode: "USD",
    userID: "62881b5c9b9ff700677c7b5b",
    userFullName: "Cuba Gooding",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "67492255-6831-4062-bb13-1286dac65231",
    amount: 900,
    currencyCode: "USD",
    userID: "62881b5c9b9ff700677c7b5b",
    userFullName: "Cuba Gooding",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "b58159b8-4e91-4fe6-8e24-3262f0e51084",
    amount: 1000,
    currencyCode: "USD",
    userID: "62881b5c9b9ff700677c7b5b",
    userFullName: "Cuba Gooding",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
  {
    ID: "47a2dfb7-4ddb-4109-bcb8-5929acea957e",
    amount: 1200,
    currencyCode: "USD",
    userID: "630d3c30b0fc901568499f5a",
    userFullName: "David Kahn",
    orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
    status: "submitted",
  },
];

const updateExpenseById = (expenseId: string, updatedExpense: Partial<IParentExpense>) => {
  mockExpenses.forEach((expense, index) => {
    if (expense.ID === expenseId) {
      mockExpenses[index] = {
        ...expense,
        ...updatedExpense,
      };
    }
  });
};

const prepareExpenseFinderMock = () => {
  const filteredExpenses = mockExpenses.filter((expense) => {
    // @ts-expect-error TS18048
    return expense.status !== "readyToSubmit" && expense.amount > 0 && expense.amount <= 1000000;
  });
  const groupedExpenses = _.groupBy(filteredExpenses, "userID");

  const expenseFinderMock = {
    data: [],
  };

  _.forEach(groupedExpenses, (expenses, userID) => {
    const user = {
      userID,
      // @ts-expect-error TS2532
      orgID: expenses[0].orgID,
      expenses: expenses.map((expense) => _.pick(expense, ["ID", "amount", "currencyCode"])),
    };
    // @ts-expect-error TS2345
    expenseFinderMock.data.push(user);
  });

  return expenseFinderMock;
};

export function setOrgIsDirectReimbursable(isEnabled: boolean) {
  // @ts-expect-error TS18048
  mockOrganization.partnerFields.dwolla.isDirectReimbursable = isEnabled;
}

export function mockWebhookRequest(
  webhookSignSecret: string,
  webhookEvent: IDwollaWebhookEvent,
  request?: Partial<Api.IRequest>,
): Api.IRequest {
  const headers = {
    "X-Request-Signature-SHA-256": createHmac("sha256", webhookSignSecret)
      .update(JSON.stringify(webhookEvent))
      .digest("hex"),
  };

  return Object.assign(
    {
      headers,
      httpMethod: "POST", // all webhook tests will be POST requests
      resourcePath: null,
      resourceURI: null,
      pathParams: null,
      context: null,
    },
    { ...request, requestBody: webhookEvent },
  );
}

export function mockWebhookEvent(
  topic: TDwollaEvent,
  links?: IHalLinks,
  webhookEvent?: Partial<IDwollaWebhookEvent>,
): IDwollaWebhookEvent {
  return Object.assign(
    {
      _links: links ?? mockIHalLinks(),
      created: Time.now(),
      id: Utils.newID(),
      resourceId: null,
      timestamp: Time.now(),
    },
    { ...webhookEvent, topic },
  );
}

export function mockIHalLinks(customerId?: string, resourceId?: string): IHalLinks {
  return {
    customer: {
      href: `https://api-sandbox.dwolla.com/customers/${customerId ?? Utils.newID()}`,
    },
    resource: {
      href: `https://api-sandbox.dwolla.com/funding-sources/${resourceId ?? Utils.newID()}`,
    },
  };
}

// eslint-disable-next-line max-params
export function mockDwollaCustomer(
  type: "unverified" | "personal" | "business",
  orgID: string,
  userID: string,
  transferID: string,
): ICustomer {
  return {
    type,
    correlationId: `${orgID}.${userID}.${transferID}`,
  };
}

type ITransferFromDwolla = {
  amount: {
    currency: string;
    value: string;
  };
  correlationId: string;
  created: string;
  id: string;
  individualAchId: string;
  status: string;
};

export function mockDwollaTransfer(
  transferId?: string,
  transfer?: Partial<ITransferFromDwolla>,
): ITransferFromDwolla {
  return Object.assign(
    {
      id: transferId ?? Utils.newID(),
      status: "processed",
      amount: {
        value: "100.00",
        currency: "USD",
      },
      created: Time.now(),
      correlationId:
        "8c23b0d5-611d-4e01-96e3-1e65f0dfdc40.640777bc88743eb97cfacc97.88F7DB13-C1CF-4C3A-A326-4F6DBDF1D8EE",
      individualAchId: "IO8G8PVE",
    },
    transfer,
  );
}

export function mockCenterTransfer(
  orgID: string,
  transferProperties: Partial<IDwollaTransfer> = {},
): IDwollaTransfer {
  return {
    ID: Utils.newID(),
    type: "fullyPaid",
    expenses: [
      {
        ID: Utils.newID(),
        amount: 1989,
      },
    ],
    orgID,
    status: "Pending Payment",
    totalAmount: 1989_00,
    currencyCode: "USD",
    spender: {
      firstName: "George",
      lastName: "Costanza",
      userID: "62880163157537006e1484f6",
    },
    createdDateTime: Time.now(),
    updatedDateTime: Time.now(),
    sourceFundingSourceId: Utils.newID(),
    destinationFundingSourceId: Utils.newID(),
    isStandardClearing: true,
    batchID: Utils.newID(),

    ...transferProperties,
  };
}

export function mockDwollaFundingSource(
  fundingSourceProperties?: Partial<IFundingSourceItem>,
): IFundingSourceItem {
  const id = Utils.newID();

  return Object.assign(
    {
      ID: id,
      id,
      status: "verified",
      type: "bank",
      bankName: "Seafirst Bank",
      bankAccountType: "checking",
      name: "Unit Test Checking Account",
      removed: false,
    },
    fundingSourceProperties,
  );
}

export function mockDwollaResponse(body: any, headers?: Headers, status?: number): dwolla.Response {
  return {
    body,
    headers: headers ?? new Headers(),
    status: status ?? 200,
  };
}

export function mockCenterUser(userProperties?: Partial<IUser>): IUser {
  return Object.assign(
    {
      ID: Utils.newID(),
      emailAddress: "user@genericOrg.domain",
      loginID: "user@genericOrg.domain",
      firstName: "Phoney",
      lastName: "User",
      orgID: "test-org",
      roles: ["FM", "SP"],
      hasRole: (role: string) => ["FM", "SP"].includes(role),
      hasToggle: () => true,
      highestRole: () => "FM",
      cards: [],
    },
    userProperties,
  );
}

export function mockCenterUserDetails(
  orgID: string,
  dwollaIntegration?: IDwollaIntegretion,
  userDetailsProperties?: Partial<IUserDetails>,
): IUserDetails {
  const user = Object.assign(
    {
      ID: Utils.newID(),
      archived: false,
      avatarBackgroundColor: "",
      avatarURI: "",
      dwollaIntegration: mockDwollaIntegration(),
      firstName: "Some",
      lastName: "User",
      emailAddress: "some.user@email.domain",
      orgID,
    },
    userDetailsProperties,
  );

  if (dwollaIntegration) user.dwollaIntegration = dwollaIntegration;

  return user;
}

export function mockDwollaIntegration(fundingSource?: Partial<IFundingSource>): IDwollaIntegretion {
  const fundingSources: IDwollaIntegretion["fundingSources"] = [
    Object.assign(
      {
        id: Utils.newID(),
        bankName: "Seafirst Bank",
        accountName: "Company Checking",
        accountType: "Checking",
        isVerified: true,
        uses: "REIMBURSEMENTS" as const,
      },
      fundingSource,
    ),
  ];

  return {
    externalID: Utils.newID(),
    fundingSources,
  };
}

export function mockCenterOrg(
  dwollaFields?: IDwollaFields,
  orgProperties?: Partial<IOrganization>,
): IOrganization {
  const org: IOrganization = Object.assign(
    {
      ID: Utils.newID(),
      name: "Test Org",
      cardPrograms: [],
      currencyCode: "USD",
      fiscalYearStartDate: null,
      kycAMLComplete: true,
      shippingAddress: null,
      createdOn: Time.now(),
      timeZone: null,
    },
    orgProperties,
  );

  if (dwollaFields) org.partnerFields = { dwolla: dwollaFields };

  return org;
}

export function mockDwollaFields(
  isDirectReimbursable: boolean,
  isVerified: boolean,
  dwollaFields?: Partial<IDwollaFields>,
): IDwollaFields {
  return Object.assign(
    {
      name: "dwolla",
      label: "Dwolla",
      customerID: Utils.newID(),
      fundingSources: [{ id: Utils.newID() }],
      isVerified,
      isDirectReimbursable,
      wasDirectPolicyEverSelected: true,
      maxExpenseAmount: 10_000_00,
      paymentSchedule: { cadence: "now" },
    } as IDwollaFields,
    dwollaFields,
  );
}

export function mockArbitraryTransferForUser(
  user: IUserDetails,
  orgID: string,
  dataProperties?: Partial<Transfer>,
): Transfer {
  return Object.assign(
    {
      userID: user.ID,
      orgID,
      expenses: [
        {
          ID: Utils.newID(),
          amount: Math.floor(Math.random() * 1_000),
        },
      ],
    },
    dataProperties,
  );
}

/**
 * Our API handlers throw when they fail. This is a little inconvinient if you want to
 * test expected API errors.
 */
export async function unthrowAPIResponse(
  handler: (request: Api.IRequest, ctx: IContext) => Promise<IApiResponse>,
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  let response: IApiResponse;

  try {
    response = await handler(request, ctx);
  } catch (res) {
    // @ts-expect-error TS2322
    response = res; // if the response was thrown
  }

  return response;
}

export const createUser = (
  orgID: string,
  roles: (RoleCode | string)[],
  id: string,
  restParams?: Partial<IUser>,
  // eslint-disable-next-line max-params
): IUser => {
  const email = `${id}@CenterID.domain`;

  const user: IUser = {
    emailAddress: email,
    firstName: id,
    ID: id,
    lastName: "user",
    loginID: email,
    orgID,
    roles,
    cards: [],
    toggles: [],
    hasToggle: () => false,
    hasRole: (role) => roles.includes(role as RoleCode),
    // @ts-expect-error TS2322
    highestRole: () => (roles.length > 0 ? roles[0] : null),
    ...restParams,
  };

  users[user.ID] = user;

  return user;
};

export const sendBackExpense = async (expenseID: string, ctx: IContext): Promise<void> => {
  const request = Utils.getLambdaServiceRequest(
    "expenses",
    3,
    0,
    "PUT",
    "/v3.0/{expenseID}/sendback",
    ctx,
  );
  request.pathParams = { expenseID };
  const response = await request.send();
  return response;
};
