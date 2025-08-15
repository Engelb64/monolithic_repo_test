import { createHmac } from "crypto";
import type * as dwolla from "dwolla-v2";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import * as winston from "winston";

import { Organizations } from "@core/center-sdk";
import { ApiResponse, Utils, type Api, type IContext, type SecretsUtils } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance } from "@core/mongo";
import { Mocks } from "@core/test-utils";

import { API } from "../api";
import { Dwolla } from "../dwolla";
import { MongoDwollaTransfer, MongoNotification } from "../MongoDwollaTransfer";
import { DwollaEvent, type IDwollaTransfer } from "../types";
import { Users } from "../users";
import { MockDwollaClient } from "./mocks";
import {
  mockCenterOrg,
  mockCenterUser,
  mockIHalLinks,
  mockWebhookEvent,
  mockWebhookRequest,
  MongoTest,
  unthrowAPIResponse,
} from "./utils";

const webhookSignSecret = "w3bh00k";

const baseUrl = "https://api-sandbox.dwolla.com";
Dwolla["_baseUrl"] = baseUrl;

const ctx: IContext = Mocks.getMockContext({
  service: "dwolla-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    SecretsUtils: {
      get: <T>(_ctx: IContext, key: string) => {
        switch (key) {
          case "dev-dwolla-api":
            return Promise.resolve({
              apiKey: "master",
              apiSecret: "s3cr3t",
              environment: "sandbox",
              webhookSignSecret,
            } as T);

          default:
            return Promise.reject(new Error("No such secrets"));
        }
      },
    } as unknown as SecretsUtils,
    DwollaClient: (p) => new MockDwollaClient(p),
    // @ts-expect-error TS2322 override mismatched SNS typing
    SNS: Mocks.SNS,
  },
  mockConfigs: {
    "mongodb.json": {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

// log to files instead of stdout
const logger = ctx.logger as unknown as winston.Winston;
logger.clear();
logger.add(winston.transports.File, {
  filename: "unit-test.logs.json",
  prettyPrint: true,
});

const createTransfer: (
  ctx: IContext,
  customerId?: string,
) => Promise<{ customerId: string; id: string; transfer: IDwollaTransfer }> = async (
  thisCtx: IContext,
  _customerId?: string,
) => {
  const id = Utils.newID();
  const transferID = Utils.newID();
  const { orgID, ID: userID } = thisCtx.user;
  const now = new Date().toISOString();
  const customerId = _customerId || Utils.newID();
  const transfer: IDwollaTransfer = {
    ID: transferID,
    orgID,
    type: "fullyPaid",
    status: "Payment Requested",
    createdDateTime: now,
    updatedDateTime: now,
    //lastStatusEventDateTime: new Date(0).toISOString(),
    expenses: [{ ID: Utils.newID(), amount: 500 }],
    totalAmount: 500,
    currencyCode: "USD",
    sourceFundingSourceId: Utils.newID(),
    destinationFundingSourceId: Utils.newID(),
    spender: {
      userID,
    },
    isStandardClearing: true,
  };

  const client = await Dwolla.getDwollaClient(thisCtx);
  (client as unknown as MockDwollaClient).transfers[id] = {
    _links: {
      self: { href: `https://api-sandbox.dwolla.com/transfers/${id}` },
      destination: { href: `https://api-sandbox.dwolla.com/customers/${customerId}` },
      "destination-funding-source": {
        href: `https://api-sandbox.dwolla.com/funding-sources/${transfer.destinationFundingSourceId}`,
      },
      "source-funding-source": {
        href: `https://api-sandbox.dwolla.com/funding-sources/${transfer.sourceFundingSourceId}`,
      },
    },
    id,
    correlationId: `${orgID}.${userID}.${transferID}`,
  };

  return { transfer, id, customerId };
};

// @ts-expect-error TS2322
const createStatusEvent: (options: {
  customerId: string;
  id: string;
  topic: string;
  transfer: IDwollaTransfer;
  timestamp?: string;
}) => Api.IRequest = ({ topic, transfer, id, customerId, timestamp }) => {
  const now = timestamp || new Date().toISOString();
  const event = {
    _links: {
      self: { href: `https://api.dwolla.com/events/${Utils.newID()}` },
      customer: { href: `https://api-sandbox.dwolla.com/customers/${customerId}` },
      resource: { href: `https://api.dwolla.com/transfers/${id}` },
      account: { href: `https://api.dwolla.com/accounts/${Utils.newID()}` },
    },
    id,
    created: now,
    topic,
    resourceId: transfer.ID,
    timestamp: now,
  };
  const body = JSON.stringify(event);
  const hash = createHmac("sha256", webhookSignSecret).update(body).digest("hex");
  return {
    context: null,
    headers: { "X-Request-Signature-SHA-256": hash },
    httpMethod: "post",
    resourcePath: null,
    resourceURI: null,
    requestBody: event,
  };
};

describe("Webhooks", { sequential: true }, () => {
  afterEach(() => {
    expect(
      Dwolla["_dwollaClient"],
      "Dwolla.getDwollaClient ALWAYS be mocked, so this value is never set",
    ).to.not.exist;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await MongoInstance.close();
  });

  describe("webhook endpoint", () => {
    beforeEach(() => {
      vi.spyOn(Dwolla, "getDwollaClient").mockResolvedValue({
        get: vi.fn(), // We won't need a return value, so just use a simple spy to check the call signature
      } as unknown as dwolla.Client);
    });

    describe("validation", () => {
      it("should accept a valid webhook", async () => {
        vi.spyOn(Dwolla, "getCustomer").mockResolvedValue(
          new ApiResponse(200, { id: fake.cid.ID() }),
        );
        vi.spyOn(Dwolla, "getFundingSource").mockResolvedValue(
          new ApiResponse(200, { id: fake.cid.ID() }),
        );
        const webhookEvent = mockWebhookEvent(DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED);
        const request = mockWebhookRequest(webhookSignSecret, webhookEvent);
        const loggerErrorSpy = vi.spyOn(logger, "error"); // logger spy to guarantee ctx.logger.error is never called.
        const response = await API.handleWebHooks(request, ctx);

        expect(response.statusCode).to.equal(204);
        expect(loggerErrorSpy, "expected no error logs to be generated").not.toHaveBeenCalled();
      });

      it("should retrieve the customer by the given customer id", async () => {
        const customerId = Utils.newID();
        const links = mockIHalLinks(customerId);
        const webhookEvent = mockWebhookEvent(DwollaEvent.CUSTOMER_CREATED, links);
        const expectedUrl = `${baseUrl}/customers/${customerId}`;
        const request = mockWebhookRequest(webhookSignSecret, webhookEvent);

        await API.handleWebHooks(request, ctx);

        const client = await Dwolla.getDwollaClient(ctx);
        const mockGet = client.get as unknown as MockInstance;
        expect(mockGet.mock.calls?.[0]?.[0]).to.equal(expectedUrl);
      });

      it("should reject a request that has no signature", async () => {
        const webhookEvent = mockWebhookEvent(DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED);
        const request = mockWebhookRequest(webhookSignSecret, webhookEvent);

        delete request.headers["X-Request-Signature-SHA-256"];

        const response = await unthrowAPIResponse(API.handleWebHooks.bind(API), request, ctx);

        expect(response.statusCode).to.equal(400);
      });

      it("should reject a request that has an invalid signature", async () => {
        const webhookEvent = mockWebhookEvent(DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED);
        const request = mockWebhookRequest(webhookSignSecret, webhookEvent);

        request.headers["X-Request-Signature-SHA-256"] = createHmac("sha256", "invalid-secret")
          .update(JSON.stringify(webhookEvent))
          .digest("hex");

        const response = await unthrowAPIResponse(API.handleWebHooks.bind(API), request, ctx);

        expect(response.statusCode).to.equal(400);
      });
    });
  });

  describe("webhook events", () => {
    describe("transfer events", () => {
      let mongo: MongoDwollaTransfer;

      beforeAll(async () => {
        await MongoTest.setupMongo(ctx);
        mongo = new MongoDwollaTransfer(ctx);
      });

      beforeEach(() => {
        vi.spyOn(Dwolla, "getDwollaClient").mockResolvedValue(
          new MockDwollaClient({ key: "", secret: "" }) as unknown as dwolla.Client,
        );
        vi.spyOn(Users, "getByID_private").mockResolvedValue(mockCenterUser());
        vi.spyOn(Organizations, "getOrganization").mockResolvedValue(mockCenterOrg());
        vi.spyOn(MongoNotification, "getOrgNotificationByOrgID").mockResolvedValue([]);
      });

      it("CUSTOMER_TRANSFER_CREATED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        const createdEvent = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_CREATED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(createdEvent, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Pending Payment");
      });
      it("CUSTOMER_TRANSFER_COMPLETED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        let event: Api.IRequest;

        event = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_CREATED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(event, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Pending Payment");

        event = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(event, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Paid - Direct");
      });
      it("CUSTOMER_BANK_TRANSFER_CANCELLED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        const createdEvent = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_BANK_TRANSFER_CANCELLED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(createdEvent, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Cancelled");
      });
      it("CUSTOMER_TRANSFER_CANCELLED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        const createdEvent = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_CANCELLED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(createdEvent, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Cancelled");
      });
      it("CUSTOMER_BANK_TRANSFER_CREATION_FAILED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        const createdEvent = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_BANK_TRANSFER_CREATION_FAILED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(createdEvent, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Error");
      });
      it("CUSTOMER_TRANSFER_FAILED", async () => {
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        const createdEvent = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_FAILED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(createdEvent, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Error");
      });
      it("Out of order processing of FAILED and COMPLETED should be FAILED", async () => {
        const earlyTimestamp = new Date().toISOString();
        const { transfer, id, customerId } = await createTransfer(ctx);
        await mongo.createTransfer(transfer);
        let dwollaTransfer: IDwollaTransfer;
        let event: Api.IRequest;
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Requested");
        event = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_FAILED,
          transfer,
          id,
          customerId,
        });
        await API.handleWebHooks(event, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Error");
        event = createStatusEvent({
          topic: DwollaEvent.CUSTOMER_TRANSFER_CREATED,
          transfer,
          id,
          customerId,
          timestamp: earlyTimestamp,
        });
        await API.handleWebHooks(event, ctx);
        dwollaTransfer = await mongo.findOneTransferByID(transfer.ID);
        expect(dwollaTransfer.status).to.equal("Payment Error");
      });
    });

    // FIXME: implement these
    describe("funding source events", () => {
      it("CUSTOMER_FUNDING_SOURCE_ADDED", { todo: true });
      it("CUSTOMER_FUNDING_SOURCE_UPDATED", { todo: true });
      it("CUSTOMER_MICRODEPOSITS_ADDED", { todo: true });
      it("CUSTOMER_MICRODEPOSITS_COMPLETED", { todo: true });
      it("CUSTOMER_MICRODEPOSITS_FAILED", { todo: true });
      it("CUSTOMER_FUNDING_SOURCE_VERIFIED", { todo: true });
      it("CUSTOMER_FUNDING_SOURCE_REMOVED", { todo: true });
      it("CUSTOMER_FUNDING_SOURCE_UNVERIFIED", { todo: true });
    });
  });
});
