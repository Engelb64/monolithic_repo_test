import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import { Organizations as OrganizationsSDK, type IOrganization } from "@core/center-sdk";
import type {
  ICardTransactionElement,
  ICardTransactionEventEnvelope,
  IEventHeader,
} from "@core/comdata";
import { Utils, type IContext } from "@core/common";

import { api, callAPI, Cards, ctx, Organizations, setup, SNS, Users } from "./setup-unit-tests";

const stuffEnvelope: (message: any) => ICardTransactionEventEnvelope = (message: any) => {
  const [element] = message.elements;
  const envelope: ICardTransactionEventEnvelope = {
    customer: message.customer,
    cardToken: element.card.token,
    contentType: element.type,
    env: ctx.env,
    userID: ctx.user.ID,
    content: element,
  };

  return envelope;
};

function createTestCard(localCtx: IContext, id: string) {
  const card = {
    ID: id,
    cardReferenceID: "222U24J3X7",
    orgID: localCtx.user.orgID,
    cardholderID: localCtx.user.ID,
    last4: "7231",
    cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
    type: "credit",
    statusCode: "Open",
    limit: 500,
  };
  Cards.allCards.push(card);
}

describe("Comdata Webhooks tests", () => {
  describe("Currency: default USD", () => {
    const testCardID: string = Utils.newID();

    setup(() => {
      // @ts-expect-error TS2322
      ctx.user = Users.allUsers.find((u) => u.firstName === "Spender");
      createTestCard(ctx, testCardID);
    });

    afterAll(() => {
      Cards.removeByID(testCardID);
    });

    it("Authorize event should create expense", async () => {
      const authEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "5a493004-9469-4c65-934e-23377f3d1728",
        creationTime: "2021-09-12 22:37:12.894000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-12 22:37:08.996024",
        },
        elements: [
          {
            bin: "12435",
            type: "AUTHORIZATION",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 0,
            postedAmount: 0,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-12 22:37:08.996024",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            merchant: {
              mcc: "5812",
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      // @ts-expect-error TS2339
      expect(authEvent.elements[0].currencyCode, "test data should not contain a currency code").to
        .not.exist;

      const envelope = stuffEnvelope(authEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = authEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(9571);
      expect(expenses[0].currencyCode).to.equal("USD");
    });

    it("Posted event should settle expense", async () => {
      const postEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "556d0612-060a-42dc-9bed-8d0886b9307b",
        creationTime: "2021-09-13 06:37:33.024000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-13 06:34:30.512392",
        },
        elements: [
          {
            bin: "12435",
            type: "POST",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 12345,
            postedAmount: 100.71,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-13 06:34:30.512392",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            merchant: {
              name: "HENRYS",
              mcc: "5812",
              address: {
                addressLine1: "54 NORTH MARKET STREET",
                city: "CHARLESTON",
                state: "SC",
                country: "USA",
                zip: "29401",
              },
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      // @ts-expect-error TS2339
      expect(postEvent.elements[0].currencyCode, "test data should not contain a currency code").to
        .not.exist;

      const envelope = stuffEnvelope(postEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = postEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(10071);
      expect(expenses[0].currencyCode).to.equal("USD");
      expect(expenses[0].relatedTransactions.length).to.equal(2);
      expect(expenses[0].relatedTransactions[1].postControlNumber).to.equal("12345");
    });
  });

  describe("Currency: org CAD", () => {
    let orgStub: MockInstance;

    const testCardID: string = Utils.newID();

    setup(() => {
      // @ts-expect-error TS2322
      ctx.user = Users.allUsers.find((u) => u.firstName === "Spender");
      createTestCard(ctx, testCardID);
    });

    afterAll(() => {
      Cards.removeByID(testCardID);
    });

    beforeEach(() => {
      const testOrg = Organizations.getOrg(ctx.user.orgID);
      testOrg.currencyCode = "CAD";
      // Messy to stub the static Organizations.getOrg so let's just stub the "real" version.
      orgStub = vi.spyOn(OrganizationsSDK, "getOrganization").mockImplementation(() => {
        return Promise.resolve(testOrg as unknown as IOrganization);
      });
    });

    afterEach(() => {
      orgStub.mockRestore();
    });

    it("Authorize event should create expense with CAD", async () => {
      const authEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "5a493004-9469-4c65-934e-23377f3d1728",
        creationTime: "2021-09-12 22:37:12.894000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-12 22:37:08.996024",
        },
        elements: [
          {
            bin: "12435",
            type: "AUTHORIZATION",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 0,
            postedAmount: 0,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-12 22:37:08.996024",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            merchant: {
              mcc: "5812",
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      // @ts-expect-error TS2339
      expect(authEvent.elements[0].currencyCode, "test data should not contain a currency code").to
        .not.exist;

      const envelope = stuffEnvelope(authEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = authEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(9571);
      expect(expenses[0].currencyCode).to.equal("CAD");
    });

    it("Posted event should settle expense", async () => {
      const postEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "556d0612-060a-42dc-9bed-8d0886b9307b",
        creationTime: "2021-09-13 06:37:33.024000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-13 06:34:30.512392",
        },
        elements: [
          {
            bin: "12435",
            type: "POST",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 12345,
            postedAmount: 100.71,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-13 06:34:30.512392",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            merchant: {
              name: "HENRYS",
              mcc: "5812",
              address: {
                addressLine1: "54 NORTH MARKET STREET",
                city: "CHARLESTON",
                state: "SC",
                country: "USA",
                zip: "29401",
              },
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      // @ts-expect-error TS2339
      expect(postEvent.elements[0].currencyCode, "test data should not contain a currency code").to
        .not.exist;

      const envelope = stuffEnvelope(postEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = postEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(10071);
      expect(expenses[0].currencyCode).to.equal("CAD");
      expect(expenses[0].relatedTransactions.length).to.equal(2);
      expect(expenses[0].relatedTransactions[1].postControlNumber).to.equal("12345");
    });
  });

  /**
   * Webhook transactions are not supposed to specify a currency, but our data structures still allow it.
   * This ensures that we do not regress on CIP-20 and start using it again.
   */
  describe("Currency: transaction currency is ignored", () => {
    const testCardID: string = Utils.newID();

    setup(() => {
      // @ts-expect-error TS2322
      ctx.user = Users.allUsers.find((u) => u.firstName === "Spender");
      createTestCard(ctx, testCardID);
    });

    afterAll(() => {
      Cards.removeByID(testCardID);
    });

    it("Authorize event should override EUR expense with default USD", async () => {
      const authEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "5a493004-9469-4c65-934e-23377f3d1728",
        creationTime: "2021-09-12 22:37:12.894000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-12 22:37:08.996024",
        },
        elements: [
          {
            bin: "12435",
            type: "AUTHORIZATION",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 0,
            postedAmount: 0,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-12 22:37:08.996024",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            transactionCurrency: "EUR",
            merchant: {
              mcc: "5812",
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      const envelope = stuffEnvelope(authEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = authEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(9571);
      expect(expenses[0].currencyCode).to.equal("USD");
    });

    it("Posted event should settle expense and ignore transactionCurrency", async () => {
      const postEvent: IEventHeader<ICardTransactionElement> = {
        event: "card-transaction-events",
        id: "556d0612-060a-42dc-9bed-8d0886b9307b",
        creationTime: "2021-09-13 06:37:33.024000",
        customer: {
          id: "CLSY9",
          name: "KICE INDUSTRIES",
          accountNumber: "H-243",
          accountName: "KICE INDUSTRIES INC",
        },
        metadata: {
          change: "card-transaction",
          changeType: "UPDATE",
          changeTime: "2021-09-13 06:34:30.512392",
        },
        elements: [
          {
            bin: "12435",
            type: "POST",
            approvalCode: 908339,
            preAuthAmount: 95.71,
            postControlNumber: 12345,
            postedAmount: 100.71,
            idMatchNumber: "04HHHK2SS0",
            reversalFlag: "N",
            transactionTime: "2021-09-13 06:34:30.512392",
            authorizationTime: "2021-09-12 22:37:08.968554",
            expirationDate: "2503",
            acquirerId: "010518",
            card: {
              employeeNumber: "222U24J3X7",
              token: "222U24J3X7",
              cardHolderFirstName: "TEST",
              cardHolderLastName: "USER",
              cardLastFour: "8339",
              misc1: "DEV:600BAF856D",
              misc2: "1703006A386BF6",
              bin: "556305",
            },
            transactionCurrency: "EUR",
            merchant: {
              name: "HENRYS",
              mcc: "5812",
              address: {
                addressLine1: "54 NORTH MARKET STREET",
                city: "CHARLESTON",
                state: "SC",
                country: "USA",
                zip: "29401",
              },
            },
            pos: {
              acceptorId: "000496245063888",
              acceptLocation: "HENRYS CHARLESTON SC",
              entryType: 90,
              entryDescription: "SWIPED TRANSACTION",
            },
          },
        ],
      };

      const envelope = stuffEnvelope(postEvent);

      await SNS.sendWebhookMessage(api, envelope); //, 'aws:sns', `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`);

      await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
      // @ts-expect-error TS2532
      const [{ idMatchNumber }] = postEvent.elements;

      const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

      expect(expenses.length).to.equal(1);
      expect(expenses[0].amount).to.equal(10071);
      expect(expenses[0].currencyCode).to.equal("USD");
      expect(expenses[0].relatedTransactions.length).to.equal(2);
      expect(expenses[0].relatedTransactions[1].postControlNumber).to.equal("12345");
    });
  });
});
