import _ from "lodash";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  Expenses as ExpenseService,
  WebhookTransactions,
  type ISmartReceiptsRecord,
} from "@core/center-sdk";
import { Utils } from "@core/common";
import type { MockSQSClient } from "@core/test-utils";
import type { MockEventStoreV1 } from "@core/test-utils/src/Mocks";

import { consolidateMatchedExpenses, ExpenseMatcher } from "../ExpenseMatcher";
import {
  mockAirfareExpenses,
  mockAirfareExpenses2,
  mockLevel2AirfareData,
  mockLevel2AirfareData2,
} from "./mockAirfareMessages";
import { mockLevel2Expense, mockLevel2ForexData } from "./mockForexMessage";
import { airfareSQSSample } from "./mockSqsMessages";
import { api, ctx, setup, SQS } from "./setup-unit-tests";

describe("Expense Correlator", function () {
  beforeEach(setup);

  describe("should try to correlate expenses from SQS queue", function () {
    it("consumes SQS event and writes level2datamatched event", async function () {
      const expenseSummary: ISmartReceiptsRecord = JSON.parse(
        airfareSQSSample?.Records[0]?.body ?? "",
      );
      expenseSummary.ID = Utils.newID();
      const spy = vi.spyOn(ExpenseMatcher, "match");
      spy.mockImplementationOnce(() => Promise.resolve([expenseSummary]));

      const result = await SQS.sendToLambda(api, airfareSQSSample);
      expect(result.batchItemFailures).to.have.lengthOf(0);

      const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
      expect(eventStore.events.length).to.be.greaterThan(0);
      const lastEvent = eventStore.events.at(-1);
      expect(lastEvent?.entityType).to.equal("expense");
      expect(lastEvent?.eventType).to.equal("level2datamatched");
      expect(lastEvent?.data.ID).to.equal(expenseSummary.ID);
    });
    // TODO: need to figure out why SQS is not sending
    it("sends out SQS message after finding a match", async function () {
      const receiptsDataProcessorClient = ctx.params!.ReceiptsDataProcessorClient as MockSQSClient;
      receiptsDataProcessorClient.queuedRecords = [];

      const expenseSummary: ISmartReceiptsRecord = JSON.parse(
        airfareSQSSample?.Records[0]?.body ?? "",
      );
      expenseSummary.ID = Utils.newID();
      const spy = vi.spyOn(ExpenseMatcher, "match");
      spy.mockImplementationOnce(() => Promise.resolve([expenseSummary]));

      const result = await SQS.sendToLambda(api, airfareSQSSample);
      expect(result.batchItemFailures).to.have.lengthOf(0);
      expect(receiptsDataProcessorClient).toHaveLength(1);
    });
    // This test was added based on data that failed to be handled properly
    // after multi-airfare support was added.
    it("should handle forex event", async function () {
      vi.spyOn(ExpenseService, "get").mockResolvedValueOnce({
        items: [mockLevel2Expense],
        pagination: {} as any,
      });
      vi.spyOn(WebhookTransactions, "getWebhooksByTransactionID").mockResolvedValueOnce([
        /* empty array is ok here */
      ]);
      const result = await SQS.sendToLambda(api, mockLevel2ForexData);
      expect(result.batchItemFailures).to.have.lengthOf(0);

      const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
      expect(eventStore.events.length).to.be.greaterThan(0);
      const lastEvent = eventStore.events.at(-1);
      expect(lastEvent?.entityType).to.equal("expense");
      expect(lastEvent?.eventType).to.equal("level2datamatched");
      expect(lastEvent?.data.ID).to.equal(mockLevel2Expense.ID);
    });
  });

  describe("should handle travel level2data", function async() {
    const mockLevel2AirfareDataZeroTotalFare = _.cloneDeep(mockLevel2AirfareData);
    mockLevel2AirfareDataZeroTotalFare?.level2Data?.airfare?.map(
      (airfare) => (airfare.totalFare = 0),
    );
    const mockLevel2AirfareData2ZeroTotalFare = _.cloneDeep(mockLevel2AirfareData2);
    mockLevel2AirfareData2ZeroTotalFare?.level2Data?.airfare?.map(
      (airfare) => (airfare.totalFare = 0),
    );
    it("should filter multi-match expenses properly", async function () {
      const result = await ExpenseMatcher.matchExpenses({
        ctx,
        summary: mockLevel2AirfareData,
        expenses: mockAirfareExpenses,
        webhooks: [],
      });
      expect(result.length).to.equal(3);
    });

    it("should split multi airfare expenses", async function () {
      const result = await consolidateMatchedExpenses({
        expenseSummary: mockLevel2AirfareData,
        expenses: mockAirfareExpenses,
        allExpenses: mockAirfareExpenses,
        ctx,
      });
      expect(result.length).to.equal(3);
      expect(result[0]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[1]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[2]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[0]?.level2Data?.airfare).to.not.deep.equal(result[1]?.level2Data?.airfare);
      expect(result[1]?.level2Data?.airfare).to.not.deep.equal(result[2]?.level2Data?.airfare);
    });

    it("should split multi airfare expenses with different amounts", async function () {
      const result = await consolidateMatchedExpenses({
        expenseSummary: mockLevel2AirfareData2,
        expenses: mockAirfareExpenses2,
        allExpenses: mockAirfareExpenses2,
        ctx,
      });
      expect(result.length).to.equal(3);
      result.forEach((expense) => {
        expect(expense?.level2Data?.airfare?.length).to.equal(1);
        const l2airfare = expense?.level2Data?.airfare ?? [];
        switch (expense.ID) {
          case "620d3b04-0f9f-48c3-bfb5-ed7dbcc4d732":
            expect(Number(l2airfare[0]?.totalFare)).to.equal(50000);
            break;
          case "5bf7f46f-cd97-4829-b089-b75f483c29fe":
            expect(Number(l2airfare[0]?.totalFare)).to.equal(20000);
            break;
          case "201d25c6-ea91-4f6e-87a1-efa4bf2ec9e8":
            expect(Number(l2airfare[0]?.totalFare)).to.equal(30000);
            break;
          default:
            expect(false, "Unknown expense matched. Fix test data!").to.be.true;
        }
      });
    });

    it("should filter multi-match expenses properly for expenses with level 2 data total fare of 0", async function () {
      const result = await ExpenseMatcher.matchExpenses({
        ctx,
        summary: mockLevel2AirfareData,
        expenses: mockAirfareExpenses,
        webhooks: [],
      });
      expect(result.length).to.equal(3);
    });

    it("should split multi airfare expenses with level 2 data total fare of 0", async function () {
      const result = await consolidateMatchedExpenses({
        expenseSummary: mockLevel2AirfareDataZeroTotalFare,
        expenses: mockAirfareExpenses,
        allExpenses: mockAirfareExpenses,
        ctx,
      });
      expect(result.length).to.equal(3);
      expect(result[0]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[1]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[2]?.level2Data?.airfare?.length).to.equal(1);
      expect(result[0]?.level2Data?.airfare).to.not.deep.equal(result[1]?.level2Data?.airfare);
      expect(result[1]?.level2Data?.airfare).to.not.deep.equal(result[2]?.level2Data?.airfare);
    });

    it("should split multi airfare expenses with different amounts with level 2 data total fare of 0", async function () {
      const result = await consolidateMatchedExpenses({
        expenseSummary: mockLevel2AirfareData2ZeroTotalFare,
        expenses: mockAirfareExpenses2,
        allExpenses: mockAirfareExpenses2,
        ctx,
      });
      expect(result.length).to.equal(3);
      result.forEach((expense) => {
        expect(expense?.level2Data?.airfare?.length).to.equal(1);
        expect(Number(expense?.product[0]?.price)).to.equal(200);
        expect(Number(expense?.product[1]?.price)).to.equal(500);
        expect(Number(expense?.product[2]?.price)).to.equal(300);
      });
    });
  });
});
