import { describe, expect, it, vi } from "vitest";

import { RoleCode } from "@core/common";
import { type LaunchDarklyClient } from "@core/feature-flags/src/server";
import { Mocks } from "@core/test-utils";

import { Utils } from "../utils";

vi.stubEnv("TSID_ENVIRONMENT", "dev");

class FakeS3 {
  region = null;

  constructor(region) {
    this.region = region;
  }

  headObject = (params, cb) => {
    expect(params.Bucket).to.equal("test-bucket");
    if (
      params.Key === "decline-alerts-templates/1.html" ||
      params.Key === "decline-alerts-templates/2.html"
    ) {
      return cb(null, true);
    }

    return cb(new Error("not found"));
  };

  getObject = (params) => ({
    promise: () =>
      new Promise((resolve) => {
        expect(params.Bucket).to.equal("test-bucket");

        if (params.Key === "decline-alerts-templates/1.html.json") {
          return resolve({ Body: JSON.stringify({ sendCopy: true, notifySupport: true }) });
        }

        if (params.Key === "decline-alerts-templates/2.html.json") {
          return resolve({ Body: JSON.stringify({ sendToManager: true, notifySupport: true }) });
        }

        if (params.Key === "decline-alerts-templates/settings.json") {
          return resolve({
            Body: JSON.stringify({
              ignoreCodes: ["0", "794", "1128"],
              validCardStatus: ["IssuedInactive", "Open", "Inactive"],
            }),
          });
        }

        return resolve({ Body: JSON.stringify({ sendCopy: false, notifySupport: false }) });
      }),
  });
}

const ctx = Mocks.getMockContext({
  service: "decline-alerts-test",
  useLogger: true,
  params: {
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: FakeS3,
    featureFlags: {
      getFlagValue: async function () {
        return Promise.resolve(false);
      },
    } as unknown as LaunchDarklyClient,
  },
});
ctx.config = {
  region: "test-region",
  buckets: {
    config: "test-bucket",
  },
};
ctx.user.loginID = "decline-alerts-service@centerid.com";
ctx.user.roles = [RoleCode.CR];
ctx.user.ID = "synthetic-user";
ctx.user.orgID = "synthetic";

const getFakeLambdaRequest = (opts) => {
  class FakeLambdaRequest {
    body = {};
    pathParams = {};
    queryParams = {};
    service = null;
    method = null;
    path = null;

    constructor(service, method, path) {
      this.service = service;
      this.method = method;
      this.path = path;
    }

    send = () => {
      // @ts-expect-error TS2538
      if (opts[this.path].expectations) {
        // @ts-expect-error TS2538
        const { expectations } = opts[this.path];
        for (let i = 0, l = expectations.length; i < l; i++) {
          expect(this[expectations[i].key]).to.deep.equal(expectations[i].value);
        }
      }

      // @ts-expect-error TS2538
      if (opts[this.path].err) {
        // @ts-expect-error TS2538
        return Promise.reject(opts[this.path].err);
      }

      // @ts-expect-error TS2538
      return Promise.resolve(opts[this.path].result);
    };
  }

  return FakeLambdaRequest;
};

const org = {
  name: "test org",
  cardPrograms: [
    {
      programID: "Comdata Credit",
      comdataID: { accountCode: "AC-001" },
    },
    {
      programID: "Comdata Credit",
      comdataID: { accountCode: "AC-002" },
    },
  ],
};

describe("Utils", () => {
  it("should do nothing if decline code is ignored", async function () {
    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        err: new Error("should not occur"),
      },
      "/v3.0/sendtemplate/private": {
        err: new Error("should not occur"),
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "0",
      amount: "20",
      merchant: "SNEAKY JOE",
    };

    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });

  it("should do nothing if card is stolen", async function () {
    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        result: {
          orgID: "test-org-id",
          cardholderID: "test-user-id",
          statusCode: "Stolen",
        },
      },
      "/v3.0/sendtemplate/private": {
        err: new Error("should not occur"),
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "10",
      amount: "20",
      merchant: "SNEAKY JOE",
    };
    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });

  it("should send email with default template", async function () {
    const user = {
      firstName: "test",
      lastName: "user",
      emailAddress: "test-user@example.com",
      ID: "userid001",
      cards: ["test-card-id"],
      loginID: "test-user@example.com",
      orgID: "test-org-id",
      roles: ["SP"],
      toggles: [],
    };

    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        result: {
          orgID: "test-org-id",
          cardholderID: "test-user-id",
          last4: "1234",
          statusCode: "Open",
        },
      },
      "/v3.0/{userID}/private": {
        result: user,
      },
      "/v3.0/{organizationID}": {
        result: org,
      },
      "/v3.0/sendtemplate/private": {
        result: null,
        expectations: [
          { key: "pathParams", value: {} },
          { key: "queryParams", value: {} },
          {
            key: "body",
            value: {
              user,
              cc: [],
              fields: {
                amount: "20",
                spender: "test user (test-user@example.com)",
                merchant: "SNEAKY JOE",
                cardLastFour: "1234",
                cardholder: "test user",
                code: "10",
                orgname: org.name,
                accountcode: "AC-001, AC-002",
                chfirstname: user.firstName,
                chlastname: user.lastName,
                chemail: user.emailAddress,
              },
              template: "decline-alerts-templates/default.html",
            },
          },
        ],
      },
      "/v3.0": {
        result: [
          {
            type: "CARD_DECLINES",
            recipients: ["managerId"],
            isEnabled: true,
          },
        ],
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "10",
      amount: "20",
      merchant: "SNEAKY JOE",
    };

    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });

  it("should send email with proper template", async function () {
    const user = {
      firstName: "test",
      lastName: "user",
      emailAddress: "test-user@example.com",
      ID: "userid001",
      cards: ["test-card-id"],
      loginID: "test-user@example.com",
      orgID: "test-org-id",
      roles: ["SP"],
      toggles: [],
    };

    const fm = {
      ID: "managerId",
      firstName: "freaking",
      lastName: "manager",
      emailAddress: "f-manager@example.com",
      roles: ["AM", "FM"],
    };

    const moreUsers = [user, fm, { emailAddress: "broken", roles: ["whatever"] }];

    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        result: {
          orgID: "test-org-id",
          cardholderID: "test-user-id",
          statusCode: "Open",
          last4: "1234",
        },
        expectations: [{ key: "pathParams", value: { cardReferenceID: "card-one" } }],
      },
      "/v3.0/{userID}/private": {
        result: user,
        expectations: [{ key: "pathParams", value: { userID: "test-user-id" } }],
      },
      "/v3.0": {
        // getCommPrefs
        result: {
          items: [
            {
              emails: { allowDeclineAlerts: true, alternateEmail: "alt-manager@example.com" },
              userID: "managerId",
            },
          ],
        },
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/{organizationID}": {
        result: org,
      },
      "/v3.0/private": {
        result: moreUsers,
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/sendtemplate/private": {
        result: null,
        expectations: [
          { key: "pathParams", value: {} },
          { key: "queryParams", value: {} },
          {
            key: "body",
            value: {
              user,
              cc: ["freaking manager <alt-manager@example.com>"],
              fields: {
                amount: "10",
                manager: "freaking manager (alt-manager@example.com)",
                spender: "test user (test-user@example.com)",
                merchant: "SNEAKY JOE",
                cardLastFour: "1234",
                cardholder: "test user",
                code: "1",
                orgname: org.name,
                accountcode: "AC-001, AC-002",
                chfirstname: user.firstName,
                chlastname: user.lastName,
                chemail: user.emailAddress,
              },
              template: "decline-alerts-templates/1.html",
            },
          },
        ],
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "1",
      amount: "10",
      merchant: "SNEAKY JOE",
    };

    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });

  it("should not send email to manager (alerts disabled in comm prefs)", async function () {
    const user = {
      firstName: "test",
      lastName: "user",
      emailAddress: "test-user@example.com",
      ID: "userid001",
      cards: ["test-card-id"],
      loginID: "test-user@example.com",
      orgID: "test-org-id",
      roles: ["SP"],
      toggles: [],
    };

    const fm = {
      ID: "managerId",
      firstName: "freaking",
      lastName: "manager",
      emailAddress: "f-manager@example.com",
      roles: ["AM", "FM"],
    };

    const moreUsers = [user, fm, { emailAddress: "broken", roles: ["whatever"] }];

    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        result: {
          orgID: "test-org-id",
          cardholderID: "test-user-id",
          statusCode: "Open",
          last4: "1234",
        },
        expectations: [{ key: "pathParams", value: { cardReferenceID: "card-one" } }],
      },
      "/v3.0/{userID}/private": {
        result: user,
        expectations: [{ key: "pathParams", value: { userID: "test-user-id" } }],
      },
      "/v3.0": {
        // getCommPrefs
        result: {
          items: [
            {
              emails: { allowDeclineAlerts: false },
              userID: "managerId",
            },
          ],
        },
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/{organizationID}": {
        result: org,
      },
      "/v3.0/private": {
        result: moreUsers,
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/sendtemplate/private": {
        result: null,
        expectations: [
          { key: "pathParams", value: {} },
          { key: "queryParams", value: {} },
          {
            key: "body",
            value: {
              user,
              cc: ["freaking manager <f-manager@example.com>"],
              fields: {
                amount: "10",
                spender: "test user (test-user@example.com)",
                manager: "freaking manager (f-manager@example.com)",
                merchant: "SNEAKY JOE",
                cardLastFour: "1234",
                cardholder: "test user",
                code: "1",
                orgname: org.name,
                accountcode: "AC-001, AC-002",
                chfirstname: user.firstName,
                chlastname: user.lastName,
                chemail: user.emailAddress,
              },
              template: "decline-alerts-templates/1.html",
            },
          },
        ],
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "1",
      amount: "10",
      merchant: "SNEAKY JOE",
    };

    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });

  it("should send email to manager only", async function () {
    const user = {
      firstName: "test",
      lastName: "user",
      emailAddress: "test-user@example.com",
      ID: "userid001",
      cards: ["test-card-id"],
      loginID: "test-user@example.com",
      orgID: "test-org-id",
      roles: ["SP"],
      toggles: [],
    };

    const fm = {
      ID: "managerId",
      firstName: "freaking",
      lastName: "manager",
      emailAddress: "f-manager@example.com",
      roles: ["AM", "FM"],
    };

    const moreUsers = [user, fm, { emailAddress: "broken", roles: ["whatever"] }];

    // @ts-expect-error TS18048
    ctx.params.LambdaServiceRequest = getFakeLambdaRequest({
      "/v3.0/{cardReferenceID}/private": {
        result: {
          orgID: "test-org-id",
          cardholderID: "test-user-id",
          statusCode: "Open",
          last4: "1234",
        },
        expectations: [{ key: "pathParams", value: { cardReferenceID: "card-one" } }],
      },
      "/v3.0/{userID}/private": {
        result: user,
        expectations: [{ key: "pathParams", value: { userID: "test-user-id" } }],
      },
      "/v3.0": {
        // getCommPrefs
        result: {
          items: [
            {
              emails: { allowDeclineAlerts: true },
              userID: "managerId",
            },
          ],
        },
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/{organizationID}": {
        result: org,
      },
      "/v3.0/private": {
        result: moreUsers,
        expectations: [{ key: "queryParams", value: { orgid: "test-org-id" } }],
      },
      "/v3.0/sendtemplate/private": {
        result: null,
        expectations: [
          { key: "pathParams", value: {} },
          { key: "queryParams", value: {} },
          {
            key: "body",
            value: {
              user: fm,
              cc: [],
              fields: {
                amount: "10",
                manager: "freaking manager (f-manager@example.com)",
                spender: "test user (test-user@example.com)",
                merchant: "SNEAKY JOE",
                cardLastFour: "1234",
                cardholder: "test user",
                code: "2",
                orgname: org.name,
                accountcode: "AC-001, AC-002",
                chfirstname: user.firstName,
                chlastname: user.lastName,
                chemail: user.emailAddress,
              },
              template: "decline-alerts-templates/2.html",
            },
          },
        ],
      },
    }) as any;

    const utils = new Utils(ctx);
    const message = {
      cardToken: "card-one",
      declineCode: "2",
      amount: "10",
      merchant: "SNEAKY JOE",
    };

    try {
      const res = await utils.prepareEmail(ctx, message);
      return res;
    } catch (err) {
      return err;
    }
  });
});
