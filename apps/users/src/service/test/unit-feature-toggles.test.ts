import * as _ from "lodash";
import { afterAll, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { FeatureTogglesV2 } from "@core/common";

import { addMockSnapshot, admin, callAPI, ctx, setup, spender } from "./setup-unit-test";

let TEST_SPENDER_ID = null;

describe("Feature Toggles", { sequential: true }, () => {
  let FeatureTogglesStub: MockInstance;
  setup(async () => {
    // Note: setupFeatureToggles (called from setup()) might conflict with this if things ever get moved around.
    FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "getForUser");
    await addMockSnapshot(spender);
  });

  afterAll(() => {
    FeatureTogglesStub.mockRestore();
  });

  const updateToggles = (featureToggles) => {
    FeatureTogglesStub.mockResolvedValue(
      featureToggles.filter((toggle) => toggle.enabled).map((toggle) => toggle.name),
    );
  };
  // @ts-expect-error TS2322
  TEST_SPENDER_ID = spender.ID;

  beforeEach(() => {
    ctx.user = admin; // to allow unit tests to pass
  });

  it("budget product should be disabled", async () => {
    const featureToggles = [{ name: "budget", enabled: false }];
    updateToggles(featureToggles);
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: TEST_SPENDER_ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.toggles, "budget")).to.be.false;
  });

  it("toggling the enabled flag for the budget product should enable it", async () => {
    const featureToggles = [{ name: "budget", enabled: true }];
    updateToggles(featureToggles);
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: TEST_SPENDER_ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.toggles, "budget")).to.be.true;
  });
});
