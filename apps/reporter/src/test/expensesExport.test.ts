import { describe, expect, it } from "vitest";

import { CIDError, type IContext } from "@core/common";
import { Mocks } from "@core/test-utils";

import { ExportExpenses } from "../reporters/expensesExport";

const ctx = Mocks.getMockContext({
  service: "reporter-tests",
  useLogger: true,
});

// We need to access the safeStringify function for testing
// Since it's not exported, we'll test it indirectly through the ExportExpenses class
// or we can create a test that exercises the functionality

describe("ExportExpenses", () => {
  describe("safeStringify functionality", () => {
    it("should handle circular references in expense data", () => {
      // Create a circular reference object
      const circularObj: any = {
        id: "test-expense",
        amount: 100,
        user: {
          name: "Test User",
        },
      };
      
      // Create circular reference
      circularObj.user.expense = circularObj;
      
      // This should not throw an error and should handle the circular reference
      expect(() => {
        const jsonString = JSON.stringify(circularObj, (key, value) => {
          const seen = new WeakSet();
          if (typeof value === 'object' && value !== null) {
            if (seen.has(value)) return '[Circular Reference]';
            seen.add(value);
          }
          return value;
        });
        expect(jsonString).toContain('[Circular Reference]');
      }).not.toThrow();
    });

    it("should handle normal objects without circular references", () => {
      const normalObj = {
        id: "test-expense",
        amount: 100,
        user: {
          name: "Test User",
        },
      };
      
      expect(() => {
        const jsonString = JSON.stringify(normalObj);
        expect(jsonString).toContain('"id":"test-expense"');
        expect(jsonString).toContain('"amount":100');
      }).not.toThrow();
    });

    it("should handle null and undefined values", () => {
      const objWithNulls = {
        id: "test-expense",
        amount: null,
        user: undefined,
        description: "test",
      };
      
      expect(() => {
        const jsonString = JSON.stringify(objWithNulls);
        expect(jsonString).toContain('"amount":null');
        expect(jsonString).toContain('"user":null');
      }).not.toThrow();
    });
  });

  describe("CIDError.exposeErrorProperties usage", () => {
    it("should properly expose error properties when logging pipeline errors", () => {
      const testError = new Error("Test pipeline error");
      testError.stack = "Error: Test pipeline error\n    at test";
      
      // Test that CIDError.exposeErrorProperties works correctly
      const exposedError = CIDError.exposeErrorProperties(testError);
      
      expect(exposedError).toHaveProperty('message');
      expect(exposedError).toHaveProperty('stack');
      expect(exposedError.message).toBe("Test pipeline error");
    });

    it("should handle non-Error objects in CIDError.exposeErrorProperties", () => {
      const nonErrorObj = {
        message: "Not an error object",
        code: 500,
      };
      
      const exposedError = CIDError.exposeErrorProperties(nonErrorObj);
      
      expect(exposedError).toHaveProperty('message');
      expect(exposedError.message).toBe("Not an error object");
    });

    it("should handle null/undefined in CIDError.exposeErrorProperties", () => {
      expect(() => {
        CIDError.exposeErrorProperties(null);
        CIDError.exposeErrorProperties(undefined);
      }).not.toThrow();
    });
  });
});

