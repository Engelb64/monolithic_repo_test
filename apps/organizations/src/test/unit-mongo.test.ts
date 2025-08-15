import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { OrgStatus } from "@core/center-sdk";

import { Mongo } from "../mongo";
import { ctx, mongoAfter, testOrg } from "./setup-unit-tests";

describe("Basic Mongo CRUD tests", () => {
  beforeAll(async () => {
    // Clear all orgs from local mongodb
    await Mongo.deleteAllOrgs(ctx);
  });

  afterAll(async () => {
    await mongoAfter();
  });

  describe("Create organization", () => {
    it("should create a new organization", async () => {
      await Mongo.createOrg(ctx, testOrg);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.name).to.equal(testOrg.name);
    });
  });

  describe("Get all organizations", () => {
    it("should get all organizations", async () => {
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs.length).to.equal(1);
    });
  });

  describe("Get organization by ID", () => {
    it("should get organization by ID", async () => {
      const org = await Mongo.getOrgByID(ctx, testOrg.ID);
      expect(org.name).to.equal(testOrg.name);
    });
  });

  describe("Get organizations by TMC", () => {
    it("should get organization by TMC if it doesn't exists", async () => {
      const orgs = await Mongo.getOrgsByTMC(ctx, "rando");
      expect(orgs.length).to.equal(0);
    });
    it("should get organization by TMC when it exists", async () => {
      const orgs = await Mongo.getOrgsByTMC(ctx, "spotnana");
      expect(orgs.length).to.equal(1);
    });
  });

  describe("Update organization", () => {
    it("should update organization with dynamo ID", async () => {
      const newName = "New Test Organization";
      await Mongo.updateOrg(ctx, { orgID: testOrg.ID, data: { name: newName } });
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.name).to.equal(newName);
    });
  });

  describe("Update organization status", () => {
    it("should update organization status", async () => {
      const newStatus = "active" as OrgStatus;
      await Mongo.updateOrgStatus(ctx, testOrg.ID, newStatus);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.status).to.equal(newStatus);
    });
  });

  describe("Get organizations by name", () => {
    it("should get organization by name", async () => {
      const orgs = await Mongo.getOrgsByName(ctx, { name: "te" });
      expect(orgs.length).to.equal(1);
    });
  });

  describe("Get organizations by name and status", () => {
    it("should get organization by name and status", async () => {
      const orgs = await Mongo.getOrgsByName(ctx, { name: "test", status: OrgStatus.Active });
      expect(orgs.length).to.equal(1);
    });
  });

  describe("Update kycAMLComplete property", () => {
    it("should update kycAMLComplete property on organization", async () => {
      await Mongo.kycComplete(ctx, testOrg.ID);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs[0]?.kycAMLComplete).to.equal(true);
    });
  });

  describe("Delete organization", () => {
    it("should delete organization", async () => {
      await Mongo.deleteOrg(ctx, testOrg.ID);
      const orgs = await Mongo.getAllOrgs(ctx);
      expect(orgs.length).to.equal(0);
    });
  });
});
