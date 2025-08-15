import { afterAll, describe, expect } from "vitest";

import { type ICard, type ICardRequest } from "@core/cards-sdk";
import type { IPaginatedResponse } from "@core/common";
import { Expect } from "@core/test-utils";

import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { createTestCardApprovalRequest } from "./utils";

describe("PUT /v3.0/requests/{cardRequestID}/approve", () => {
  beforeEach((context) => setup(context, { withMongo: true }));
  afterAll(teardown);

  it("should not allow limit change below $1", async ({ callAPI }) => {
    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}/approve",
      pathParams: { cardRequestID },
      body: {
        limit: 0,
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      "Invalid request. instance.limit must be greater than or equal to 1",
    );
  });

  it("should not allow limit change above $9,999,999", async ({ callAPI }) => {
    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}/approve",
      pathParams: { cardRequestID },
      body: {
        limit: 10_000_000_00,
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      "Invalid request. instance.limit must be less than or equal to 999999900",
    );
  });

  it("should not allow limit change containing cents", async ({ callAPI }) => {
    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}/approve",
      pathParams: { cardRequestID },
      body: {
        limit: 100_55,
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal("Invalid request. Limit must not contain cents.");
  });

  it("should approve card request", async ({ callAPI }) => {
    // Safety check: database should be empty at start of test
    let orgCardResult = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "POST",
      url: "/v3.0/search",
    });
    expect(orgCardResult.body?.items).toHaveLength(0);

    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI<ICardRequest>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}/approve",
      pathParams: { cardRequestID },
      body: {
        limit: 5555_00,
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(200);
    Expect.exists(result.body);
    expect(result.body.ID, "cardRequestID should match").to.equal(cardRequestID);

    // There isn't an easy way to determine the card ID that was created, so instead
    // we have to fall back to searching the org. The mock data in this test suite
    // mixes up user names, etc. so there isn't much point in checking specifics.
    orgCardResult = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "POST",
      url: "/v3.0/search",
    });
    expect(orgCardResult.body?.items).toHaveLength(1);
  });
});
