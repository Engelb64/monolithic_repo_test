import { createHmac } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { XMLHttpRequest } from "xmlhttprequest";

import { SecretsUtils, Services, Utils } from "@core/common";
import { getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

import type { DwollaSecrets } from "../types";
import { Dwolla, Organizations, Users } from "./integration-utils";
import type { TDwollaCredentials } from "./utils";

const createFundingSourceEvent = (customerID: string, fundingSourceID: string, topic: string) => {
  return {
    _links: {
      customer: { href: `https://api-sandbox.dwolla.com/customers/${customerID}` },
      resource: { href: `https://api-sandbox.dwolla.com/funding-sources/${fundingSourceID}` },
    },
    created: new Date().toISOString(),
    id: Utils.newID(),
    resourceId: fundingSourceID,
    timestamp: new Date().toISOString(),
    topic,
  };
};

const sendWebHook = (_body: unknown) => {
  const body = JSON.stringify(_body);
  const hash = createHmac("sha256", secrets.webhookSignSecret).update(body).digest("hex");
  const xhr = new XMLHttpRequest();
  xhr.open(
    "POST",
    "https://stage2-api.centercard.com/dwolla/v3.0/webhooks?orgid=51c7464b-25fa-4d6d-8de2-bb99f538ad03",
    false,
  );
  xhr.setRequestHeader("X-Request-Signature-SHA-256", hash);
  xhr.send(body);
  return xhr;
};

const ctx = Mocks.getMockContext({
  service: "dwolla-tests",
  useLogger: true,
  params: {
    IsIntegrationTest: true,
    SecretsUtils: new SecretsUtils(),
    LambdaServiceRequest: Services.LambdaServiceRequest,
  },
});

let secrets: DwollaSecrets;
let fmToken: string;
let orgID: string;
let spUserID: string;
let orgCustomerID: string;
let spCustomerID: string;

const orgFundingSourceID1 = "021a691b-dd5a-49e4-9b08-03967cbdcea2";
const orgFundingSourceID2 = "02347d20-2e09-4ff6-b070-035988a420e3";
const spFundingSourceID1 = "0464042a-06f8-4602-ad9c-cafadfbba8a6";
const spFundingSourceID2 = "b492eff3-a957-4504-a552-db102f5937c8";

// We can verify that webhooks are updating the Dwolla service easily in Unit Tests. We can't verify that
// that they are updating other services
describe(
  "Connections to Other Services",
  {
    retry: 2,
    // These tests were commented out when moved to core, and have not been tested since.
    skip: true,
  },
  () => {
    beforeAll(async () => {
      const credentials = await ctx.queryConfig<TDwollaCredentials>("dwolla-credentials");
      orgID = credentials.org.ID;
      spUserID = credentials.spender.ID;
      orgCustomerID = credentials.org.customerID;
      spCustomerID = credentials.spender.customerID;
      fmToken = await getAuthToken(ctx, TestCredentials.reimbursement.FM);
      // const spToken = await getToken(ctx, credentials.spender.loginID, credentials.spender.password);
      // @ts-expect-error TS18048
      ctx.params.SecretsUtils.setCtx(ctx);
      // @ts-expect-error TS2322
      secrets = await ctx.params.SecretsUtils.get<DwollaSecrets>(ctx, `${ctx.env}-dwolla-api`);
    }, 30000);

    describe("Organizations Service", () => {
      it("Should add funding-source to an org when it's verified", async () => {
        sendWebHook(
          createFundingSourceEvent(
            orgCustomerID,
            orgFundingSourceID1,
            "customer_funding_source_verified",
          ),
        );
        sendWebHook(
          createFundingSourceEvent(
            orgCustomerID,
            orgFundingSourceID2,
            "customer_funding_source_verified",
          ),
        );
        await Utils.wait(333);
        const orgResponse = await Organizations.getOrgDwollaCustomerInfo(fmToken, orgID);
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.include(orgFundingSourceID1);
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.include(orgFundingSourceID2);
      });

      it("Should remove funding-source from an org when it's unverified", async () => {
        sendWebHook(
          createFundingSourceEvent(
            orgCustomerID,
            orgFundingSourceID1,
            "customer_funding_source_unverified",
          ),
        );
        await Utils.wait(333);
        const orgResponse = await Organizations.getOrgDwollaCustomerInfo(fmToken, orgID);
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.not.include(
          orgFundingSourceID1,
        );
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.include(orgFundingSourceID2);
      });

      it("Should remove funding-source from an org when it's removed", async () => {
        sendWebHook(
          createFundingSourceEvent(
            orgCustomerID,
            orgFundingSourceID2,
            "customer_funding_source_removed",
          ),
        );
        await Utils.wait(333);
        const orgResponse = await Organizations.getOrgDwollaCustomerInfo(fmToken, orgID);
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.not.include(
          orgFundingSourceID1,
        );
        // @ts-expect-error TS18048
        expect(orgResponse.body.fundingSources.map((f) => f.id)).to.not.include(
          orgFundingSourceID2,
        );
      });
    });

    describe("Users Service", () => {
      it("Should add funding-source to a user then it's verified", async () => {
        sendWebHook(
          createFundingSourceEvent(
            spCustomerID,
            spFundingSourceID1,
            "customer_funding_source_verified",
          ),
        );
        sendWebHook(
          createFundingSourceEvent(
            spCustomerID,
            spFundingSourceID2,
            "customer_funding_source_verified",
          ),
        );
        await Utils.wait(333);
        const user = await Users.getUserDwollaCustomerInfo(fmToken, spUserID);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.include(spFundingSourceID1);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.include(spFundingSourceID2);
      });

      it("Should remove funding-source from a user when it's unverified", async () => {
        sendWebHook(
          createFundingSourceEvent(
            spCustomerID,
            spFundingSourceID1,
            "customer_funding_source_unverified",
          ),
        );
        await Utils.wait(333);
        const user = await Users.getUserDwollaCustomerInfo(fmToken, spUserID);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.not.include(spFundingSourceID1);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.include(spFundingSourceID2);
      });

      it("Should remove funding-source from a user when it's removed", async () => {
        sendWebHook(
          createFundingSourceEvent(
            spCustomerID,
            spFundingSourceID2,
            "customer_funding_source_removed",
          ),
        );
        await Utils.wait(333);
        const user = await Users.getUserDwollaCustomerInfo(fmToken, spUserID);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.not.include(spFundingSourceID1);
        // @ts-expect-error TS18048
        expect(user.body.fundingSources.map((f) => f.id)).to.not.include(spFundingSourceID2);
      });
    });

    describe("Expenses Service", () => {
      it("Should be able to call the expenses service to get reimbursable expenses", async () => {
        const res = await Dwolla.prepareTransfers(fmToken, orgID);
        // @ts-expect-error TS18048
        const { body } = res;
        expect(body.orgID).to.equal(orgID);
        expect(body.batchID).to.exist;
      });
    });
  },
);
