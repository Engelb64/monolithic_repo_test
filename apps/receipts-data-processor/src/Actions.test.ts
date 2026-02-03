import { beforeEach, describe, expect, it } from "vitest";

import type { ISmartReceiptsRecord } from "@core/center-sdk";

import { ReceiptActions } from "./Actions";

describe("ReceiptActions.execute", () => {
  let mockEntity: ISmartReceiptsRecord;

  beforeEach(() => {
    // Reset entity before each test
    mockEntity = {
      complianceConfidenceLevel: 100,
      amount: 500,
      merchant: { name: "Test Merchant" },
      transactionDateTime: "2025-01-01T10:00:00Z",
      receiptData: undefined,
    } as unknown as ISmartReceiptsRecord;
  });

  describe("Scenario 1: Empty actions array", () => {
    it("should return without doing anything when actions array is empty", async () => {
      const entityBefore = { ...mockEntity };

      await ReceiptActions.execute({
        actions: [],
        entity: mockEntity,
      });

      // Entity should not be modified
      expect(mockEntity.complianceConfidenceLevel).toBe(entityBefore.complianceConfidenceLevel);
    });
  });

  describe("Scenario 2: Single action", () => {
    it("should execute a single decrease action correctly", async () => {
      await ReceiptActions.execute({
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: 25,
          },
        ],
        entity: mockEntity,
      });

      expect(mockEntity.complianceConfidenceLevel).toBe(75); // 100 - 25
    });

    it("should decrement nested property correctly", async () => {
      mockEntity.receiptData = { totalAmount: 100 } as any;

      await ReceiptActions.execute({
        actions: [
          {
            operator: "decrease",
            property: "receiptData.totalAmount",
            value: 30,
          },
        ],
        entity: mockEntity,
      });

      expect(mockEntity.receiptData?.totalAmount).toBe(70); // 100 - 30
    });
  });

  describe("Scenario 3: Multiple actions (≥3) - CRITICAL LOOP TEST", () => {
    it("should execute ALL actions sequentially (not just the first one)", async () => {
      const actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 10 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 20 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 30 },
      ];

      await ReceiptActions.execute({
        actions,
        entity: mockEntity,
      });

      // ❌ If bug exists (return inside loop): 100 - 10 = 90
      // ✅ If fixed (complete loop): 100 - 10 - 20 - 30 = 40
      expect(mockEntity.complianceConfidenceLevel).toBe(40);
    });

    it("should process 5 actions in sequence", async () => {
      const actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 5 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 10 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 15 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 20 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
      ];

      await ReceiptActions.execute({
        actions,
        entity: mockEntity,
      });

      // ❌ Bug: 100 - 5 = 95
      // ✅ Fixed: 100 - 5 - 10 - 15 - 20 - 25 = 25
      expect(mockEntity.complianceConfidenceLevel).toBe(25);
    });

    it("should process actions on different properties", async () => {
      mockEntity.receiptData = { totalAmount: 1000 } as any;

      const actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 50 },
        { operator: "decrease", property: "receiptData.totalAmount", value: 200 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
      ];

      await ReceiptActions.execute({
        actions,
        entity: mockEntity,
      });

      // If loop works, all should be applied
      expect(mockEntity.complianceConfidenceLevel).toBe(25); // 100 - 50 - 25
      expect(mockEntity.receiptData?.totalAmount).toBe(800); // 1000 - 200
    });
  });

  describe("Scenario 4: Asynchronous behavior", () => {
    it("should properly await async execution", async () => {
      // This test verifies that await is working
      const startValue = mockEntity.complianceConfidenceLevel!;

      await ReceiptActions.execute({
        actions: [{ operator: "decrease", property: "complianceConfidenceLevel", value: 30 }],
        entity: mockEntity,
      });

      // If it didn't await, the value might not be updated yet
      expect(mockEntity.complianceConfidenceLevel).toBe(startValue - 30);
    });
  });

  describe("Scenario 5: Error handling", () => {
    it("should throw error when action ID is invalid", async () => {
      await expect(
        ReceiptActions.execute({
          actions: [
            {
              operator: "invalid_operator",
              property: "complianceConfidenceLevel",
              value: 10,
            },
          ],
          entity: mockEntity,
        }),
      ).rejects.toThrow('"undefined" is an invalid action ID.');
    });

    it("should throw error on first invalid action and not process following ones", async () => {
      const actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 10 },
        { operator: "invalid", property: "complianceConfidenceLevel", value: 20 }, // Invalid
        { operator: "decrease", property: "complianceConfidenceLevel", value: 30 },
      ];

      await expect(
        ReceiptActions.execute({
          actions,
          entity: mockEntity,
        }),
      ).rejects.toThrow();

      // First action was executed before error
      expect(mockEntity.complianceConfidenceLevel).toBe(90);
    });
  });

  describe("Scenario 6: Edge cases", () => {
    it("should handle undefined value in property", async () => {
      mockEntity.complianceConfidenceLevel = undefined as any;

      await ReceiptActions.execute({
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: 10,
          },
        ],
        entity: mockEntity,
      });

      // undefined - 10 = NaN
      expect(isNaN(mockEntity.complianceConfidenceLevel as number)).toBe(true);
    });

    it("should create nested properties if they don't exist", async () => {
      // Entity without receiptData
      mockEntity.receiptData = undefined as any;

      await ReceiptActions.execute({
        actions: [
          {
            operator: "decrease",
            property: "receiptData.newProperty",
            value: 50,
          },
        ],
        entity: mockEntity,
      });

      // The set() function should create the object
      expect(mockEntity.receiptData).toBeDefined();
      // undefined - 50 = NaN (correct JavaScript behavior)
      expect(isNaN((mockEntity.receiptData as any)?.newProperty)).toBe(true);
    });
  });

  describe("Integration test with DecisionModel (real behavior)", () => {
    it("should simulate the real DecisionModelService behavior", async () => {
      // This is the real pattern: each rule has 1 action
      const rule1Actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
      ];
      const rule2Actions = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
      ];

      // Simulates the DecisionModelService loop
      await ReceiptActions.execute({ actions: rule1Actions, entity: mockEntity });
      await ReceiptActions.execute({ actions: rule2Actions, entity: mockEntity });

      expect(mockEntity.complianceConfidenceLevel).toBe(50); // 100 - 25 - 25
    });

    it("should fail if we try to pass multiple actions in a single rule (revealing the bug)", async () => {
      // This is the scenario that doesn't work currently if there's a return in the loop
      const multipleActionsInOneRule = [
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
        { operator: "decrease", property: "complianceConfidenceLevel", value: 25 },
      ];

      await ReceiptActions.execute({
        actions: multipleActionsInOneRule,
        entity: mockEntity,
      });

      // ❌ With bug (return in loop): 75
      // ✅ Without bug: 50
      expect(mockEntity.complianceConfidenceLevel).toBe(50);
    });
  });
});
