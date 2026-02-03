import { describe, expect, it } from "vitest";

import { CardBehavior } from "@core/cards-sdk";

import type { DBLimitRule, ICardTemplatesSchema } from "../";

describe("ICardTemplatesSchema Types", () => {
  it("Valid ICardTemplatesSchema object", () => {
    const validCardTemplate: ICardTemplatesSchema = {
      "GSI1-SK": "gsi1-sort-key",
      "GSI2-SK": "gsi2-sort-key",
      PK: "partition-key",
      SK: "sort-key",
      createdAt: "2024-01-01T00:00:00Z",
      modifiedAt: "2024-01-02T00:00:00Z",
      isDefault: true,
      areRulesEnabled: true,
      name: "Sample Template",
      type: CardBehavior.standard,
    };

    expect(validCardTemplate).toBeDefined();
  });

  it("Valid DBLimitRule object", () => {
    const validLimitRule: DBLimitRule = {
      cardLimit: 1000,
      dailyLimit: 5000,
      transactionLimit: 200,
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30002", code: "travel" },
      ],
      mccs: "1234,2345,3456",
    };

    expect(validLimitRule).toBeDefined();
  });
});
