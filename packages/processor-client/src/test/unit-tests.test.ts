import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { ICardTransactionEventEnvelope } from "@core/comdata";

import { retryOperation } from "..";
import { i2cMsg } from "../classes/i2cmsg";
import { NotificationConverter } from "../classes/NotificationConverter";

describe("currencyConversion", () => {
  const inStrings = [
    "1.0",
    "-2.51",
    "1.00",
    "-3.14",
    "1800008989.50",
    "14.00",
    "36.52999999999999",
    "-136.52399999999999",
    "30000",
  ];
  const values = [100, -251, 100, -314, 180000898950, 1400, 3653, -13652, 3000000];
  const valueStrings = [
    "1.00",
    "-2.51",
    "1.00",
    "-3.14",
    "1800008989.50",
    "14.00",
    "36.53",
    "-136.52",
    "30000.00",
  ];

  const converted: number[] = [];

  it("should succeed", () => {
    _.each(inStrings, (s: string, index) => {
      const n = i2cMsg.i2cAmountToPennies(s);
      expect(n == values[index]).to.be.true;
      converted[index] = n;
    });
  });

  it("round trip", () => {
    _.each(converted, (n: number, index) => {
      const s = i2cMsg.penniesToDollarString(n);
      expect(s == valueStrings[index]).to.be.true;
    });
  });
});

describe("retryOperation", () => {
  it("Total attempts should be 1+ retry count and eventually fail", async () => {
    let attempts = 0;
    const mockOperation = () => {
      attempts++;
      throw "Oops!";
    };
    try {
      await retryOperation(mockOperation, () => true, 10, 5);
      expect(true).to.equal(false);
    } catch {
      expect(attempts).to.equal(6);
    }
  });

  it("Should eventually pass if operation succeeds before retries are exhausted", async () => {
    let attempts = 0;
    const mockOperation = () => {
      if (attempts++ >= 2) {
        return Promise.resolve("Yay!");
      }
      return Promise.reject("Oops!");
    };

    await retryOperation(mockOperation, () => true, 500, 3);
    expect(attempts).to.equal(3);
  });
});

const testWebhookEvent: ICardTransactionEventEnvelope = {
  env: "test",
  userID: "test-user-id",
  cardToken: "test-card",
  contentType: "test-content-type",
  content: {
    bin: "12435",
    type: "POST",
    approvalCode: 10,
    preAuthAmount: 20,
    postControlNumber: 10,
    postedAmount: 20,
    idMatchNumber: "test-id-match-number",
    reversalFlag: "N",
    transactionTime: "2001-01-20 00:00:00",
    authorizationTime: "2001-01-20 00:00:00",
    expirationDate: "2010-10-20",
    acquirerId: "test-acquirer-id",
    card: {
      employeeNumber: "test-emp-number",
      token: "test-card-token",
      cardHolderFirstName: "test-card-fname",
      cardHolderLastName: "test-card-lname",
      cardLastFour: "0987",
      misc1: "test-misk1",
      misc2: "test-misk2",
      bin: "test-bin",
    },
    merchant: {
      mcc: "test-mcc",
      name: "test-merchant-name",
      address: {
        addressLine1: "test-address",
        city: "test-city",
        state: "test-state",
        country: "test-country",
        zip: "test-zip",
      },
    },
    pos: {
      acceptorId: "test-acceptor-id",
      acceptLocation: "test-acceptor-location",
      entryType: 30,
      entryDescription: "test-entry-description",
    },
  },
  customer: {
    id: "test-customer-id",
    accountNumber: "test-account-number",
    name: "test-name",
    accountName: "test-account-name",
  },
};

describe("NotificationConverter", () => {
  it("should convert event", () => {
    const result = NotificationConverter.webhookToI2C(testWebhookEvent);
    expect(result).to.exist;
    if (!result) {
      // Can't use Expect.exists because it would be a circular dependency.
      throw new Error("This error should be unreachable because we expect result to exist.");
    }

    expect(result.Header.UserId).to.equal(testWebhookEvent.userID);
    expect(result.Transaction.MessageType).to.equal("0200");
    expect(result.Transaction.Date).to.equal("2001-01-20");
    expect(result.Transaction.Time).to.equal("00:00:00");
    expect(result.Transaction.Additional?.Data1).to.equal(testWebhookEvent.content.card.misc1);
    expect(result.Transaction.Additional?.Data2).to.equal(testWebhookEvent.content.card.misc2);
    expect(result.Transaction.CardAcceptor?.MerchantCode).to.equal(
      testWebhookEvent.content.pos.acceptorId,
    );
    expect(result.Transaction.CardAcceptor?.NameAndLocation).to.equal(
      testWebhookEvent.content.pos.acceptLocation,
    );
    expect(result.Transaction.CardAcceptor?.MerchantName).to.equal(
      testWebhookEvent.content.merchant.name,
    );
    expect(result.Transaction.CardAcceptor?.MerchantAddressLine1).to.exist;
    expect(result.Transaction.CardAcceptor?.MerchantAddressLine1).to.equal(
      testWebhookEvent.content.merchant.address?.addressLine1,
    );
    expect(result.Transaction.CardAcceptor?.MerchantCity).to.exist;
    expect(result.Transaction.CardAcceptor?.MerchantCity).to.equal(
      testWebhookEvent.content.merchant.address?.city,
    );
    expect(result.Transaction.CardAcceptor?.MerchantState).to.exist;
    expect(result.Transaction.CardAcceptor?.MerchantState).to.equal(
      testWebhookEvent.content.merchant.address?.state,
    );
    expect(result.Transaction.CardAcceptor?.MerchantZipCode).to.exist;
    expect(result.Transaction.CardAcceptor?.MerchantZipCode).to.equal(
      testWebhookEvent.content.merchant.address?.zip,
    );
    expect(result.Transaction.CardAcceptor?.MCC).to.equal(testWebhookEvent.content.merchant.mcc);
    expect(result.Transaction.CardAcceptor?.DeviceType).to.equal("30");
    expect(result.Transaction.TransactionId).to.equal(
      "test-card-token|test-id-match-number|10|POST|N|2001-01-20|00:00:00|2000",
    );
    expect(result.Transaction.TransactionType).to.equal("00");
    expect(result.Transaction.TransactionResponseCode).to.equal("00");
    expect(result.Transaction.RequestedAmount).to.equal(-2000);
    expect(result.Transaction.TransactionAmount).to.equal(-2000);
    expect(result.Transaction.RequestedAmountCurrency).to.equal(undefined);
    expect(result.Transaction.TransactionCurrency).to.equal(undefined);
    expect(result.Transaction.InterchangeFee).to.equal(0);
    expect(result.Transaction.PANEntryMode).to.equal(testWebhookEvent.content.pos.entryDescription);
    expect(result.Transaction.AuthorizationCode).to.equal("10");
    expect(result.Transaction.NetworkId).to.equal("Comdata");
    expect(result.Transaction.TransferID).to.equal(testWebhookEvent.content.idMatchNumber);
    expect(result.Card?.CardNo).to.equal(
      `5XXX-XXXX-XXXX-${testWebhookEvent.content.card.cardLastFour}`,
    );
    expect(result.Card?.CardProgramID).to.equal(
      `${testWebhookEvent.customer.accountNumber}|${testWebhookEvent.customer.id}`,
    );
    expect(result.Card?.CardReferenceID).to.equal(testWebhookEvent.content.card.token);
    expect(result.Card?.CustomerId).to.equal(testWebhookEvent.customer.id);
    expect(result.Card?.LastName).to.equal(
      `${testWebhookEvent.content.card.cardHolderFirstName} ${testWebhookEvent.content.card.cardHolderLastName}`,
    );
    expect(result.Card?.CardStatus).to.equal("ACTIVE");
  });
});
