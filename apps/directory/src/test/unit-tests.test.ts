import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { IUserWithData } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { fake } from "@core/fake-data";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import { sortByActiveStatus } from "../lib/UserDirectory";
import { api, ctx, formatUserForDynamoDB, setup, teardown } from "./setup-unit-test";

describe("Directory Unit Tests", () => {
  beforeAll(async () => {
    await setup();

    const dbClient = getDBClient(ctx);

    // Add some test users to the database
    for (let i = 0; i < 5; i++) {
      await dbClient.write({
        tableName: "UsersMapping",
        itemToPut: formatUserForDynamoDB(fake.users.user()),
      });
    }
  });
  afterAll(teardown);

  it("should find a user who exists", async () => {
    // Add a known user to the database.
    const user = fake.users.user();
    await getDBClient(ctx).write({
      tableName: "UsersMapping",
      itemToPut: formatUserForDynamoDB(user),
    });

    // Now do the lookup.
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/user",
      queryParams: { email: user.emailAddress },
    };
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].firstName).to.equal(user.firstName);
    expect(response.body[0].lastName).to.equal(user.lastName);
  });

  it("should not find a user who doesn't exist", async () => {
    const response = await UnitTestRequest.callAPI(
      api,
      {
        httpMethod: "GET",
        url: "/v3.0/user",
        queryParams: { email: "nonexistent@email.invalid" },
      },
      ctx,
    );
    expect(response.statusCode).to.equal(404);
  });

  it("should sort inactive multi-entity users correctly", async () => {
    // Create and insert a bunch of user entries with the same login but different login restriction states
    const user = { ...fake.users.user(), ID: "Active" };
    const archivedUser = {
      ...user,
      ID: "Archived",
      orgID: fake.cid.ID(),
      archived: true,
    };
    const decommissionedUser = {
      ...user,
      ID: "Decommissioned",
      orgID: fake.cid.ID(),
      loginDecommissioned: true,
    };
    const restrictedUser = {
      ...user,
      ID: "Restricted",
      orgID: fake.cid.ID(),
      loginRestricted: true,
    };
    await getDBClient(ctx).write({
      tableName: "UsersMapping",
      itemToPut: formatUserForDynamoDB(archivedUser),
    });
    await getDBClient(ctx).write({
      tableName: "UsersMapping",
      itemToPut: formatUserForDynamoDB(decommissionedUser),
    });
    await getDBClient(ctx).write({
      tableName: "UsersMapping",
      itemToPut: formatUserForDynamoDB(restrictedUser),
    });
    await getDBClient(ctx).write({
      tableName: "UsersMapping",
      itemToPut: formatUserForDynamoDB(user),
    });

    const response = await UnitTestRequest.callAPI(
      api,
      {
        httpMethod: "GET",
        url: "/v3.0/user",
        queryParams: { email: user.emailAddress },
      },
      ctx,
    );
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual([
      expect.objectContaining({ userID: user.ID }),
      expect.objectContaining({ userID: restrictedUser.ID }),
      expect.objectContaining({ userID: decommissionedUser.ID }),
      expect.objectContaining({ userID: archivedUser.ID }),
    ]);
  });

  it("sortByActiveStatus sorts as expected", () => {
    const user = {
      ID: "Active",
    };
    const archivedUser = {
      ID: "Archived",
      archived: true,
    };
    const decommissionedUser = {
      ID: "Decommissioned",
      loginDecommissioned: true,
    };
    const restrictedUser = {
      ID: "Restricted",
      loginRestricted: true,
    };

    const users = [decommissionedUser, archivedUser, restrictedUser, user] as IUserWithData[];
    users.sort(sortByActiveStatus);

    expect(users).toEqual([user, restrictedUser, decommissionedUser, archivedUser]);
  });
});
