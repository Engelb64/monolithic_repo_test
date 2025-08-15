import AWS from "aws-sdk";
import _ from "lodash";
import moment from "moment";
import { beforeAll, describe, expect, it } from "vitest";

import type { ICardProgramInstance } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import type { IPaginatedResponse, IUserExternal } from "@core/common";
import type { IMFACardTransactionHistoryTransaction } from "@core/processor-client";
import {
  Expect,
  getAuthToken,
  MasterFundingAccount,
  Mocks,
  Organizations,
  TestCredentials,
  Users,
} from "@core/test-utils";

import swagger from "../swagger.json";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "master-funding-account-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
});

let fmToken: string;
let fm: IUserExternal;
let fmCardProgramID: string;

AWS.config.credentials = new AWS.SharedIniFileCredentials({ profile: environment });

const isAuthTransaction = (transaction: IMFACardTransactionHistoryTransaction) => {
  return Card.getMessageType(transaction.messageType) == "01";
};

describe("MasterFundingAccount 3.0", { skip: true, timeout: 30_000, retry: 2 }, () => {
  beforeAll(async () => {
    fmToken = await getAuthToken(ctx, TestCredentials.centerCredit.FM);
    fm = await Users.getMe(environment, "v3.0", fmToken);
    Expect.exists(fm.ID, "should get FM ID");
  });

  it("should get Card Program", async () => {
    const response = await Organizations.getCardPrograms(environment, "v3.0", fm.orgID, fmToken);
    Expect.axiosSuccess<IPaginatedResponse<ICardProgramInstance>>(response);
    const cardProgram = response.data.items[0]!;
    expect(cardProgram).to.exist;
    fmCardProgramID = cardProgram.ID;
  });

  // Actual tests

  it("should get MFA balance", async () => {
    const mfa = new MasterFundingAccount(environment, "v3.0", fmToken);

    const response = await mfa.getMFABalance(fmCardProgramID);

    expect(response.data.balance).to.exist;
    expect(_.isNumber(response.data.balance)).to.be.true;
  });

  it("should get MFA activity - defaults", async () => {
    const mfa = new MasterFundingAccount(environment, "v3.0", fmToken);

    const response = await mfa.getMFAActivity(fmCardProgramID, "showpendingfirst=true");

    Expect.validSchema(response.data, swagger.definitions, "PaginatedMFAActivity");
    expect(response.data.balance).to.exist;
    expect(response.data.statementBalance).to.exist;

    const transactions = response.data.items;

    expect(transactions).to.exist;
    if (transactions.length) {
      for (let i = 1; i < transactions.length; i++) {
        const after = transactions[i - 1];
        const before = transactions[i];
        if (isAuthTransaction(before)) {
          expect(isAuthTransaction(after)).to.be.true;
        }

        console.log(`${i} ${after.transactionDate} ${before.transactionDate}`);
        // compare if they are in the same "group"
        if (isAuthTransaction(before) == isAuthTransaction(after)) {
          expect(moment(after.transactionDate).isSameOrAfter(before.transactionDate)).to.be.true;
        }
      }
    }
  });

  it("should get MFA activity - date range", async () => {
    const mfa = new MasterFundingAccount(environment, "v3.0", fmToken);

    // 4 days ago to yesterday
    const from = moment.utc().subtract(24, "days");
    const to = moment.utc().subtract(1, "days");

    const queryParams = `showpendingfirst=true&from=${from.toISOString()}&to=${to.toISOString()}`;
    const response = await mfa.getMFAActivity(fmCardProgramID, queryParams);

    Expect.validSchema(response.data, swagger.definitions, "PaginatedMFAActivity");
    expect(response.data.balance).to.exist;
    expect(response.data.statementBalance).to.exist;

    const transactions = response.data.items;

    expect(transactions).to.exist;
    if (transactions.length) {
      for (let i = 1; i < transactions.length; i++) {
        const after = transactions[i - 1];
        const before = transactions[i];
        if (isAuthTransaction(before)) {
          expect(isAuthTransaction(after)).to.be.true;
        }

        console.log(`${i} ${after.transactionDate} ${before.transactionDate}`);
        // compare if they are in the same "group"
        if (isAuthTransaction(before) == isAuthTransaction(after)) {
          expect(moment(after.transactionDate).isSameOrAfter(before.transactionDate)).to.be.true;
        }
      }
    }
  });

  it("should get MFA activity - only pre-auth", async () => {
    const mfa = new MasterFundingAccount(environment, "v3.0", fmToken);

    const response = await mfa.getMFAActivity(fmCardProgramID, "status=pending");

    Expect.validSchema(response.data, swagger.definitions, "PaginatedMFAActivity");
    expect(response.data.balance).to.exist;
    expect(response.data.statementBalance).to.exist;

    const transactions = response.data.items;

    expect(transactions).to.exist;

    if (transactions.length) {
      expect(transactions.length > 0).to.be.true;

      for (const transaction of transactions) {
        expect(transaction.messageType).to.be.oneOf(["0100", "0120"]);
      }
    }
  });

  it("should get card activity between hours", async () => {
    let fromValue = encodeURIComponent("2019-01-25T00:00:00-08:00");
    let toValue = encodeURIComponent("2019-01-26T23:59:59-08:00");
    let queryParam = "from=" + fromValue + "&to=" + toValue;

    const mfa = new MasterFundingAccount(environment, "v3.0", fmToken);
    const response = await mfa.getMFAActivity(fmCardProgramID, queryParam);
    Expect.axiosSuccess<IPaginatedResponse<IMFACardTransactionHistoryTransaction>>(response);
    const transactions = response.data.items;
    let transactionCount = 0;

    // Testing transactions for hours range
    transactions.forEach((transaction) => {
      if (
        moment
          .utc(transaction.transactionDate)
          .isBetween(
            moment.utc("2019-01-25T11:06:00-08:00"),
            moment.utc("2019-01-25T11:07:00-08:00"),
            null,
            "[]",
          )
      ) {
        transactionCount++;
      }
    });

    fromValue = encodeURIComponent("2019-01-25T11:06:00-08:00");
    toValue = encodeURIComponent("2019-01-25T11:07:00-08:00");
    queryParam = "from=" + fromValue + "&to=" + toValue;
    const response2 = await mfa.getMFAActivity(fmCardProgramID, queryParam);
    Expect.axiosSuccess<IPaginatedResponse<IMFACardTransactionHistoryTransaction>>(response2);

    if (response2.data.items) {
      expect(response2.data.items).to.have.lengthOf(transactionCount);
    }
  });

  it("should get MFA activity paging", { timeout: 20_000 }, async () => {
    const pageLimit = 5; // don't timeout the test
    const limit = 4;
    let offset: string | null = null;
    let queryParams = "";
    const byID = {};
    const responses = {};
    let activity: Record<string, string>[] = [];
    let finished = false;
    let page = 0;

    const getParams = () => {
      let q = `limit=${limit}`;
      if (offset) {
        q += `&offset=${offset}`;
      }
      return q;
    };

    let lastOffset = "not an offset";

    const service = new MasterFundingAccount(environment, "v3.0", fmToken);

    do {
      expect(offset != lastOffset).to.be.true;
      // @ts-expect-error TS2322
      lastOffset = offset;

      queryParams = getParams();
      const response = await service.getMFAActivity(fmCardProgramID, queryParams);
      Expect.axiosSuccess<IPaginatedResponse<Record<string, string>>>(response);

      const { items, pagination } = response.data;
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThanOrEqual(limit);
      if (!items) {
        throw new Error("items should exist; stop typescript complaining");
      }

      responses[page] = items;
      activity = [...activity, ...items];

      for (const item of items) {
        expect(item.ID).to.exist;
        if (byID[item.ID!]) {
          console.error("same id arriving multiple times: " + item.ID);
        }
        byID[item.ID!] = item;
      }

      offset = pagination.offset!;
      console.log("offset: " + offset);
      finished = _.isEmpty(items) || !offset;
      page += 1;
    } while (!finished && page < pageLimit);

    console.log(`finished pagination with ${page} pages containing ${activity.length} items`);
    const uniqueItems = _.uniqBy(activity, "ID");
    expect(uniqueItems).to.have.lengthOf(activity.length);
  });
});
