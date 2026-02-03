import { describe, expect, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { getMockContext } from "../Mocks";
import type { BaseTestContext } from "../Types";

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<BaseTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<BaseTestContext>;

describe("test-utils unit tests", () => {
  beforeEach((context) => {
    context.ctx = getMockContext({
      service: "test-utils",
      useLogger: false,
      params: { IsUnitTest: true },
    });
  });

  it("should have test context", ({ ctx }) => {
    expect(ctx.env).to.be.equal("dev");
  });
});
