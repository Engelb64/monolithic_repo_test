import { expect } from "vitest";

import type { IContext } from "@core/common";

import { Expect } from "./Expect";
import { OAuth } from "./OAuth";

const credentialsConfigName = "integration-test-creds";

/**
 * This is the list of test credentials stored in the {credentialsConfigName} config file.
 *
 * Use them via a call like this:
 *
 *   const testUser = authTestUser(ctx, TestCredentials.ios.FM);
 */
export const TestCredentials = {
  CR: {
    CR: "CR",
  },
  importer: {
    FM: "belka-FM",
  },
  centerCredit: {
    FM: "centerCredit-FM",
  },
  stageCredit: {
    FM: "stage-credit-FM",
    SP: "stage-credit-SP",
  },
  erpconnectors: {
    intacctFM: "erpconnectors-intacct-FM",
    intacctSP: "erpconnectors-intacct-SP",
    netsuiteFM: "erpconnectors-netsuite-FM",
    netsuiteSP: "erpconnectors-netsuite-SP",
  },
  ios: {
    FM: "ios-FM",
    SP: "ios-SP",
    ea1SP: "ios-SP-ea1",
  },
  multientity: {
    FM1: "multientity1-FM",
    FM2: "multientity2-FM",
  },
  performance: {
    FM: "perf-FM",
    SP: "perf-SP",
  },
  reimbursement: {
    FM: "reimbursement-FM",
    SP: "reimbursement-SP",
  },
  travel: {
    TM: "test-spotnana-TM",
  },
  v3test: {
    FM: "v3test-FM",
    SP: "v3test-SP",
    SP2: "v3test-SP-2",
    SP3: "v3test-SP-3",
  },
} as const;

type TBaseTestUser = {
  loginID: string;
  orgID: string;
  userID: string;
};

type TTestCredentials = TBaseTestUser & {
  password: string;
};

export type TTestAuth = TBaseTestUser & {
  accessToken: string;
  refreshToken?: string;
};

type TCredentialsConfig = Record<string, TTestCredentials>;

let credentialsEnvCache: string;
let credentialsConfigCache: TCredentialsConfig;
const authCache: Record<string, TTestAuth> = {};

/**
 * This method is exported in order for it to be accessible to the tests for this package.
 * Please do not use it elsewhere.
 */
export const getCredentialsConfig = async (ctx: IContext): Promise<TCredentialsConfig> => {
  // Verify that we didn't switch envs
  if (credentialsEnvCache) {
    expect(credentialsEnvCache).to.equal(ctx.env);
  }
  credentialsEnvCache = ctx.env;
  if (!credentialsConfigCache) {
    credentialsConfigCache = await ctx.queryConfig<TCredentialsConfig>(credentialsConfigName);
  }
  return credentialsConfigCache;
};

export const authTestUser = async (
  ctx: IContext,
  credentialName: string,
  { useCache = true }: { useCache?: boolean } = {},
): Promise<TTestAuth> => {
  const config = await getCredentialsConfig(ctx);
  const credentials = config[credentialName];
  Expect.exists(credentials, `test credentials: ${credentialName}`);

  if (!authCache[credentialName] || !useCache) {
    const response = await OAuth.getToken(
      ctx.env,
      "v3.0",
      credentials.loginID,
      credentials.password,
    );
    authCache[credentialName] = {
      loginID: credentials.loginID,
      orgID: credentials.orgID,
      userID: credentials.userID,
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
    };
  }
  return authCache[credentialName]!;
};

/** Wrapper around authTestUser that only returns the access token */
export const getAuthToken = async (
  ctx: IContext,
  credentialName: string,
  { useCache = true }: { useCache?: boolean } = {},
): Promise<string> => {
  const auth = await authTestUser(ctx, credentialName, { useCache });
  return auth.accessToken;
};
