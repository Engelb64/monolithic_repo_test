import _ from "lodash";
import moment from "moment";

import { Utils, type IContext, type Types } from "@core/common";
import { setContextOnParams } from "@core/common/src/classes/Context";
import type { LambdaApi } from "@core/service";

/**
 * This is a helper function to write an easily-seen log to the console, for
 * "print debugging". Ideally, any use of it should not actually be committed.
 */
export function testLog(message: unknown, ...optionalParams: unknown[]) {
  console.log();
  console.log(message, ...optionalParams);
  console.log();
}

/**
 * Returns an instance of the provided API class with context set similarly to
 * if it had passed through MicroService.createCIDContext() like it would during
 * actual invocation by Lambda.
 *
 * @deprecated For an alternative, pass the ctx output from Mocks#getMockContext into new API(ctx.params)
 *             (see travel/src/test/setup-unit-tests.ts for an example).
 */
export function getTestAPI(
  apiClass: new (_params: Types.IDependencies) => LambdaApi,
  params: Types.IDependencies,
  ctx: IContext,
): LambdaApi {
  // Ensure we are running in unit-test context
  params.IsUnitTest = true;
  const api = new apiClass(params);
  _.merge(ctx.params, params);

  // Ensure that the params are properly bonded to this ctx instance
  setContextOnParams(ctx);

  return api;
}

export async function apiCallWithTestAndRetry(
  checkResponse: () => Promise<boolean>,
  { maxRetry = 4, defaultWaitTime = 1000 }: { defaultWaitTime?: number; maxRetry?: number } = {},
): Promise<boolean> {
  const startTime = Date.now();
  let isAsExpected = false;

  for (let retryCount = 0; retryCount < maxRetry; retryCount++) {
    isAsExpected = await checkResponse();
    if (isAsExpected) {
      break;
    }

    const delay = retryCount + 1;
    const jitter = _.random(0.1, 2);
    const waitTime = (delay + jitter) * defaultWaitTime;
    console.log(`retry ${retryCount} wait ${waitTime}`);
    await Utils.wait(waitTime);
  }

  if (!isAsExpected) {
    const diff = moment.duration(Date.now() - startTime);
    const ms = diff.asMilliseconds();
    throw new Error(`Giving up on calling endpoint after ${ms} ms`);
  }

  return isAsExpected;
}
