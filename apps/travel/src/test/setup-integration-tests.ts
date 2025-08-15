import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { type IContext } from "@core/common";
import { MongoInstance } from "@core/mongo";
import { getMockContext } from "@core/test-utils/src/Mocks";

import { MockServiceRequest } from "./utils";

vi.stubEnv("CID_LOG_LEVEL", "error");

export type TravelIntegrationTestContext = {
  ctx: IContext;
} & Context;

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<TravelIntegrationTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<TravelIntegrationTestContext>;

export function setup(context: TravelIntegrationTestContext) {
  context.ctx = getMockContext({
    service: "travel-tests",
    useLogger: false,
    params: {
      IsIntegrationTest: true,
      LambdaServiceRequest: MockServiceRequest,
      MongoInstance: new MongoInstance(undefined, "Center"),
    },
  });
  context.ctx.env = "stage";

  return () => {
    vi.restoreAllMocks();
  };
}

export async function teardown() {
  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}
