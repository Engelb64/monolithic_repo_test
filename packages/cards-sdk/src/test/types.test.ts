import { describe, expect, it } from "vitest";

import { CardBehavior } from "../";

describe("Types", () => {
  /** This test mostly exists so cards-sdk has at least one test. */
  it("CardBehavior should be valid", () => {
    expect(CardBehavior.neverReset).toBe("neverReset");
    expect(CardBehavior.standard).toBe("standard");
    expect(CardBehavior.singleTransaction).toBe("singleTransaction");
  });
});
