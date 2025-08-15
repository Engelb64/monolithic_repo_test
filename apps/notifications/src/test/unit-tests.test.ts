import * as _ from "lodash";
import { afterAll, describe, expect, vi } from "vitest";

import { ApiResponse, type IContext } from "@core/common";
import { Expect, Mocks, type BaseAPITestContext } from "@core/test-utils";

import { Service } from "../service";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

const { UnitTestRequest, ServiceRequest } = Mocks;

// @deprecated Replace with calls to vi.spyOn
export class MockServiceRequest extends ServiceRequest {
  send() {
    this.ctx.logger.info("Sending mock REST request to " + this.resourcePath + "...");
    switch (this.resourcePath) {
      case "/v3.0/{userID}/private":
        return Promise.resolve(this.ctx.user);
      case "/v3.0/{organizationID}":
        return Promise.resolve({ name: "Org Name" });
    }
    throw new Error("Mock API not implemented for " + this.resourcePath + ".");
  }
}

describe("Notifications Service Unit Tests", () => {
  beforeEach(async (context: BaseAPITestContext) => {
    return await setup(context, { withMongo: true, mockServiceRequest: MockServiceRequest });
  });

  afterAll(teardown);

  describe("In App Notifications", () => {
    it("GET /notifications should return 200", async ({ api, ctx }) => {
      const request = new UnitTestRequest(api, "GET", "/v3.0", ctx);
      request.dryRun = true;
      const response = await request.send();

      Expect.paginatedResponse(response);
    });
  });

  describe("POST /v3.0/pushnotifications", () => {
    it("should send push notification", async ({ ctx, callAPI }) => {
      ctx.user.pushDeviceTokens = {
        ios: ["arn:aws:sns:us-wes-ac"],
      };
      const response = await callAPI(
        {
          httpMethod: "POST",
          url: "/v3.0/pushnotifications",
          body: {
            platformARN: "arn:aws:sns:us-wes-ac",
          },
        },
        { dryRun: true },
      );

      expect(response.statusCode).to.equal(204);
      expect(ctx.user.pushDeviceTokens?.ios?.length).to.equal(1);
    });

    it("should remove device token when push notification fails", async ({ ctx, callAPI }) => {
      const fakeArn = "arn:aws:sns:this-is-a-fake-arn";
      ctx.user.pushDeviceTokens = {
        ios: [fakeArn],
      };

      const removeTokenSpy = vi
        .spyOn(Service, "removeDeviceToken")
        .mockImplementation((userID: string, targetArn: string, _ctx: IContext) => {
          if (userID == ctx.user.ID && ctx.user.pushDeviceTokens?.ios?.length) {
            _.remove(ctx.user.pushDeviceTokens.ios, (token) => {
              return token == targetArn;
            });
          }
          return Promise.resolve();
        });
      vi.spyOn(ctx.params!.SNS!.prototype, "publish").mockImplementation(() => {
        throw ApiResponse.notFound("TargetArn not found.");
      });

      const response = await callAPI(
        {
          httpMethod: "POST",
          url: "/v3.0/pushnotifications",
          body: {
            platformARN: fakeArn,
          },
        },
        { dryRun: true },
      );

      expect(removeTokenSpy).toHaveBeenCalledOnce();

      expect(response.statusCode).to.equal(204);
      expect(ctx.user.pushDeviceTokens?.ios?.length).to.equal(0);
    });
  });
});
