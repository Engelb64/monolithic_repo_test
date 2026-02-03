import { addHours, addSeconds, subDays, subHours, subSeconds } from "date-fns";
import * as _ from "lodash";
import { afterAll, describe, expect, vi } from "vitest";

import { Utils } from "@core/common";
import { toMongoUUID } from "@core/mongo";

import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { mockCenterTransfer } from "./utils";

describe(
  "Mongo Transfers",
  {
    // Parallel tests call restoreAllMocks and reset in-use mocks/spies for other tests.
    sequential: true,
  },
  () => {
    beforeEach(async (context) => {
      return await setup(context, { withMongo: true, logFileName: "unit-mongo-test.logs.json" });
    });
    afterAll(teardown);

    describe("MongoDwollaTransfer", () => {
      // TODO - unit test for prepare and process!!!
      it("Should prepare and process a transfer", { todo: true }, () => {
        expect(false).to.be.true;
      });

      it("should get transfer by ID", async ({ mongo, orgID }) => {
        const expectedTransfer = mockCenterTransfer(orgID);
        await mongo.createTransfer(expectedTransfer);
        const createdTransfer = await mongo.findOneTransferByID(expectedTransfer.ID);
        expect(_.omit(createdTransfer, "updatedDateTime")).to.deep.equal(
          _.omit(expectedTransfer, "updatedDateTime"),
        );
      });

      it("should find transfers for an org", async ({ mongo, orgID }) => {
        const expectedTransfer1 = mockCenterTransfer(orgID);
        const expectedTransfer2 = mockCenterTransfer(orgID);
        const expectedTransfer3 = mockCenterTransfer(orgID);

        await mongo.createTransfer(expectedTransfer1);
        await mongo.createTransfer(expectedTransfer2);
        await mongo.createTransfer(expectedTransfer3);

        const params = {
          offset: 0,
          limit: 50,
          pipeline: [{ "_id.orgID": toMongoUUID(orgID) }],
        };
        const result = await mongo.findTransfers(params);

        const expectedTransfers = [expectedTransfer1, expectedTransfer2, expectedTransfer3];

        expect(result.transfers.map((t) => _.omit(t, "updatedDateTime"))).to.deep.members(
          expectedTransfers.map((t) => _.omit(t, "updatedDateTime")),
        );
      });

      it("should find transfers for an expense", async ({ mongo, orgID }) => {
        const expenseID = Utils.newID();

        const expectedTransfer1 = mockCenterTransfer(orgID, {
          expenses: [{ ID: expenseID, amount: 14_00 }],
        });
        const expectedTransfer2 = mockCenterTransfer(orgID);
        const expectedTransfer3 = mockCenterTransfer(orgID);

        await mongo.createTransfer(expectedTransfer1);
        await mongo.createTransfer(expectedTransfer2);
        await mongo.createTransfer(expectedTransfer3);

        const result = await mongo.findTransfersByExpenseID(expenseID);
        expect(result).toHaveLength(1);
        expect(_.omit(result[0], "updatedDateTime")).to.deep.equal(
          _.omit(expectedTransfer1, "updatedDateTime"),
        );
      });

      it("should update a transfer by ID", async ({ mongo, orgID }) => {
        const expectedTransfer = mockCenterTransfer(orgID, { status: "Pending Payment" });
        const newStatus = "Payment Cancelled";

        const toUpdateDocSpy = vi.spyOn(mongo.transformer, "toUpdateDoc");
        const testDate = new Date();

        await mongo.createTransfer(expectedTransfer);
        await mongo.updateByID(expectedTransfer.ID, {
          $set: {
            status: newStatus,
            lastStatusEventDateTime: testDate,
          },
        });

        expect(toUpdateDocSpy).toHaveBeenCalledOnce();
        expect(
          toUpdateDocSpy.mock.calls[0]?.[0],
          "Should set _search.lastEventOrCreatedDate",
        ).toEqual(
          expect.objectContaining({
            $set: expect.objectContaining({ "_search.lastEventOrCreatedDate": testDate }),
          }),
        );

        const updatedTransfer = await mongo.findOneTransferByID(expectedTransfer.ID);

        expect(updatedTransfer).to.not.equal(null);
        expect(updatedTransfer.ID).to.equal(expectedTransfer.ID);
        expect(updatedTransfer.status).to.equal(newStatus);
      });

      it("should delete a transfer by ID", async ({ mongo, orgID }) => {
        const expectedTransfer = mockCenterTransfer(orgID);
        const transferID = expectedTransfer.ID;

        await mongo.createTransfer(expectedTransfer);

        const createdTransfer = await mongo.findOneTransferByID(transferID);
        expect(createdTransfer).to.not.be.null;

        await mongo.deleteTransferByID(transferID);

        const deletedTransfer = await mongo.findOneTransferByID(transferID);
        expect(deletedTransfer).to.be.null;
      });
    });

    describe("Aggregate Transfers", () => {
      const pendingRegularAmount = 1;
      const pendingRegularTransfer = (orgID: string) =>
        mockCenterTransfer(orgID, {
          totalAmount: pendingRegularAmount,
          batchID: Utils.newID(),
          status: "Pending Payment",
          createdDateTime: new Date().toISOString(),
          updatedDateTime: new Date().toISOString(),
          lastStatusEventDateTime: new Date().toISOString(),
        });

      const failedAmount = 10;
      const failedTransfer = (orgID: string) =>
        mockCenterTransfer(orgID, {
          totalAmount: failedAmount,
          status: "Payment Error",
          createdDateTime: new Date().toISOString(),
          updatedDateTime: new Date().toISOString(),
          lastStatusEventDateTime: new Date().toISOString(),
        });

      const successfulAmount = 1_00;
      const successfulTransfer = (orgID: string) =>
        mockCenterTransfer(orgID, {
          totalAmount: successfulAmount,
          status: "Paid - Direct",
          createdDateTime: new Date().toISOString(),
          updatedDateTime: new Date().toISOString(),
          lastStatusEventDateTime: new Date().toISOString(),
        });

      const retryAmount = 10_00;
      const retryTransfer = (orgID: string) => {
        return mockCenterTransfer(orgID, {
          totalAmount: retryAmount,
          status: "Pending Payment",
          retryOf: {
            transferID: Utils.newID(),
            createdDateTime: new Date().toISOString(),
            retryCount: 1,
          },
          createdDateTime: new Date().toISOString(),
          updatedDateTime: new Date().toISOString(),
          lastStatusEventDateTime: new Date().toISOString(),
        });
      };

      it("should sum successful, failed and retried transfers", async ({ mongo, orgID }) => {
        await mongo.createTransfer(failedTransfer(orgID));
        await mongo.createTransfer(failedTransfer(orgID));

        await mongo.createTransfer(successfulTransfer(orgID));
        await mongo.createTransfer(successfulTransfer(orgID));

        await mongo.createTransfer(retryTransfer(orgID));
        await mongo.createTransfer(retryTransfer(orgID));

        const aggregation = await mongo.sumTransfersRange(orgID, {
          from: subDays(new Date(), 1),
          to: new Date(),
        });
        const failureTotal = aggregation.find(({ status }) => status === "Payment Error");
        const successTotal = aggregation.find(({ status }) => status === "Paid - Direct");
        const retryTotal = aggregation.find(({ status }) => status === "Pending Payment");

        expect(aggregation.length).to.equal(3);

        expect(failureTotal).to.exist;
        // @ts-expect-error TS18048
        expect(failureTotal.totalAmount).to.equal(failedAmount * 2);

        expect(successTotal).to.exist;
        // @ts-expect-error TS18048
        expect(successTotal.totalAmount).to.equal(successfulAmount * 2);

        expect(retryTotal).to.exist;
        // @ts-expect-error TS18048
        expect(retryTotal.totalAmount).to.equal(retryAmount * 2);
      });

      it("should exclude regular transfers that are still pending payment", async ({
        mongo,
        orgID,
      }) => {
        // transfer that should not be included
        await mongo.createTransfer(pendingRegularTransfer(orgID));

        // two that should be included
        await mongo.createTransfer(successfulTransfer(orgID));
        await mongo.createTransfer(failedTransfer(orgID));

        const aggregation = await mongo.sumTransfersRange(orgID, {
          from: subDays(new Date(), 1),
          to: new Date(),
        });

        expect(aggregation.length).to.equal(2);
        expect(aggregation.find(({ status }) => status === "Pending Payment")).to.not.exist;
      });

      it("should include regular pending payment transfers if their batch ID is provided", async ({
        mongo,
        orgID,
      }) => {
        const batchID = Utils.newID();

        // two that should be included
        await mongo.createTransfer({ ...pendingRegularTransfer(orgID), batchID });
        await mongo.createTransfer({ ...pendingRegularTransfer(orgID), batchID });

        // two that should not
        await mongo.createTransfer({
          ...pendingRegularTransfer(orgID),
          totalAmount: pendingRegularAmount * 10,
          batchID: Utils.newID(),
        });

        await mongo.createTransfer({
          ...pendingRegularTransfer(orgID),
          totalAmount: pendingRegularAmount * 10,
          batchID: Utils.newID(),
        });

        const aggregation = await mongo.sumTransfersRange(orgID, {
          from: subDays(new Date(), 1),
          to: new Date(),
          batchID,
        });

        expect(aggregation.length).to.equal(1);
        // @ts-expect-error TS2532
        expect(aggregation[0].totalAmount).to.equal(pendingRegularAmount * 2);
      });

      it("should grab transfers (whose batch ID is not provide) only from a given time range", async ({
        mongo,
        orgID,
      }) => {
        const from = subDays(new Date(), 1);
        const to = new Date();
        const expectedAmount = 10;
        const unexpectedAmount = 1;

        const minTime = {
          ID: Utils.newID(),
          totalAmount: expectedAmount,
          lastStatusEventDateTime: from.toISOString(),
        };
        const midTime = {
          ID: Utils.newID(),
          totalAmount: expectedAmount,
          lastStatusEventDateTime: subHours(to, 2).toISOString(),
        };
        const maxTime = {
          ID: Utils.newID(),
          totalAmount: expectedAmount,
          lastStatusEventDateTime: subSeconds(to, 1).toISOString(),
        };

        // These transfers fall within the time window, and should get picked up
        await mongo.createTransfer({ ...successfulTransfer(orgID), ...minTime });
        await mongo.createTransfer({ ...failedTransfer(orgID), ...midTime });
        await mongo.createTransfer({ ...retryTransfer(orgID), ...maxTime });

        // falls just below time range (min time - 1 second)
        await mongo.createTransfer({
          ...successfulTransfer(orgID),
          totalAmount: unexpectedAmount,
          lastStatusEventDateTime: subSeconds(
            new Date(minTime.lastStatusEventDateTime),
            1,
          ).toISOString(),
        });

        // falls just above time range (max time + 1 second)
        await mongo.createTransfer({
          ...failedTransfer(orgID),
          totalAmount: unexpectedAmount,
          lastStatusEventDateTime: addSeconds(
            new Date(maxTime.lastStatusEventDateTime),
            1,
          ).toISOString(),
        });

        // falls way ourside time range (min time - 2 days)
        await mongo.createTransfer({
          ...retryTransfer(orgID),
          totalAmount: unexpectedAmount,
          lastStatusEventDateTime: subDays(
            new Date(minTime.lastStatusEventDateTime),
            2,
          ).toISOString(),
        });

        const aggregations = await mongo.sumTransfersRange(orgID, { from, to });

        expect(aggregations.length).to.equal(3);

        for (const { totalAmount } of aggregations) {
          expect(totalAmount).to.equal(expectedAmount);
        }
      });

      it("should grab transfers with the given batch ID, even if they are outside the given time range", async ({
        mongo,
        orgID,
      }) => {
        const from = subDays(new Date(), 1);
        const to = new Date();
        const batchID = Utils.newID();
        const expectedAmount = 12;

        // falls an hour after the "to" time
        await mongo.createTransfer({
          ...pendingRegularTransfer(orgID),
          batchID,
          totalAmount: expectedAmount,
          lastStatusEventDateTime: addHours(to, 1).toISOString(),
        });

        const aggregations = await mongo.sumTransfersRange(orgID, { from, to, batchID });

        expect(aggregations.length).to.equal(1);
        // @ts-expect-error TS2532
        expect(aggregations[0].totalAmount).to.equal(expectedAmount);
      });
    });
  },
);
