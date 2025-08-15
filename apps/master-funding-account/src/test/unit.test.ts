import moment from "moment";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { ICardBalance, ICardProgram } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import type { IApiResponse, IPaginatedResponse } from "@core/common";
import type { IMFACardTransactionHistoryTransaction } from "@core/processor-client";
import { Expect, Mocks } from "@core/test-utils";
import { CardsDDL } from "@core/test-utils/src/DynamoSchemas";

import {
  sortAuthSettle,
  sortChronologically,
  type API,
  type IMFAActivityPaginatedResponse,
} from "../api";
import { ctx } from "./mocks";
import sortMe from "./sort-me.json";
import { dynamoHelper, getAPI, getOrg } from "./utils";

/*
	NOTE: Set the following to enable or disable testing against the legacy i2c test instance.
 */
const USE_I2C = false;

const api: API = getAPI(USE_I2C, ctx);

const { UnitTestRequest } = Mocks;

const unitTestOrgID = "UNIT_TEST_ORG";

const isAuthTransaction = (transaction: IMFACardTransactionHistoryTransaction) => {
  return Card.getMessageType(transaction.messageType) == "01";
};

const verifyResponseInDateRange = (
  from: moment.Moment,
  to: moment.Moment,
  response: IMFACardTransactionHistoryTransaction[],
) => {
  // verify postedDate within range
  for (const entry of response) {
    const entryDate = moment.utc(entry.postedDate);
    expect(entryDate.isBetween(from, to, "day", "[]"), entry.postedDate).to.be.true;
  }
};

describe("MasterFundingAccount", () => {
  beforeEach(async () => {
    await dynamoHelper.TearDownThenSetup(ctx, CardsDDL);
  });

  afterAll(async () => {
    await dynamoHelper.Cleanup();
  });

  describe("result sort", () => {
    it("should sort auth before settle", () => {
      const randomized = structuredClone(sortMe);
      // @ts-expect-error TS2345
      const sorted: IMFACardTransactionHistoryTransaction[] = sortAuthSettle(randomized);

      for (let i = 1; i < sorted.length; i++) {
        const after = sorted[i - 1];
        const before = sorted[i];
        // @ts-expect-error TS2345
        if (isAuthTransaction(before)) {
          // @ts-expect-error TS2345
          expect(isAuthTransaction(after)).to.be.true;
        }

        // @ts-expect-error TS18048
        console.log(`${i} ${after.transactionDate} ${before.transactionDate}`);
        // compare if they are in the same "group"
        // @ts-expect-error TS2345
        if (isAuthTransaction(before) == isAuthTransaction(after)) {
          // @ts-expect-error TS18048
          expect(moment(after.transactionDate).isSameOrAfter(before.transactionDate)).to.be.true;
        }
      }
    });

    it("should sort dates only", () => {
      const randomized = structuredClone(sortMe);
      // @ts-expect-error TS2345
      const sorted: IMFACardTransactionHistoryTransaction[] = sortChronologically(randomized);

      for (let i = 1; i < sorted.length; i++) {
        const after = sorted[i - 1];
        const before = sorted[i];

        // @ts-expect-error TS18048
        console.log(`${i} ${after.transactionDate} ${before.transactionDate}`);
        // @ts-expect-error TS18048
        expect(moment(after.transactionDate).isSameOrAfter(before.transactionDate)).to.be.true;
      }
    });
  });

  describe("GET /v3.0/{cardProgramInstanceID}/balance", () => {
    it("should fail with bad programID", async () => {
      const cardProgramID = "unknown";

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(api, "GET", "/v3.0/{cardProgramInstanceID}/balance", ctx);
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID };

      const response = (await request.send()) as IApiResponse<ICardBalance>;
      Expect.httpResponse(response, 400);
    });

    it("should work", async () => {
      const cardProgramID = "AG847%7CCG2C5";

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(api, "GET", "/v3.0/{cardProgramInstanceID}/balance", ctx);
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID };

      const response = (await request.send()) as IApiResponse<ICardBalance>;
      Expect.httpResponse(response, 200);
      expect(response.body!.balance).to.exist;
    });
  });

  describe("GET /v3.0/{cardProgramInstanceID}/activity", () => {
    it("should get with raw programID", async () => {
      const cardProgramID = "AG847%7CCG2C5";

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID };

      const response = (await request.send()) as IApiResponse;
      Expect.httpResponse(response, 200);
    });

    it("should succeed with date range within 45 days", async () => {
      // GET /v3.0/J-264%7CDCBFI/activity?from=2021-05-01T00:00:00-05:00&limit=25&status=posted,reversal,transactionfee&to=2021-12-13T23:59:59-06:00
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;
      const to = moment.utc();
      const from = moment.utc().subtract(44, "day");

      // request activity in this date range
      const uri = "/v3.0/{cardProgramInstanceID}/activity";
      const request = new UnitTestRequest(api, "GET", uri, ctx);
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = {
        orgid: unitTestOrgID,
        from: from.toISOString(),
        to: to.toISOString(),
      };

      const response = (await request.send()) as IApiResponse<
        IPaginatedResponse<IMFACardTransactionHistoryTransaction>
      >;
      Expect.httpResponse(response, 200);

      verifyResponseInDateRange(from, to, response.body!.items);
    });

    it("should filter out based on date range", async () => {
      // GET /v3.0/J-264%7CDCBFI/activity?from=2021-05-01T00:00:00-05:00&limit=25&status=posted,reversal,transactionfee&to=2021-12-13T23:59:59-06:00
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;
      const to = moment.utc().subtract(10, "day");
      const from = moment.utc().subtract(44, "day");

      // request activity in this date range
      const uri = "/v3.0/{cardProgramInstanceID}/activity";
      const request = new UnitTestRequest(api, "GET", uri, ctx);
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = {
        orgid: unitTestOrgID,
        from: from.toISOString(),
        to: to.toISOString(),
      };

      const response = (await request.send()) as IApiResponse<
        IPaginatedResponse<IMFACardTransactionHistoryTransaction>
      >;
      Expect.httpResponse(response, 200);

      verifyResponseInDateRange(from, to, response.body!.items);
    });

    it("should fail with date range over 45 days", async () => {
      // GET /v3.0/J-264%7CDCBFI/activity?from=2021-05-01T00:00:00-05:00&limit=25&status=posted,reversal,transactionfee&to=2021-12-13T23:59:59-06:00
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;
      const to = moment.utc();
      const from = moment.utc().subtract(46, "day");

      // request activity in this date range
      const uri = "/v3.0/{cardProgramInstanceID}/activity";
      const request = new UnitTestRequest(api, "GET", uri, ctx);
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = {
        orgid: unitTestOrgID,
        from: from.toISOString(),
        to: to.toISOString(),
      };

      const response = (await request.send()) as IApiResponse;
      Expect.httpResponse(response, 400);
    });

    it("should get default MFA activity", async () => {
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID };

      const response = (await request.send()) as IApiResponse<IMFAActivityPaginatedResponse>;
      Expect.httpResponse(response, 200);
      const { items, statementBalance, balance } = response.body!;
      expect(items).to.not.be.empty;
      expect(statementBalance).to.equal(50000);
      expect(balance).to.equal(50000);
      expect(items[0].userID).to.equal("59792727497425796a8136a3");
    });

    it("should get only pre-auth MFA activity", async () => {
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID, status: "pending" };

      const response = (await request.send()) as IApiResponse<{
        items: { messageType: string }[];
      }>;
      Expect.httpResponse(response, 200);
      const { items } = response.body!;
      expect(items).to.not.be.empty;
      for (const item of items) {
        expect(item.messageType).to.equal("0100");
      }
    });

    it("should get only posted MFA activity", async () => {
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID, status: "posted" };

      const response = (await request.send()) as IApiResponse<
        IPaginatedResponse<IMFACardTransactionHistoryTransaction>
      >;
      Expect.httpResponse(response, 200);
      const { items } = response.body!;
      expect(items).to.not.be.empty;
      for (const item of items) {
        expect(item.messageType).to.equal("0200");
      }
    });

    it("should get only pending and fee MFA activity", async () => {
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      const cardProgramID = cardPrograms[0]!.ID;

      //...send the transfer amount to the processor...
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgid: unitTestOrgID, status: "transactionfee,pending" };

      const response = (await request.send()) as IApiResponse<
        IPaginatedResponse<IMFACardTransactionHistoryTransaction>
      >;
      Expect.httpResponse(response, 200);
      const { items } = response.body!;
      expect(items).to.not.be.empty;
      for (const item of items) {
        expect(item.messageType).to.be.oneOf(["0100", "0722"]);
      }
    });

    it("should get paginated MFA activity", async () => {
      const getOrgRequest = getOrg(ctx, unitTestOrgID);
      const { cardPrograms } = (await getOrgRequest.send()) as { cardPrograms: ICardProgram[] };
      expect(cardPrograms).toHaveLength(1);
      const cardProgramID = cardPrograms[0]!.ID;

      // paginate
      let exhausted = false;
      let returnSet: { messageType: string }[] = [];
      let pages = 0;
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/activity",
        ctx,
      );
      request.pathParams = { cardProgramInstanceID: cardProgramID };
      request.queryParams = { orgID: unitTestOrgID, limit: 2, status: "pending,posted" };

      while (!exhausted && pages < 100) {
        const response = (await request.send()) as IApiResponse<
          IPaginatedResponse<IMFACardTransactionHistoryTransaction>
        >;
        Expect.httpResponse(response, 200);
        console.log(response.body);
        const { items, pagination: { offset, next } = {} } = response.body!;
        if (items.length > 0) {
          pages += 1;
          for (const item of items) {
            expect(item.messageType).to.be.oneOf(["0100", "0200"]);
          }

          returnSet = [...returnSet, ...items];
        } else {
          console.log(`Exiting loop early: no items, but next still has a value of: ${next}`);
          exhausted = true;
        }

        // Normally we'd just need to check for !next but the mock API calls usually just return a
        // fixed data set regardless of the pagination request. The offset refers to the last id
        // in the set, so we can exit the loop if it matches the previous loop.
        if (!next || !offset || offset == request.queryParams.offset) {
          exhausted = true;
        }
        request.queryParams.offset = offset;
      }
      console.log(
        `completed pagination with ${pages} pages and ${returnSet.length} items returned`,
      );
      console.log("return set: " + JSON.stringify(returnSet, null, 2));
    });
  });
});
