import { orderBy } from "lodash";
import { v4 } from "uuid";
import { afterAll, describe, expect, it } from "vitest";

import type { DynamoDBClient } from "@core/dynamodb";
import { Expect } from "@core/test-utils";

import { UserUtilities } from "../utils";
import { admin, callAPI, clearTables, ctx, setup } from "./setup-unit-test";

const USERS = [
  "Gary Blake",
  "Ruby Sparks",
  "Homer Cantrell",
  "Catrin Duffy",
  "Aleeza Mckee",
  "Julian Wagner",
  "Dan Foster",
  "Nikhil Rich",
  "Tomasz Pace",
  "Nikita Chase",
  "Rhonda Bloggs",
  "Magnus Orr",
  "Zachary Moody",
  "Rhianna Kemp",
  "Virgil Rush",
  "Chloe Galvan",
  "Zuzanna Blanchard",
  "Keziah Wiley",
  "Markus Bowman",
  "Virginia Wise",
  "Sarah Glass",
  "Casey Lucero",
  "Jaxson Butler",
  "Lucille Velez",
  "Kobi Lang",
  "Curtis Drake",
  "Alina Buchanan",
  "Sid Parker",
  "Caoimhe Franco",
  "Amirah Johns",
  "Esther Bonilla",
  "Louis Valenzuela",
  "Joyce Orozco",
  "Arnold Reilly",
  "Donovan Sanchez",
  "Marcus Howard",
  "Marianne Gentry",
  "Juliette Wood",
  "Haroon Baird",
  "Alexis Mccarty",
  "Chelsea Townsend",
  "Shanice Walton",
  "Krish Payne",
  "Ria Wu",
  "Ronnie Whitney",
  "Maksymilian Mitchell",
  "Rory Brandt",
  "Esme Abbott",
  "Kristen Molina",
  "Hayley Vance",
  "Kaan Williamson",
  "Edie Bates",
  "Ben Lowery",
  "Ann Colon",
];

const createUserRecord = (fullName: string, count = 1) => {
  const [firstName, lastName] = fullName.split(" ");
  // @ts-expect-error TS18048
  const emailAddress = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@test.com`;

  const id = v4();
  return {
    emailAddress,
    firstName,
    lastName,
    fullName,
    loginID: emailAddress,
    orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
    roles: ["SP", "FM"],
    ID: id,
    key: id,
    delegateOf: [],
    defaultCostCenterName: `Cost center ${count}`,
    defaultApproverName: count === USERS.length ? USERS[0] : USERS[count],
    archived: count < 10,
  };
};

const records = [];

const checkPagination = async (
  sortField: string,
  sortDirection: "asc" | "descend" = "asc",
  checkOnlyActiveUsers = false,
) => {
  const sortFieldName = UserUtilities.getSortFieldName(sortField);
  let testData = orderBy([...records], sortFieldName, sortDirection === "descend" ? "desc" : "asc");
  if (checkOnlyActiveUsers) {
    // @ts-expect-error TS2339
    testData = testData.filter((item) => !item.archived);
  }
  let offset = null;
  let testDataIndex = 0;
  let response;
  do {
    const params: any = { sortby: sortField, order: sortDirection };
    if (offset) {
      params.offset = offset;
    }
    if (checkOnlyActiveUsers) {
      params.archived = false;
    }
    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: params,
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    offset = response.body?.pagination?.offset;
    response.body.items.forEach((item) => {
      // @ts-expect-error TS2532
      expect(item[sortFieldName]).to.equal(testData[testDataIndex][sortFieldName]);
      testDataIndex++;
    });
  } while (offset);
  let prevOffset = response.body.pagination.previousOffset;
  testDataIndex -= response.body.items.length;
  do {
    const params: any = { sortby: sortField, order: sortDirection, limit: 25 };
    if (checkOnlyActiveUsers) {
      params.archived = false;
    }
    if (testDataIndex > 0) {
      testDataIndex -= params.limit;
    }
    if (prevOffset) {
      params.offset = prevOffset;
    }
    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: params,
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    prevOffset = response.body.pagination.previousOffset;
    response.body.items.forEach((item) => {
      // @ts-expect-error TS2532
      expect(item[sortFieldName]).to.equal(testData[testDataIndex][sortFieldName]);
      testDataIndex++;
    });
    testDataIndex -= params.limit;
  } while (prevOffset);
};

describe("Test GET method", { timeout: 60000 }, () => {
  setup(async () => {
    ctx.user = admin;
    Expect.exists(ctx.params);
    Expect.exists(ctx.user.toggles);
    await clearTables();
    const db = ctx.params.dbClient as DynamoDBClient;
    let count = 1;
    for (const user of USERS) {
      const record = createUserRecord(user, count);
      // @ts-expect-error TS2345
      records.push(record);
      await db.write({
        tableName: "UsersMapping",
        itemToPut: record,
      });
      count++;
    }
  });
  afterAll(() => {
    Expect.exists(ctx.user.toggles);
  });

  it("Should sort all org users by fullName in ascending", async () => {
    await checkPagination("fullName", "asc");
  });

  it("Should sort all org users by fullName in descending", async () => {
    await checkPagination("fullName", "descend");
  });

  it("Should sort all org users by defaultCostCenter in ascending", async () => {
    await checkPagination("defaultCostCenter", "asc");
  });

  it("Should sort all org users by defaultCostCenter in descending", async () => {
    await checkPagination("defaultCostCenter", "descend");
  });

  it("Should sort all org users by defaultApprover in ascending", async () => {
    await checkPagination("defaultApprover", "asc");
  });

  it("Should sort all org users by defaultApprover in descending", async () => {
    await checkPagination("defaultApprover", "descend");
  });

  it("Should sort active users by fullName in ascending", async () => {
    await checkPagination("fullName", "asc", true);
  });

  it("Should sort active users by fullName in descending", async () => {
    await checkPagination("fullName", "descend", true);
  });

  it("Should sort active users by defaultCostCenter in ascending", async () => {
    await checkPagination("defaultCostCenter", "asc", true);
  });

  it("Should sort active users by defaultCostCenter in descending", async () => {
    await checkPagination("defaultCostCenter", "descend", true);
  });

  it("Should sort active users by defaultApprover in ascending", async () => {
    await checkPagination("defaultApprover", "asc", true);
  });

  it("Should sort active users by defaultApprover in descending", async () => {
    await checkPagination("defaultApprover", "descend", true);
  });
});
