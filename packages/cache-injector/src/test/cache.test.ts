import _ from "lodash";
import { describe, expect, it } from "vitest";

import { getCtx, type IContext } from "@core/common";

import { getMap, overrideService } from "../cache";
import type { ItemMap, Service } from "../types";
import lambdaServiceRequest from "./mocks/lambdaServiceRequest";
import allUsers from "./objects/all-users.json";

const trimmedUserList = allUsers.reduce((users: ItemMap, user: any) => {
  const { ID, firstName, lastName } = user;
  users[ID] = { ID, firstName, lastName };

  return users;
}, {});

const ctx: IContext = getCtx(undefined, undefined, undefined, {
  LambdaServiceRequest: lambdaServiceRequest,
});

const costCenterData = {
  items: [
    {
      ID: "company-cost-center-id",
      name: "Company",
      spenders: ["spender-id-one", "spender-id-two"],
      approvers: ["finance-manager-id"],
    },
    {
      ID: "engineering-cost-center-id",
      name: "Engineering",
      spenders: ["spender-id-two"],
      approvers: ["approver-id-one"],
    },
  ],
};

async function getMapOrError(
  orgID: string,
  itemType: Service,
  properties: string[] | null,
  ctx: IContext,
): Promise<[ItemMap | null, Error | null]> {
  const response: [ItemMap | null, Error | null] = [null, null];

  try {
    response[0] = await getMap(orgID, itemType, properties, ctx);
  } catch (err) {
    const error = err as Error;
    response[1] = error;
  }

  return response;
}

describe("Cache", () => {
  const orgAndroid = "a5b1eedd-de98-4e4d-b54f-a348ca9912cd";
  const orgTwo = "other-org-ID";
  const orgThree = "uncached-org-ID";

  it("should send requests via lambdaServiceRequest", async () => {
    const missingDepCtx = _.cloneDeep(ctx);
    missingDepCtx.params = {};

    let [map, err] = await getMapOrError(
      orgAndroid,
      "users",
      ["firstName", "lastName"],
      missingDepCtx,
    );

    expect(err).to.exist;

    lambdaServiceRequest.mockedUsersResponse = allUsers;

    [map, err] = await getMapOrError(orgAndroid, "users", ["firstName", "lastName"], ctx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal(trimmedUserList);

    lambdaServiceRequest.mockedUsersResponse = [];

    [map, err] = await getMapOrError(orgTwo, "users", ["firstName", "lastName"], ctx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal({});
  });

  it("should cache previous responses", async () => {
    const lambdaResponse = [{ ID: "new-user-id", firstName: "Dr. Tom", lastName: "Userly" }];
    lambdaServiceRequest.mockedUsersResponse = lambdaResponse;

    let [map, err] = await getMapOrError(orgAndroid, "users", ["firstName", "lastName"], ctx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal(trimmedUserList);

    [map, err] = await getMapOrError(orgTwo, "users", ["firstName", "lastName"], ctx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal({});

    [map, err] = await getMapOrError(orgThree, "users", ["firstName", "lastName"], ctx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal(_.keyBy(lambdaResponse, "ID"));
  });

  it("should get results from multiple sources", async () => {
    const lambdaCostCentersResponse = [
      {
        ID: "new-costCenter-id",
        name: "Important Cost Center",
        unwantedProperty: "I should not appear in the cost center map",
      },
    ];
    const lambdaExpenseTypesResponse = [
      {
        ID: "new-expense-type-id",
        name: "Vital Expense Type",
        unwantedProperty: "I should not appear in the expense type map",
      },
    ];
    const lambdaUsersResponse = [
      {
        ID: "new-user-id",
        firstName: "Dr. Tom",
        lastName: "Userly",
      },
    ];

    lambdaServiceRequest.mockedCostCentersResponse = lambdaCostCentersResponse;
    lambdaServiceRequest.mockedExpenseTypesResponse = lambdaExpenseTypesResponse;
    lambdaServiceRequest.mockedUsersResponse = lambdaUsersResponse;

    const multipleSrcCtx = _.cloneDeep(ctx);
    _.set(multipleSrcCtx, "user.orgID", "multiple-src-ctx-org-id");

    // Cost Centers

    let [map, err] = await getMapOrError("multiple-src-ctx-org-id", "costCenters", ["name"], ctx);

    let expectedResponse: any = lambdaCostCentersResponse.map(({ ID, name }) => ({ ID, name }));
    expectedResponse = _.keyBy(expectedResponse, "ID");

    expect(err).to.not.exist;
    expect(map).to.deep.equal(expectedResponse);

    // Expense Types

    [map, err] = await getMapOrError("multiple-src-ctx-org-id", "expenseTypes", ["name"], ctx);

    expectedResponse = lambdaExpenseTypesResponse.map(({ ID, name }) => ({
      ID,
      name,
    }));
    expectedResponse = _.keyBy(expectedResponse, "ID");

    expect(err).to.not.exist;
    expect(map).to.deep.equal(expectedResponse);

    // Users

    [map, err] = await getMapOrError(
      "multiple-src-ctx-org-id",
      "users",
      ["firstName", "lastName"],
      ctx,
    );

    expectedResponse = lambdaUsersResponse.map(({ ID, firstName, lastName }) => ({
      ID,
      firstName,
      lastName,
    }));
    expectedResponse = _.keyBy(expectedResponse, "ID");

    expect(err).to.not.exist;
    expect(map).to.deep.equal(expectedResponse);
  });

  it("should allow for source overrides", async () => {
    const orgID = "override-src-org-id";
    const overrideSrcCtx = _.cloneDeep(ctx);
    const itemType = "expenseTypes";
    const overrideData = [{ ID: "awesome-overridden-id", name: "cool-expense-type" }];

    overrideService(orgID, itemType, () => new Promise((resolve) => resolve(overrideData)));

    const [map, err] = await getMapOrError(orgID, itemType, null, overrideSrcCtx);

    expect(err).to.not.exist;
    expect(map).to.deep.equal(_.keyBy(overrideData, "ID"));
  });

  it("should cache org data", async () => {
    const orgID = "cache-test-org-id";
    const notOrg = "not-cache-test-org-id";
    const cacheOrgSourceCtx = _.cloneDeep(ctx);
    const itemType = "costCenters";

    lambdaServiceRequest.mockedCostCentersResponse = costCenterData;

    let [map, err] = await getMapOrError(
      orgID,
      itemType,
      ["ID", "name", "spenders", "approvers"],
      cacheOrgSourceCtx,
    );

    expect(err).to.not.exist;
    expect(map, "with lambda response").to.deep.equal(_.keyBy(costCenterData.items, "ID"));

    lambdaServiceRequest.mockedCostCentersResponse = { items: [] };

    [map, err] = await getMapOrError(
      orgID,
      itemType,
      ["ID", "name", "spenders", "approvers"],
      cacheOrgSourceCtx,
    );

    expect(err).to.not.exist;
    expect(map, "with cache and no lambda response").to.deep.equal(
      _.keyBy(costCenterData.items, "ID"),
    );

    [map, err] = await getMapOrError(
      notOrg,
      itemType,
      ["ID", "name", "spenders", "approvers"],
      cacheOrgSourceCtx,
    );

    expect(err).to.not.exist;
    expect(map, "with cache but another org").to.deep.equal({});
  });
});
