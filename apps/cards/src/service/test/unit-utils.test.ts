import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { Card } from "@core/center-sdk";
import { Time } from "@core/common";

describe("Card.getNewExpiry", () => {
  const mockDate = "2024-10-31T00:00:00Z";

  beforeAll(() => {
    vi.spyOn(Time, "now").mockReturnValue(mockDate);
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });
  it('should return correct expiry for scenario "setShippingPreference"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario: "setShippingPreference",
    });
    expect(expirationYYMM).toBe("2502");
    expect(previousExpirationYYMM).toBe("2102");
  });

  it('should return correct expiry for scenario "approachingNewExpiration"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario: "approachingNewExpiration",
    });
    expect(expirationYYMM).toBe("2501");
    expect(previousExpirationYYMM).toBe("2101");
  });

  it('should return correct expiry for scenario "cardWillRenew"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario: "cardWillRenew",
    });
    expect(expirationYYMM).toBe("2412");
    expect(previousExpirationYYMM).toBe("2012");
  });

  it('should return correct expiry for scenario "cardRenewed"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({ scenario: "cardRenewed" });
    expect(expirationYYMM).toBe("2411");
    expect(previousExpirationYYMM).toBe("2011");
  });

  it('should return correct expiry for scenario "cardRenewed" for VC', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario: "cardRenewed",
      cardFormat: "virtual",
    });
    expect(expirationYYMM).toBe("2811");
    expect(previousExpirationYYMM).toBe("2411");
  });

  it('should return correct expiry for scenario "didReceiveCard"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario: "didReceiveCard",
    });
    expect(expirationYYMM).toBe("2410");
    expect(previousExpirationYYMM).toBe("2010");
  });

  it('should return correct expiry when daysBeforeExpiry is sent"', () => {
    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({ monthsToExpiry: 4 });
    expect(expirationYYMM).toBe("2501");
    expect(previousExpirationYYMM).toBe("2101");
  });
});
