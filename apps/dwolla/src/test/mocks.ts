import { subDays } from "date-fns";
import _ from "lodash";
import { v4 } from "uuid";

import {
  NotificationType,
  ReimbursementStatus,
  ScheduleCadence,
  type IOrganization,
  type ReimbursementStatusType,
} from "@core/center-sdk";
import { Utils } from "@core/common";

import {
  DwollaEvent,
  type ExpenseFinderResponse,
  type ICustomer,
  type IDwollaPayment,
  type IDwollaTransfer,
  type IDwollaWebhookEvent,
  type IEventData,
  type IFundingSourceItem,
  type IUserDetails,
} from "../types";

export class MockHeaders {
  private headers: Record<string, string>;

  constructor(headers?: Record<string, string>) {
    this.headers = headers ?? {};
  }

  public get(name: string): string | undefined {
    return this.headers[name];
  }

  public forEach(fn: (value: string | undefined, key: string) => void) {
    for (const name in this.headers) {
      fn(this.headers[name], name);
    }
  }
}

export class MockResponse {
  // eslint-disable-next-line max-params
  constructor(
    status: number,
    statusText: string,
    headers?: Record<string, string>,
    body?: Record<string, unknown>,
  ) {
    this.status = status;
    this.statusText = statusText;
    this.headers = new MockHeaders(headers);
    this.body = body;
  }

  public status: number;
  public statusText: string;
  public headers: MockHeaders;
  public body: object | undefined;
}

export class MockDwollaClient {
  public customers: Record<
    string,
    {
      email: string;
      firstName: string;
      fundingSources: string[];
      id: string;
      lastName: string;
      status: "unverified" | "verified";
      address1?: string;
      correlationId?: string;
      ssn?: string;
      type?: string;
    }
  > = {};

  public fundingSources: Record<
    string,
    {
      bankAccountType: string;
      bankName: string;
      channels: string[];
      created: string;
      name: string;
      removed: boolean;
      status: "unverified" | "pending" | "verified";
      type: string;
    }
  > = {};

  public transfers: Record<string, any> = {};

  constructor(_options: { key: string; secret: string; environment?: "production" | "sandbox" }) {
    // Constructor is unused in this mock, but needed to match typing
  }

  private static decomposePath(path: string) {
    const url = new URL(path);
    const parts = url.pathname.split("/").filter((i) => i.length > 0);
    return {
      entity: parts[0],
      id: parts[1],
      command: parts[2],
      pathComponents: parts.length,
      protocol: url.protocol,
      host: url.host,
    };
  }

  public get(
    path: string,
    _query?: Record<string, string>,
    _headers?: { "Idempotency-Key"?: string } & Record<string, string>,
  ): Promise<MockResponse> {
    const pathInfo = MockDwollaClient.decomposePath(path);
    switch (pathInfo.entity) {
      case "business-classifications": {
        const classifications: {
          id: string;
          name: string;
          types: { id: string; name: string }[];
        }[] = [
          {
            id: "10",
            name: "Soda",
            types: [
              { id: "11", name: "Diet" },
              { id: "12", name: "Regular" },
            ],
          },
          {
            id: "20",
            name: "Beer",
            types: [
              { id: "21", name: "Lager" },
              { id: "22", name: "Ale" },
              { id: "23", name: "Pilsner" },
            ],
          },
          {
            id: "30",
            name: "Wine",
            types: [
              { id: "31", name: "Red" },
              { id: "32", name: "White" },
            ],
          },
        ];

        const body = {
          _embedded: {
            "business-classifications": classifications.map((i) => {
              return {
                id: i.id,
                name: i.name,
                _embedded: {
                  "industry-classifications": i.types.map((j) => {
                    return { id: j.id, name: j.name };
                  }),
                },
              };
            }),
          },
        };

        return Promise.resolve(new MockResponse(200, "ok", {}, body));
      }
      case "customers": {
        switch (pathInfo.pathComponents) {
          case 2: {
            const customer = pathInfo.id && this.customers[pathInfo.id];
            if (customer) {
              return Promise.resolve(new MockResponse(200, "ok", undefined, customer));
            }
            break;
          }
          case 3: {
            const customer = pathInfo.id && this.customers[pathInfo.id];
            if (customer) {
              return Promise.resolve(
                new MockResponse(200, "ok", undefined, {
                  _embedded: { "funding-sources": customer.fundingSources },
                }),
              );
            }
            break;
          }
        }
        return Promise.resolve(
          new MockResponse(404, "not found", undefined, {
            code: "NotFound",
            message: "The requested resource was not found.",
          }),
        );
      }
      case "funding-sources": {
        const fundingSource = pathInfo.id && this.fundingSources[pathInfo.id];
        if (fundingSource) {
          return Promise.resolve(
            new MockResponse(200, "ok", undefined, {
              id: pathInfo.id,
              status: fundingSource.status,
              type: fundingSource.type,
              bankAccountType: fundingSource.bankAccountType,
              name: fundingSource.name,
              created: fundingSource.created,
              removed: fundingSource.removed,
              channels: fundingSource.channels,
            }),
          );
        }
        return Promise.resolve(
          new MockResponse(404, "not found", undefined, {
            code: "NotFound",
            message: "The requested resource was not found.",
          }),
        );
      }
      case "transfers": {
        switch (pathInfo.command) {
          case "failure":
            return Promise.resolve(
              new MockResponse(
                200,
                "ok",
                {},
                {
                  code: "R01",
                  description: "Ain't got no money",
                  explanation: "Maybe you should analyze your spending habits",
                },
              ),
            );
          default: {
            const transfer = pathInfo.id && this.transfers[pathInfo.id];
            if (transfer) {
              return Promise.resolve(new MockResponse(200, "ok", {}, transfer));
            }
            return Promise.resolve(
              new MockResponse(404, "not found", undefined, {
                code: "NotFound",
                message: "The requested resource was not found.",
              }),
            );
          }
        }
      }
    }
    return Promise.resolve(new MockResponse(200, "OK"));
  }

  public post(
    path: string,
    body?: Record<string, string>,
    _headers?: { "Idempotency-Key"?: string } & Record<string, string>,
  ): Promise<MockResponse> {
    const pathInfo = MockDwollaClient.decomposePath(path);
    switch (pathInfo.entity) {
      case "client-tokens": {
        return Promise.resolve(new MockResponse(200, "ok", {}, { token: v4() }));
      }
      case "customers": {
        switch (pathInfo.pathComponents) {
          // create customer
          case 1: {
            const customerId = v4();
            this.customers[customerId] = {
              id: customerId,
              firstName: body!.firstName!,
              lastName: body!.lastName!,
              email: body!.email!,
              type: body!.type,
              status: "unverified",
              fundingSources: [],
            };
            return Promise.resolve(
              new MockResponse(201, "created", { location: `${path}${customerId}` }),
            );
          }
          // update customer
          case 2: {
            const customer = pathInfo.id && this.customers[pathInfo.id];
            if (customer) {
              for (const name in body) {
                customer[name] = body[name];
              }
              if (customer.ssn) {
                customer.status = "verified";
              }
              return Promise.resolve(new MockResponse(200, "ok"));
            }
            break;
          }
          case 3: {
            switch (pathInfo.command) {
              case "funding-sources": {
                const customer = pathInfo.id && this.customers[pathInfo.id];
                if (customer) {
                  const fundingSourceId = v4();
                  customer.fundingSources.push(fundingSourceId);
                  this.fundingSources[fundingSourceId] = {
                    // @ts-expect-error TS18048
                    name: body["name"],
                    status: "unverified",
                    bankAccountType: "checking",
                    type: "bank",
                    created: new Date().toISOString(),
                    removed: false,
                    channels: ["ach"],
                    bankName: "SANDBOX TEST BANK",
                  };
                  const self = `${pathInfo.protocol}//${pathInfo.host}/funding-sources/${fundingSourceId}`;
                  return Promise.resolve(
                    new MockResponse(201, "created", {
                      location: self,
                    }),
                  );
                }
                break;
              }
              case "iav-token": {
                return Promise.resolve(new MockResponse(200, "OK", {}, { token: v4() }));
              }
            }
            break;
          }
          default:
            break;
        }
        return Promise.resolve(
          new MockResponse(404, "not found", undefined, {
            code: "NotFound",
            message: "The requested resource was not found.",
          }),
        );
      }
      case "funding-sources": {
        switch (pathInfo.command) {
          case undefined: {
            const fundingSource = pathInfo.id && this.fundingSources[pathInfo.id];
            if (!fundingSource) {
              return Promise.resolve(new MockResponse(404, "not found"));
            }
            if (body) {
              for (const name in body) {
                fundingSource[name] = body[name];
              }
              return Promise.resolve(new MockResponse(200, "ok"));
            }
            break;
          }
          case "micro-deposits": {
            const fundingSource = pathInfo.id && this.fundingSources[pathInfo.id];
            if (!fundingSource) {
              // This error will be returned if the tests did not properly populate test data.
              return Promise.reject(
                new Error(`Could not find fundingSource for id ${pathInfo.id}`),
              );
            }
            if (body) {
              fundingSource.status = "verified";
              return Promise.resolve(new MockResponse(200, "ok"));
            } else {
              fundingSource.status = "pending";
              return Promise.resolve(new MockResponse(201, "created"));
            }
          }
        }
      }
    }

    return Promise.resolve(new MockResponse(200, "OK"));
  }

  public delete(_path: string): Promise<MockResponse> {
    return Promise.resolve(new MockResponse(200, "OK"));
  }
}

export const expenseFinderMock: ExpenseFinderResponse = {
  data: [
    {
      userID: "62880163157537006e1484f6",
      // fullName: "JM FM",
      orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
      expenses: [
        {
          ID: "52b94772-3f8a-4ca0-b85b-5f46a6102dc3",
          amount: 113,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "0916a70d-fcdf-41e7-baa6-8651581610cd",
          amount: 565,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "17dfccc2-3abf-48c0-a1e4-74e3e67f8946",
          amount: 916,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "ef305743-4a54-4d4e-acd4-3b4315582def",
          amount: 10000,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "68822dc5-8f25-4bd2-9d3b-0a167fe86039",
          amount: 1111,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "0f6b1a42-8244-4b41-b509-3784c3fcd6cb",
          amount: 100,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "d11feb1f-3ba1-47d9-a531-9865212c17ec",
          amount: 212,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "c3807e86-070e-42bf-ba04-b16caad5bcd6",
          amount: 101,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "dabc6c3f-6463-4426-8623-4ddcd4fe884e",
          amount: 301,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "5ad72733-c781-488d-9e29-2901bea94de0",
          amount: 306,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "882a3368-f6d4-4af0-8aab-9f97645460d9",
          amount: 105,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "32e60539-49de-4598-812d-b95a7f057843",
          amount: 5000,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "9dc2475f-e4a4-4d27-9cd1-438a430612ef",
          amount: 323,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "521b8a40-32dc-42d8-9299-933703692b5b",
          amount: 333,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "c73512d2-939d-4736-b99e-b2bdf2a5fca7",
          amount: 333,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "b2e839a3-a70b-43d4-9b1a-4f3c1bf274e0",
          amount: 333,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "1c602b10-4415-4a2c-8d36-ddd0a0784827",
          amount: 333,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "79570bfd-0e13-4e53-a76d-f00148e21d5b",
          amount: 333,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
      ],
    },
    {
      userID: "634f5032f5a5e83529a5e093",
      // fullName: "Delegate One",
      orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
      expenses: [
        {
          ID: "f8a7fec3-3583-4923-9b4d-092db7d1ffdb",
          amount: 100,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "6fe81ece-68eb-43f1-be42-930b90a98b16",
          amount: 1115,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "1573ff20-d959-4535-9b14-66440713c0c2",
          amount: 1116,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "8cce42a9-e8a7-42e5-8464-ee1b53effede",
          amount: 303,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
      ],
    },
    {
      userID: "628801bf23520500696fcfaa",
      // fullName: "Spender One",
      orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
      expenses: [
        {
          ID: "0080fa65-5f78-4e75-8b4d-0ee2a4e107fa",
          amount: 1114,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "0289febc-2cfe-4388-8cdc-869ec93e097a",
          amount: 99910,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "d8b9c9a7-9b58-4280-a907-25b93128b904",
          amount: 4025,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "24b76361-0532-400a-9148-e1c69c2e9663",
          amount: 999999,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "27afa2a0-b3cf-4a63-b1b1-af1f73e489ab",
          amount: 7700,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "22900e40-7d81-47ef-8e91-a8d412b8795c",
          amount: 12345,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "16527166-1ae8-4633-ad32-5c5cd6a5bf7e",
          amount: 302,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
      ],
    },
    {
      userID: "62881b5c9b9ff700677c7b5b",
      // fullName: "Cuba Gooding",
      orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
      expenses: [
        {
          ID: "2330ae3f-1032-4bbb-9045-0249e228cea6",
          amount: 12345,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "67492255-6831-4062-bb13-1286dac65231",
          amount: 900,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
        {
          ID: "b58159b8-4e91-4fe6-8e24-3262f0e51084",
          amount: 1000,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
      ],
    },
    {
      userID: "630d3c30b0fc901568499f5a",
      // fullName: "David Kahn",
      orgID: "c4e97eb5-6504-4e77-a341-bf1b9fd3d0cc",
      expenses: [
        {
          ID: "47a2dfb7-4ddb-4109-bcb8-5929acea957e",
          amount: 1200,
          currencyCode: "USD",
          reimbursementStatus: ReimbursementStatus.unpaid,
        },
      ],
    },
  ],
};

export const mockDwollaTransfer1: IDwollaTransfer = {
  status: "Pending Payment",
  totalAmount: 1919,
  currencyCode: "USD",
  spender: {
    firstName: "JM",
    lastName: "FM",
    userID: "62880163157537006e1484f6",
    avatar: { color: "#676BB0", uri: "uri" },
  },
  ID: "39a52204-4486-ed11-814b-f79e44742551",
  orgID: "bcf54424-50fa-4df2-93cb-7a0e84c6f01d",
  expenses: [
    { ID: Utils.newID(), amount: 10.1 },
    { ID: Utils.newID(), amount: 9.09 },
  ],
  sourceFundingSourceId: Utils.newID(),
  destinationFundingSourceId: Utils.newID(),
  transactionID: Utils.newID(),
  type: "fullyPaid",
  createdDateTime: new Date().toISOString(),
  updatedDateTime: new Date().toISOString(),
  retriedByTransferID: Utils.newID(),
  isStandardClearing: true,
};

export const mockDwollaTransfer2: IDwollaTransfer = {
  status: "Payment Cancelled",
  totalAmount: 1234,
  currencyCode: "USD",
  spender: {
    firstName: "JM",
    lastName: "FM",
    userID: "62880163157537006e1484f6",
    avatar: { color: "#676BB0", uri: "uri" },
  },
  ID: "39a52204-4486-ed11-814b-f79e44742552",
  orgID: "bcf54424-50fa-4df2-93cb-7a0e84c6f01d",
  expenses: mockDwollaTransfer1.expenses,
  retryOf: {
    transferID: mockDwollaTransfer1.ID,
    createdDateTime: mockDwollaTransfer1.createdDateTime,
    retryCount: 1,
  },
  sourceFundingSourceId: mockDwollaTransfer1.sourceFundingSourceId,
  destinationFundingSourceId: mockDwollaTransfer1.destinationFundingSourceId,
  transactionID: mockDwollaTransfer1.transactionID,
  type: "fullyPaid",
  createdDateTime: new Date().toISOString(),
  updatedDateTime: new Date().toISOString(),
  isStandardClearing: true,
};

export const mockDwollaTransfer3: IDwollaTransfer = {
  status: "Paid - Direct",
  totalAmount: 54363,
  currencyCode: "USD",
  spender: {
    firstName: "JM",
    lastName: "FM",
    userID: "62880163157537006e1484f6",
    avatar: { color: "#676BB0", uri: "uri" },
  },
  ID: "39a52204-4486-ed11-814b-f79e44742553",
  orgID: "bcf54424-50fa-4df2-93cb-7a0e84c6f01d",
  expenses: [{ ID: Utils.newID(), amount: 54363 }],
  sourceFundingSourceId: Utils.newID(),
  destinationFundingSourceId: Utils.newID(),
  transactionID: Utils.newID(),
  type: "fullyPaid",
  createdDateTime: new Date().toISOString(),
  updatedDateTime: new Date().toISOString(),
  isStandardClearing: true,
};

export const mockTransfersArray = {
  transfers: [{ ...mockDwollaTransfer1 }, { ...mockDwollaTransfer2 }, { ...mockDwollaTransfer3 }],
  transfersCount: 3,
};

export const updatedMockDwollaTransfer2: IDwollaTransfer = {
  // @ts-expect-error TS2783
  status: "Payment Error",
  ...mockDwollaTransfer2,
};

export const mockTransferDetails: IDwollaTransfer = {
  ID: "39a52204-4486-ed11-814b-f79e44742551",
  type: "fullyPaid",
  expenses: [
    { ID: Utils.newID(), amount: 10.19 },
    { ID: Utils.newID(), amount: 9 },
  ],
  status: "Pending Payment",
  totalAmount: 1919,
  currencyCode: "USD",
  spender: {
    userID: "62880163157537006e1484f6",
    firstName: "JM",
    lastName: "FM",
  },
  orgID: "",
  createdDateTime: new Date().toISOString(),
  updatedDateTime: new Date().toISOString(),
  sourceFundingSourceId: Utils.newID(),
  destinationFundingSourceId: Utils.newID(),
  transactionID: Utils.newID(),
  isStandardClearing: true,
};

export const mockDwollaWebhookEvent: IDwollaWebhookEvent = {
  _links: {
    hrefName: {
      href: "https://www.example.com",
      type: "example-link",
      "resource-type": "example-type",
    },
  },
  created: "2021-06-30T12:00:00Z",
  id: "1234",
  resourceId: "5678",
  timestamp: "2021-06-30T12:01:00Z",
  topic: DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED,
};

export const mockCustomer: ICustomer = {
  type: "personal",
  correlationId: "12345abcd",
  firstName: "John",
  lastName: "Doe",
  email: "johndoe@email.com",
  phone: "123-456-7890",
};

export const mockFundingSource: IFundingSourceItem = {
  ID: "mockFundingSourceID123456",
  id: "62a65622-f5ac-4990-8f09-8ad862662c02",
  status: "active",
  type: "checking",
  bankName: "Acme Bank",
  bankAccountType: "savings",
  name: "Funding John Doe",
  removed: false,
};

export const mockDestinationFundingSource: IFundingSourceItem = {
  ID: "234567",
  id: "62a65622-f5ac-4990-8f09-8ad862662c02",
  status: "inactive",
  type: "savings",
  bankName: "Northwestern Bank",
  bankAccountType: "checking",
  name: "Jane Smith",
  removed: true,
};

export const mockOrganization: IOrganization = {
  ID: "345678",
  name: "Acme Corp",
  cardPrograms: [
    {
      ID: "456789",
      active: true,
      bankAccountReferenceID: "987654",
      bankSetup: {
        error: "Invalid name entered",
        infoEntered: true,
        name: "Jo",
        pennyTransfersVerified: false,
      },
      shippingAddress: {
        address: "Suite 1000",
        address1: "123 Main St",
        address2: "Tower A",
        city: "Anytown",
        state: "CA",
        postalCode: "12345",
        country: "USA",
        taxID: "123-45-6789",
        phone: "(123) 456-7890",
      },
      issueCards: true,
      masterFundingAccountReferenceID: "543210",
      name: "John Smith",
      type: "personal",
      programID: "13579",
      stakeholderID: "24680",
      recurring: { thresholdAmount: 1000, depositAmount: 50, enabled: true },
      defaultCardLimit: "1000.00",
      comdataID: { accountCode: "AccCode12345", customerID: "6789" },
      defaultLimitProfile: "standard",
      isPrefunded: false,
      overwrittenAccFunding: true,
    },
  ],
  currencyCode: "USD",
  email: "contact@acmecorp.com",
  fiscalYearStartDate: "01/01/2021",
  kycAMLComplete: true,
  stakeholderID: "12345",
  programID: "67890",
  shippingAddress: {
    address1: "123 Example Street",
    address2: "Suite 456",
    city: "Los Angeles",
    state: "CA",
    postalCode: "90001",
    country: "USA",
    phone: "555-123-4567",
  },
  createdOn: "2021-06-01T12:00:00Z",
  timeZone: "America/Los_Angeles",
  partnerFields: {
    dwolla: {
      name: "dwolla",
      label: "Dwolla",
      customerID: "348f6de9-13b4-40b1-9a28-f884db90b9cf",
      fundingSources: [
        {
          id: "124bd0b3-0098-410f-a6df-0c6793f69cc0",
        },
        {
          id: "40175fbe-5812-4904-9df3-54544205e05f",
        },
      ],
      paymentSchedule: { cadence: ScheduleCadence.Now },
      isDirectReimbursable: true,
      wasDirectPolicyEverSelected: true,
      maxExpenseAmount: 1000000,
    },
  },
};

export const mockUsers: IUserDetails[] = [
  {
    ID: "mockUsersDetailsID12345",
    orgID: "mockOrgID12345",
    archived: false,
    avatarBackgroundColor: "#FFC0CB",
    avatarURI: "https://example.com/avatar.jpg",
    dwollaIntegration: {
      externalID: "externalID-example",
      fundingSources: [
        {
          id: "1",
          accountName: "John Doe",
          bankName: "Chase",
          accountType: "Checking",
          uses: "REIMBURSEMENTS",
          isVerified: true,
        },
        {
          id: "2",
          accountName: "JaneTwo SmithTwo",
          bankName: "Wells Fargo",
          accountType: "Savings",
          uses: null,
          isVerified: false,
        },
        {
          id: "3",
          accountName: "Bob Johnson",
          bankName: "Bank of America",
          accountType: "Checking",
          uses: "REIMBURSEMENTS",
          isVerified: true,
        },
      ],
    },
    firstName: "Jane",
    lastName: "Smith",
    emailAddress: "jane.smith@example.com",
    loginID: "jane.smith@example.com",
  },
];

export const mockEventData: IEventData = {
  timestamp: mockDwollaWebhookEvent.timestamp,
  fundingSource: mockFundingSource,
  destinationFundingSource: mockDestinationFundingSource,
  transfer: mockTransferDetails,
  organization: mockOrganization,
  users: mockUsers,
  notificationType: NotificationType.FM,
};
const mockTransfers: IDwollaTransfer[] = [];

const generateRandomExpenses = () => {
  const numExpenses = Math.floor(Math.random() * 10) + 1;
  const expenses: IDwollaPayment[] = [];
  let totalAmount = 0;
  for (let i = 0; i < numExpenses; i++) {
    const amount = (Math.random() * 1000 + 0.01).toFixed(2);
    expenses.push({ ID: Utils.newID(), amount: Number.parseFloat(amount) });
    totalAmount += Number.parseFloat(amount);
  }
  return {
    expenses,
    totalAmount,
  };
};

export const generateMockTransfers = () => {
  const mockDwollaTransfer: IDwollaTransfer = {
    status: "Pending Payment",
    totalAmount: 1919,
    currencyCode: "USD",
    spender: {
      firstName: "JM",
      lastName: "FM",
      userID: "62880163157537006e1484f6",
      avatar: { color: "#676BB0", uri: "uri" },
    },
    ID: "39a52204-4486-ed11-814b-f79e44742551",
    orgID: "bcf54424-50fa-4df2-93cb-7a0e84c6f01d",
    expenses: [
      { ID: Utils.newID(), amount: 10.1 },
      { ID: Utils.newID(), amount: 9.09 },
    ],
    sourceFundingSourceId: Utils.newID(),
    destinationFundingSourceId: Utils.newID(),
    transactionID: Utils.newID(),
    type: "fullyPaid",
    createdDateTime: new Date().toISOString(),
    updatedDateTime: new Date().toISOString(),
    lastStatusEventDateTime: new Date().toISOString(),
    isStandardClearing: true,
  };

  for (let i = 0; i < 20; i++) {
    const transfer: IDwollaTransfer = { ...mockDwollaTransfer };
    const { expenses, totalAmount } = generateRandomExpenses();
    transfer.totalAmount = Math.floor(totalAmount * 100);
    transfer.expenses = expenses;

    if (i < 2) {
      // Set the createdDateTime and updatedDateTime of the first 2 transfers to one day ago
      const oneDayAgo = subDays(new Date(), 1).toISOString();
      transfer.createdDateTime = oneDayAgo;
      transfer.updatedDateTime = oneDayAgo;
    }

    if (i < 4) {
      transfer.status = "Payment Requested";
    } else if (i < 8) {
      transfer.status = "Pending Payment";
    } else if (i < 12) {
      transfer.status = "Paid - Direct";
    } else if (i < 16) {
      transfer.status = "Payment Error";
    } else {
      transfer.status = "Payment Cancelled";
    }

    transfer.ID = Utils.newID();
    mockTransfers.push(transfer);
  }

  // Sort transfers by createdDateTime in descending order
  return mockTransfers.sort(
    (a, b) => new Date(b.createdDateTime).getTime() - new Date(a.createdDateTime).getTime(),
  );
};

export const findTransfersAndSumWithinLast24Hours = (
  transfers: IDwollaTransfer[],
  statuses?: ReimbursementStatusType[],
) => {
  const oneDayAgo = subDays(new Date(), 1);

  let filteredTransfers = transfers.filter(
    // @ts-expect-error TS2769
    (transfer) => new Date(transfer.lastStatusEventDateTime).getTime() > oneDayAgo.getTime(),
  );

  if (statuses && statuses.length > 0) {
    filteredTransfers = filteredTransfers.filter((transfer) => statuses.includes(transfer.status));
  }

  const groupedTransfers = _.groupBy(filteredTransfers, (transfer) => transfer.status);

  const aggregatedTransfers = _.map(groupedTransfers, (groupedTransfer) => {
    const totalAmount = _.sumBy(groupedTransfer, "totalAmount");
    return {
      status: groupedTransfer[0]?.status,
      totalAmount,
    };
  });

  return aggregatedTransfers;
};
