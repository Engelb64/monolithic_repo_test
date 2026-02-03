import { describe, expect, it } from "vitest";

import { getCtx, loadConfig } from "@core/common";

import { injectParsedUserAgent, replaceParamsWithValues } from "../classes/LambdaApi";

const ctx = getCtx(undefined, undefined, loadConfig(process.env.TSID_ENVIRONMENT));

describe("Lambda API", () => {
  it("should process mobile browser client", function () {
    injectParsedUserAgent(
      ctx,
      "Mozilla/5.0 (iPhone; CPU iPhone OS 15_3_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.3 Mobile/15E148 Safari/604.1",
      {},
    );
    expect(ctx.client?.userAgent?.isNative).to.be.equal(false);

    injectParsedUserAgent(ctx, "CIDSpendEureka/3.15.4.1 iOS/15.3.1", {});
    expect(ctx.client?.userAgent?.isNative).to.be.equal(true);

    injectParsedUserAgent(ctx, "CenterCard/3.1.397.314 Android/10", {});
    expect(ctx.client?.userAgent?.isNative).to.be.equal(true);
  });

  it("should replaceParamsWithValues correctly", function () {
    let uri = replaceParamsWithValues({
      resourcePath: "/v3.0/{proxy+}",
      pathParams: { proxy: "greedy/path" },
      queryParams: {},
    } as any);
    expect(uri, "replaces greedy pathParams").to.equal("/v3.0/greedy/path");

    uri = replaceParamsWithValues({
      resourcePath: "/v3.0/{one}/two/{three}",
      pathParams: { one: "ONE", three: "THREE" },
      queryParams: { other: "param with spaces" },
    } as any);
    expect(uri, "replaces pathParams and queryParams").to.equal(
      "/v3.0/ONE/two/THREE?other=param%20with%20spaces",
    );

    uri = replaceParamsWithValues(
      {
        resourcePath: "/v3.0/{one}/two/{three}",
        pathParams: { one: "ONE", three: "THREE" },
        queryParams: { other: "param with spaces" },
      } as any,
      false,
    );
    expect(uri, "does not replace queryParams when disabled").to.equal("/v3.0/ONE/two/THREE");
  });
});
