import { beforeAll, describe, expect, it } from "vitest";

import { admin, callAPI, ctx, fm, setup } from "./setup-unit-test";

describe("AppReview endpoint tests", function () {
  setup();

  beforeAll(() => {
    ctx.user = fm;
  });

  it("should return NoContent when the payload is set", async () => {
    ctx.user = admin;
    const userID = fm.ID;

    const payload = {
      options: [],
      comments: "the first comments",
      isPositive: true,
    };

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{userID}/appreview",
      pathParams: { userID },
      body: payload,
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should fail without isPositive property", async () => {
    ctx.user = admin;
    const userID = fm.ID;

    const payload = {
      options: [],
      comments: "the first comments",
    };

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{userID}/appreview",
      pathParams: { userID },
      body: payload,
    });

    expect(response.statusCode).to.equal(400);
  });
});
