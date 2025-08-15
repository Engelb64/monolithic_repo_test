import _ from "lodash";
import { describe, expect } from "vitest";

import { BookingType, type IMerchant } from "@core/center-sdk";
import { CIDError } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect, testLog, type MockSQSClient } from "@core/test-utils";

import { MongoMerchant, SORT_FIELD } from "../MongoMerchant";
import { merchantCollection } from "../schema";
import { beforeEach, it, setup } from "./setup-unit-tests";

const testMerchant = fake.merchant.merchant({ numMergedIDs: 2 });

const testNotSearchableMerchant = fake.merchant.merchant({ searchable: false });

const testHotelTravelMerchant: IMerchant = {
  ID: fake.cid.ID(),
  name: "Noble House Hotels and Resorts",
  mcc: "7011",
  searchable: true,
  notes: "",
  keywords: ["nc"],
  mergedIDs: [],
  bookingType: BookingType.hotel,
  hotel: [
    {
      chainCode: "NC",
      chainName: "Noble House Hotels and Resorts",
    },
  ],
};

const testAirfareTravelMerchant: IMerchant = {
  ID: fake.cid.ID(),
  name: "National Jet Systems",
  mcc: "4511",
  searchable: true,
  notes: "",
  keywords: ["national jet", "nc"],
  mergedIDs: [],
  bookingType: BookingType.airfare,
  airfare: [
    {
      IATA: "NC",
      ICAO: "NJS",
      callSign: "NATIONAL JET",
      countryCode: "AU",
      isActive: true,
    },
  ],
};

const seededMerchants = [
  testMerchant,
  testNotSearchableMerchant,
  testHotelTravelMerchant,
  testAirfareTravelMerchant,
] as const;

describe("Mongo Merchants", () => {
  describe("Helpers", () => {
    it("SORT_FIELD should be name", () => {
      // Do not change this value without testing/updating things like buildOffset() to account for non-string sort fields
      expect(SORT_FIELD, "SORT_FIELD should be 'name'").toEqual("name");
    });
    it("buildOffset with string key", () => {
      const fakeMerchant = { ID: "testID", name: "testName" } as IMerchant;
      const offset = MongoMerchant.buildOffset(fakeMerchant);
      expect(offset).toEqual(`${fakeMerchant.name}|${fakeMerchant.ID}`);
    });
  });

  describe("Queries", () => {
    beforeEach(async (context) => {
      const runAfter = await setup(context, { withMongo: [merchantCollection] });

      context.mongoMerchant = new MongoMerchant(context.ctx);

      // And then seed our test merchant
      try {
        for (const merchant of seededMerchants) {
          await context.mongoMerchant.createMerchantIfMissing(merchant);
        }
      } catch (err) {
        const error = CIDError.exposeErrorProperties(err);
        testLog({ error: JSON.stringify(error, undefined, 2) });
        throw error;
      }

      return runAfter;
    });

    describe("Create, retrieve, and delete Merchant", () => {
      it("should create a new merchant", async ({ mongoMerchant }) => {
        // Note: This also exercises the createMerchantIfMissing() call in beforeEach()

        const fakeMerchant = fake.merchant.merchant();
        const origName = fakeMerchant.name;
        fakeMerchant.name = "   " + fakeMerchant.name + "   ";
        await mongoMerchant.createMerchantIfMissing(fakeMerchant);

        let merchant = await mongoMerchant.getMerchantByID(fakeMerchant.ID);
        Expect.exists(merchant);
        expect(merchant.ID).to.equal(fakeMerchant.ID);
        expect(merchant.name, "new merchant name should have trimmed whitespace").to.equal(
          origName,
        );

        // Try again to ensure we allow duplicates (CV3-22961)
        const secondFake = _.omit(_.cloneDeep(fakeMerchant), ["ID"]);
        await mongoMerchant.createMerchantIfMissing(secondFake);

        merchant = await mongoMerchant.getMerchantByID(fakeMerchant.ID);
        Expect.exists(merchant);
        expect(merchant.ID).to.equal(fakeMerchant.ID);
        expect(merchant.name, "new merchant name should have trimmed whitespace").to.equal(
          origName,
        );
      });

      it("should get merchant by ID", async ({ mongoMerchant }) => {
        let merchant = await mongoMerchant.getMerchantByID(testMerchant.ID);
        Expect.exists(merchant);
        expect(merchant.ID).to.equal(testMerchant.ID);
        expect(merchant.name).to.equal(testMerchant.name);

        merchant = await mongoMerchant.getMerchantByID(testNotSearchableMerchant.ID);
        Expect.exists(merchant);
        expect(merchant.ID).to.equal(testNotSearchableMerchant.ID);
        expect(merchant.name).to.equal(testNotSearchableMerchant.name);
      });

      describe("findMerchants", function () {
        it("should get merchant by querying all merchants", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({ searchAll: true });
          expect(merchants.items.length).to.equal(seededMerchants.length);
          const merchantPairs = merchants.items.map((m) => [m.ID, m.name]);
          expect(merchantPairs).to.deep.include.members([
            [testMerchant.ID, testMerchant.name],
            [testNotSearchableMerchant.ID, testNotSearchableMerchant.name],
          ]);
        });

        it("should search by mcc", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({ mcc: "4511" });
          expect(merchants.items.length).to.equal(1);
          const merchant = merchants.items[0]!;
          expect(merchant.name).to.equal(testAirfareTravelMerchant.name);
          expect(merchant.ID).to.equal(testAirfareTravelMerchant.ID);
        });

        it("should search by name", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({
            prefix: testAirfareTravelMerchant.name,
          });

          expect(merchants.items.length).to.equal(1);
          const merchant = merchants.items[0]!;
          expect(merchant.name).to.equal(testAirfareTravelMerchant.name);
          expect(merchant.ID).to.equal(testAirfareTravelMerchant.ID);
        });

        it("should search by kewords", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({ keywords: ["nc"] });

          expect(merchants.items.length).to.equal(2);
          const ms = merchants.items.map((item) => item.ID);
          expect(ms).to.contain(testAirfareTravelMerchant.ID);
          expect(ms).to.contain(testHotelTravelMerchant.ID);
        });

        it("should find keywords in name or keywords", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({
            keywords: [testAirfareTravelMerchant.name],
          });

          expect(merchants.items.length).to.equal(1);
          const merchant = merchants.items[0]!;
          expect(merchant.ID).to.equal(testAirfareTravelMerchant.ID);
          expect(merchant.keywords).to.not.contain(testAirfareTravelMerchant.name);
        });

        it("should search by bookingType", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({
            keywords: ["nc"],
            bookingType: BookingType.airfare,
          });
          expect(merchants.items.length).to.equal(1);
          const merchant = merchants.items[0]!;
          expect(merchant.name).to.equal(testAirfareTravelMerchant.name);
          expect(merchant.ID).to.equal(testAirfareTravelMerchant.ID);
        });

        it("should use case-insenstive by default", async ({ mongoMerchant }) => {
          const merchants = await mongoMerchant.findMerchants({
            keywords: ["NC"],
            bookingType: BookingType.airfare,
          });
          expect(merchants.items.length).to.equal(1);
          const merchant = merchants.items[0]!;
          expect(merchant.name).to.equal(testAirfareTravelMerchant.name);
          expect(merchant.ID).to.equal(testAirfareTravelMerchant.ID);
        });
      });

      it("should delete merchant", async ({ mongoMerchant }) => {
        await mongoMerchant.deleteMerchant(testMerchant.ID);
        const merchant = await mongoMerchant.getMerchantByID(testMerchant.ID);
        expect(merchant).to.be.null;
      });

      it("should get merchant by mergedID", async ({ mongoMerchant }) => {
        const merchant = await mongoMerchant.getMerchantByID(testMerchant.mergedIDs![0]!);
        Expect.exists(merchant);
        expect(merchant.ID).to.equal(testMerchant.ID);
        expect(merchant.name).to.equal(testMerchant.name);
      });

      it("should get merchant by name", async ({ mongoMerchant }) => {
        let merchant: IMerchant | null;

        // Search by name regardless of searchable flag
        for (const searchMerchant of [testMerchant, testNotSearchableMerchant]) {
          merchant = await mongoMerchant.getMerchantByName(searchMerchant.name);
          expect(merchant?.ID, "should find merchant with same case name").to.equal(
            searchMerchant.ID,
          );
          expect(merchant?.name).to.equal(searchMerchant.name);

          merchant = await mongoMerchant.getMerchantByName("   " + searchMerchant.name + "   ");
          expect(merchant?.ID, "should find merchant with spaces around name").to.equal(
            searchMerchant.ID,
          );
          expect(merchant?.name).to.equal(searchMerchant.name);

          merchant = await mongoMerchant.getMerchantByName(searchMerchant.name.toLowerCase());
          expect(merchant?.ID, "should find merchant with lower case name").to.equal(
            searchMerchant.ID,
          );
          expect(merchant?.name).to.equal(searchMerchant.name);

          merchant = await mongoMerchant.getMerchantByName(searchMerchant.name.toUpperCase());
          expect(merchant?.ID, "should find merchant with upper case name").to.equal(
            searchMerchant.ID,
          );
          expect(merchant?.name).to.equal(searchMerchant.name);
        }

        // Searchable merchant

        merchant = await mongoMerchant.getMerchantByName(testMerchant.name, false);
        expect(merchant, "should not find searchable merchant looking for searchable=false").to.be
          .null;

        merchant = await mongoMerchant.getMerchantByName(testMerchant.name, true);
        expect(merchant?.ID, "should find searchable merchant with same case name").to.equal(
          testMerchant.ID,
        );
        expect(merchant?.name).to.equal(testMerchant.name);

        merchant = await mongoMerchant.getMerchantByName(testMerchant.name.toLowerCase(), true);
        expect(merchant?.ID, "should find searchable merchant with lower case name").to.equal(
          testMerchant.ID,
        );
        expect(merchant?.name).to.equal(testMerchant.name);

        merchant = await mongoMerchant.getMerchantByName(testMerchant.name.toUpperCase(), true);
        expect(merchant?.ID, "should find searchable merchant with upper case name").to.equal(
          testMerchant.ID,
        );
        expect(merchant?.name).to.equal(testMerchant.name);

        // Not-searchable merchant

        merchant = await mongoMerchant.getMerchantByName(testNotSearchableMerchant.name, true);
        expect(merchant, "should not find non-searchable merchant looking for searchable=true").to
          .be.null;

        merchant = await mongoMerchant.getMerchantByName(testNotSearchableMerchant.name, false);
        expect(merchant?.ID, "should find not-searchable merchant with same case name").to.equal(
          testNotSearchableMerchant.ID,
        );
        expect(merchant?.name).to.equal(testNotSearchableMerchant.name);

        merchant = await mongoMerchant.getMerchantByName(
          testNotSearchableMerchant.name.toLowerCase(),
          false,
        );
        expect(merchant?.ID, "should find not-searchable merchant with lower case name").to.equal(
          testNotSearchableMerchant.ID,
        );
        expect(merchant?.name).to.equal(testNotSearchableMerchant.name);

        merchant = await mongoMerchant.getMerchantByName(
          testNotSearchableMerchant.name.toUpperCase(),
          false,
        );
        expect(merchant?.ID, "should find not-searchable merchant with upper case name").to.equal(
          testNotSearchableMerchant.ID,
        );
        expect(merchant?.name).to.equal(testNotSearchableMerchant.name);
      });
    });

    describe("Update Merchant", () => {
      it("should update merchant with a new name", async ({ mongoMerchant }) => {
        const newName = fake.company.name();
        await mongoMerchant.updateMerchant(testMerchant.ID, { $set: { name: newName } });
        const merchant = await mongoMerchant.getMerchantByID(testMerchant.ID);
        // @ts-expect-error TS18047
        expect(merchant.ID).to.equal(testMerchant.ID);
        // @ts-expect-error TS18047
        expect(merchant.name).to.equal(newName);
      });
    });

    describe(
      "Logo",
      {
        // FIXME: explain why this is disabled
        skip: true,
      },
      () => {
        it("should update merchant logo", async ({ api, ctx }) => {
          const mongo = new MongoMerchant(ctx);
          const merchantLogoUpdateClient = ctx.params!.MerchantLogoUpdateClient as MockSQSClient;
          merchantLogoUpdateClient.queuedRecords = [];
          let merchant: IMerchant | null;
          merchant = await mongo.createMerchantIfMissing(testMerchant);

          const { ID } = merchant;
          merchant = await mongo.getMerchantByID(ID)!;

          await merchantLogoUpdateClient.sendToLambda(api, merchant!);

          merchant = await mongo.getMerchantByID(ID)!;
          expect(merchant).to.have.property("logoUri");
        });
      },
    );
  });
});
