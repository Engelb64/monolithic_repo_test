import * as uuid from "uuid";
import { describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";

import {
  addMockSnapshot,
  admin,
  callAPI,
  createUser,
  ctx,
  setup,
  userData,
} from "./setup-unit-test";

const { TEST_USER_ORG } = userData;

describe("Dwolla endpoint tests", { sequential: true }, () => {
  const userID = Utils.newID();
  let user;

  setup(async () => {
    user = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      userID,
      `${userID.slice(0, 8)}@bogus.domain`,
      "Ostin",
      "notThere",
    );
    await addMockSnapshot(user);
  });

  it("should return NoContent when Dwolla customerID is not set", async () => {
    ctx.user = admin;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}/dwolla",
      pathParams: { userID },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  const customerID = uuid.v4();
  it("should set Dwolla customerID", async () => {
    ctx.user = admin;

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{userID}/dwolla",
      pathParams: { userID },
      body: {
        customerID,
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should return 200 when Dwolla customerID is set", async () => {
    ctx.user = admin;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}/dwolla",
      pathParams: { userID },
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body.customerID).to.equal(customerID);
  });

  const fundingSourceID = uuid.v4();
  it("should return 204 when adding a funding source to Dwolla customer", async () => {
    ctx.user = user;

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{userID}/dwolla/{fundingSourceID}",
      pathParams: { userID, fundingSourceID },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should return 204 when deleting funding sources of Dwolla customer", async () => {
    ctx.user = user;

    const response = await callAPI({
      httpMethod: "DELETE",
      url: "/v3.0/{userID}/dwolla/funding-sources",
      pathParams: { userID },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should return 204 when deleting a Dwolla customer", async () => {
    ctx.user = admin;

    const response = await callAPI({
      httpMethod: "DELETE",
      url: "/v3.0/{userID}/dwolla",
      pathParams: { userID },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });
});
