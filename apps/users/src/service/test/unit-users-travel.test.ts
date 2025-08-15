import * as _ from "lodash";
import { describe, expect, it } from "vitest";

import { RoleCode } from "@core/common";

import {
  callAPI,
  ctx,
  refreshTables,
  setup,
  travelArrangerAllUsersCompany,
  travelArrangerAllUsersCostCenters,
  travelArrangerEmployeesCompany,
  travelArrangerEmployeesCostCenters,
  travelArrangerGuestTravelersCompany,
  travelArrangerGuestTravelersCostCenters,
  travelArrangerUsers,
  travelManager,
  usersData,
} from "./setup-unit-test";

const numGuestTravelers = usersData.filter(
  (user) => user.orgID === travelManager.orgID && user.roles?.includes(RoleCode.guestTraveler),
).length;
const numEmployeeTravelers = usersData.filter(
  (user) =>
    user.orgID === travelManager.orgID &&
    !user.roles?.includes(RoleCode.CR) &&
    !user.roles?.includes(RoleCode.guestTraveler),
).length;

describe("Travel Arranger/Manager", { concurrent: false }, () => {
  setup(refreshTables);

  describe("GET /v3.0", () => {
    it("should return correct users for TM which can book travel for the entire organization", async () => {
      ctx.user = travelManager;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.TM },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const guestTravelers = users.filter((user) => user.roles?.includes(RoleCode.guestTraveler));
      expect(guestTravelers).has.lengthOf(numGuestTravelers);
      expect(users).has.lengthOf(guestTravelers.length);
    });

    it("should return correct users for travelArranger which can book travel for employees in costCenters scope", async () => {
      ctx.user = travelArrangerEmployeesCostCenters;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const employees = users.filter((user) => !user.roles?.includes(RoleCode.guestTraveler));
      expect(employees.length === 0).to.be.true;
    });

    it("should return correct users for travelArranger which can book travel for guests in company scope", async () => {
      ctx.user = travelArrangerGuestTravelersCompany;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const guestTravelers = users.filter((user) => user.roles?.includes(RoleCode.guestTraveler));
      expect(users.length === guestTravelers.length).to.be.true;
    });

    it("should return correct users for travelArranger which can book travel for guests in costCenters scope", async () => {
      ctx.user = travelArrangerGuestTravelersCostCenters;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const travelArrangerCostCentersIDs =
        travelArrangerGuestTravelersCostCenters.travelArrangerOfInfo?.costCenters?.map(
          (costCenter) => costCenter.ID,
        );
      const users = response.body.items;
      const guestTravelers = users.filter((user) => user.roles?.includes(RoleCode.guestTraveler));
      const isAllUsersCorrect = users.every((user) =>
        // @ts-expect-error TS18048
        user.costCenters.some((costCenter) => travelArrangerCostCentersIDs.includes(costCenter.ID)),
      );
      expect(users.length === guestTravelers.length).to.be.true;
      expect(isAllUsersCorrect).to.be.true;
    });

    it("should return correct users for travelArranger which can book travel for specific users", async () => {
      ctx.user = travelArrangerUsers;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const traveler = users.find((user) => user.roles.includes(RoleCode.guestTraveler));
      const employee = users.find((user) => !user.roles.includes(RoleCode.guestTraveler));

      expect(traveler).to.exist;
      expect(employee).to.not.exist;
    });

    it("should return correct users for travelArranger which can book travel for all users in company", async () => {
      ctx.user = travelArrangerAllUsersCompany;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const traveler = users.find((user) => user.roles.includes(RoleCode.guestTraveler));

      const travelArranger = users.find(
        (user) =>
          user.roles.includes(RoleCode.travelArranger) &&
          !user.roles.includes(RoleCode.guestTraveler),
      );
      const employee = users.find(
        (user) => user.roles.includes(RoleCode.SP) && !user.roles.includes(RoleCode.guestTraveler),
      );
      const financeManager = users.find(
        (user) => user.roles.includes(RoleCode.FM) && !user.roles.includes(RoleCode.guestTraveler),
      );

      expect(traveler).to.exist;
      expect(travelArranger).to.not.exist;
      expect(employee).to.not.exist;
      expect(financeManager).to.not.exist;
    });

    it("should return correct users for travelArranger which can book travel for all users in costCenters scope", async () => {
      ctx.user = travelArrangerAllUsersCostCenters;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const travelArrangerCostCentersIDs =
        travelArrangerAllUsersCostCenters.travelArrangerOfInfo?.costCenters?.map(
          (costCenter) => costCenter.ID,
        );
      const users = response.body.items;
      const isAllUsersCorrect = users.every((user) =>
        // @ts-expect-error TS18048
        user.costCenters.some((costCenter) => travelArrangerCostCentersIDs.includes(costCenter.ID)),
      );
      const traveler = users.find((user) => user.roles.includes(RoleCode.guestTraveler));
      const employee = users.find(
        (user) => user.roles.includes("SP") && !user.roles.includes(RoleCode.guestTraveler),
      );

      expect(isAllUsersCorrect).to.be.true;
      expect(traveler).to.exist;
      expect(employee).to.not.exist;
    });

    it("should return correct users for travelArranger which can book travel for employees in company scope", async () => {
      ctx.user = travelArrangerEmployeesCompany;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.travelArranger },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body.items)).to.be.true;

      const users = response.body.items;
      const employees = users.filter((user) => !user.roles?.includes(RoleCode.guestTraveler));
      expect(employees).to.be.empty;
    });
  });

  describe("GET /v3.0/{userID}/travelarrangerusers", () => {
    it("should return correct users for TM which can book travel for the entire organization", async () => {
      ctx.user = travelManager;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}/travelarrangerusers",
        pathParams: { userID: ctx.user.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body)).to.be.true;

      const users = response.body;

      const guestTravelers = users?.filter((user) => user.roles?.includes(RoleCode.guestTraveler));
      expect(guestTravelers, "should have correct number of guest travelers").to.have.lengthOf(
        numGuestTravelers,
      );

      const employees = users?.filter((user) => !user.roles?.includes(RoleCode.guestTraveler));
      expect(employees, "should have correct number of employee travelers").to.have.lengthOf(
        numEmployeeTravelers,
      );
    });
    it("should return correct users for TM which can book travel for the entire organization, onlyguest", async () => {
      ctx.user = travelManager;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}/travelarrangerusers",
        pathParams: { userID: ctx.user.ID },
        queryParams: { onlygueststravelers: "true" },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(_.isArray(response.body)).to.be.true;

      const users = response.body;

      const guestTravelers = users?.filter((user) => user.roles?.includes(RoleCode.guestTraveler));
      expect(guestTravelers, "should have correct number of guest travelers").to.have.lengthOf(
        numGuestTravelers,
      );
      expect(guestTravelers, "should only return guest travelers").to.have.lengthOf(users.length);
    });
  });
});
