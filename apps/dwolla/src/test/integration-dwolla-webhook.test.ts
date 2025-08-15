import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Time, type IContext } from "@core/common";
import { Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

import { DwollaEvent } from "../types";
import { Dwolla } from "./external-services";
import { delay, testLog } from "./utils";

const WEBHOOK_DELAY_MS = 5_000;
const WEBHOOK_MAX_SEARCH_RETRY = 3;

type TDwollaCredentials = {
  org: { ID: string };
  spender: { customerID: string };
};

describe(
  "Connection to Dwolla",
  {
    timeout: 60_000,
    retry: 2,
    // These tests were commented out when moved to core, and have not been tested since.
    skip: true,
  },
  () => {
    let ctx: IContext;
    let credentials: TDwollaCredentials;
    let fundingSourceID: string;
    let spenderToken: string;

    beforeAll(
      async () => {
        ctx = Mocks.getMockContext({
          service: "dwolla-tests",
          useLogger: true,
          params: { IsIntegrationTest: true },
        });
        credentials = await ctx.queryConfig<TDwollaCredentials>("dwolla-credentials");
        Expect.exists(credentials.spender.customerID);

        spenderToken = await getAuthToken(ctx, TestCredentials.reimbursement.SP);
        const response = await Dwolla.getFundingSources(
          spenderToken,
          credentials.spender.customerID,
        );

        // @ts-expect-error TS18048
        const activeAccounts = response.body.filter(({ removed }) => !removed);

        if (activeAccounts.length) {
          testLog(
            `There's already ${activeAccounts.length} accounts for this user. Cleaning them up...`,
          );
        }

        let i = 0;
        for (const { id, name } of activeAccounts) {
          testLog(`Deleting ${++i} of ${activeAccounts.length}: ${name}, ${id}`);
          await Dwolla.deleteFundingSource(spenderToken, id);
        }
      },
      60_000, // Long timeout for setup
    );

    afterAll(
      async () => {
        await Dwolla.deleteFundingSource(spenderToken, fundingSourceID);
      },
      60_000, // Long timeout for cleanup
    );

    it("Should receive webhook events", async () => {
      const orgID = credentials.org.ID;
      const spCustomerID = credentials.spender.customerID;
      const rootToken = await getAuthToken(ctx, TestCredentials.CR.CR);

      const getWebhookSubscriptionResponse = await Dwolla.getWebhookSubscription(
        rootToken,
        orgID,
        200,
      );
      // @ts-expect-error TS18048
      const subscriptionId = getWebhookSubscriptionResponse.body.find(({ paused }) => !paused).id;
      let response = await Dwolla.addFundingSource(
        spenderToken,
        spCustomerID,
        `Test ${Time.now()}`,
      );

      // @ts-expect-error TS18048
      fundingSourceID = response.body;

      let webhook: any;
      for (let i = 0; i < WEBHOOK_MAX_SEARCH_RETRY; i++) {
        await delay(WEBHOOK_DELAY_MS);
        response = await Dwolla.getWebhookEvents(rootToken, orgID, subscriptionId);
        // @ts-expect-error TS18048
        const events = response.body;

        for (const event of events) {
          const { topic, attempts } = event;

          if (topic !== DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED) continue;
          if (attempts.length > 0 && attempts[0].request.body.resourceId === fundingSourceID)
            webhook = event;
        }

        if (webhook) break;

        testLog("Failed to find event!");
      }

      expect(webhook).to.exist;
    });
  },
);
