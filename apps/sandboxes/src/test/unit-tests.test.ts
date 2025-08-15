import _ from "lodash";
import { describe, expect, it, vi } from "vitest";

import { Services, type IContext } from "@core/common";
import { Mocks } from "@core/test-utils";

import { API } from "../api";
import { ExpenseRequests } from "../ExpenseRequests";
import sampleData from "../sample-data/sample-data.json";
import { ToolsRequests } from "../ToolsRequests";

const ctx = createMockCTX();

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", ctx.env ?? "stage");

describe("Sandbox Unit Tests", () => {
  describe("API", () => {
    describe("getJWTFromRequest", () => {
      it("should return the JWT/access token from the Authorization header", () => {
        const accessToken = "123456789";
        // @ts-expect-error this needs to be looked at
        const jwt = API.getJWTFromRequest({
          headers: {
            Authorization: `bearer ${accessToken}`,
          },
        });

        expect(jwt).to.equal(accessToken);
      });
    });

    describe("getRequestedOrgID", () => {
      it("should return the org ID from ctx.user when not specified via the orgid query param", () => {
        const orgID = API.getRequestedOrgID(
          {
            // @ts-expect-error this needs to be looked at
            queryParams: { orgid: null },
          },
          ctx,
        );
        expect(orgID).to.equal(ctx.user.orgID);
      });

      it("should return the org ID from the orgid query param when provided", () => {
        const requestedOrgID = "0123456789";

        //Make a copy so we don't introduce any role-based side-effects in subsequent tests.
        const crCTX = _.cloneDeep(ctx);
        crCTX.user.roles.push("CR");

        const orgID = API.getRequestedOrgID(
          // @ts-expect-error this needs to be looked at
          {
            queryParams: { orgid: requestedOrgID },
          },
          crCTX,
        );
        expect(orgID).to.equal(requestedOrgID);
      });
    });
  });

  describe("ExpenseRequests", () => {
    describe("deleteAllExpenses()", () => {
      it("should return a properly configured LambdaServiceRequest", () => {
        const request = ExpenseRequests.deleteAllExpenses(ctx.user.orgID, ctx);

        expect(request.lambdaFunctionName).to.equal(getFullLambdaName("expenses-v3-0", ctx));
        expect(request.httpMethod).to.equal("DELETE");
        expect(request.resourcePath).to.equal("/v3.0/cleanUp/{orgID}/private");
        expect(request.pathParams.orgID).to.equal(ctx.user.orgID);
      });
    });
  });

  describe("ToolsRequests", () => {
    describe("generateSyntheticExpenses()", () => {
      it("should return a properly configured request options object", () => {
        const request = ToolsRequests.generateSyntheticExpenses(ctx, {
          accessToken: "access token",
          orgID: ctx.user.orgID,
          sampleData,
        });

        expect(request).to.exist;
        expect(request.method).to.equal("POST");
        // @ts-expect-error this needs to be looked at
        expect(request.headers.Authorization).to.equal("Bearer access token");

        expect(Array.isArray(request.data)).to.be.true;
        expect(request.data.length).to.be.greaterThanOrEqual(1);

        for (const params of request.data) {
          expect(params.number).to.exist;
          expect(params.number).to.be.greaterThanOrEqual(1);

          expect(params.type).to.exist;
          expect(params.type.toUpperCase()).to.equal("POST");

          expect(params.amount).to.exist;
          expect(Array.isArray(params.amount)).to.be.true;
          expect(params.amount.length).to.equal(2);
          expect(params.amount[0]).to.be.lessThan(params.amount[1]);

          expect(params.merchantName).to.exist;
        }
      });
    });
  });
});

function createMockCTX() {
  const context = Mocks.getMockContext({
    service: "test-sandbox",
    params: {
      IsUnitTest: true,
      LambdaServiceRequest: Services.LambdaServiceRequest,
    },
    useLogger: true,
  });

  const FM = structuredClone(context.user);
  FM.ID = "MOCK_USER_ID";
  FM.loginID = "fm@unit-test.domain";
  FM.firstName = "Finance";
  FM.lastName = "Manager";
  FM.orgID = "MOCK_ORG";
  context.user = FM;

  return context;
}

function getFullLambdaName(shortName: string, context: IContext) {
  return `${shortName}-${context.env}:${context.alias ?? "stable"}`;
}
