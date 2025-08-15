import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { OrgStatus } from "@core/center-sdk";

import { Mongo } from "../mongo";
import { ctx, mongoAfter, testCardProgram, testOrg } from "./setup-unit-tests";

describe("Card Programs", () => {
  beforeAll(async () => {
    // Clear all orgs from local mongodb
    await Mongo.deleteAllOrgs(ctx);
    // Add test org to put card programms
    await Mongo.createOrg(ctx, testOrg);
    await Mongo.updateOrgStatus(ctx, testOrg.ID, OrgStatus.Active);
  });

  afterAll(async () => {
    await mongoAfter();
  });

  describe("Add card program", () => {
    it("should add card program to nested array", async () => {
      await Mongo.addCardProgram(ctx, testOrg.ID, testCardProgram);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.cardPrograms[0]?.name).to.equal(testCardProgram.name);
    });
  });

  describe("Get card programs by organization ID", () => {
    it("should get card programs by organization ID", async () => {
      const cardPrograms = await Mongo.getCardPrograms(ctx, testOrg.ID);
      expect(cardPrograms.length).to.equal(1);
    });
  });

  describe("Get organizations by account code", () => {
    it("should get organizations by account code", async () => {
      const { accountCode } = testCardProgram.comdataID!;
      const orgs = await Mongo.getOrgsByAccountCode(ctx, accountCode);
      expect(orgs.length).to.equal(1);
    });
    it("should get empty array for organizations by account code if accountCode not found", async () => {
      let orgs;
      try {
        orgs = await Mongo.getOrgsByAccountCode(ctx, "pretend-accountCode");
      } catch (ex) {
        // @ts-expect-error exception not check as instance of
        expect(ex.statusCode).to.equal(404);
      }
      expect(orgs.length).to.equal(0);
    });
  });

  describe("Get organizations by name, status and accountCode", () => {
    it("should get organization by name, status and accountCode full code", async () => {
      const orgs = await Mongo.getOrgsByName(ctx, {
        name: "test",
        status: OrgStatus.Active,
        skip: 0,
        accountCode: "A-123",
      });
      expect(orgs.length).to.equal(1);
    });

    it("should get organization by name, status and accountCode part of code", async () => {
      const orgs = await Mongo.getOrgsByName(ctx, {
        name: "test",
        status: OrgStatus.Active,
        accountCode: "A",
      });
      expect(orgs.length).to.equal(1);
    });
  });

  describe("Delete card program", () => {
    it("should delete card program from nested array", async () => {
      await Mongo.deleteCardProgram(ctx, testOrg.ID, testCardProgram.ID);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.cardPrograms.length).to.equal(0);
    });
  });
});
