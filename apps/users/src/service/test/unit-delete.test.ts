import { describe, expect, it } from "vitest";

import DeleteUser from "../delete";

describe("DeleteUser Service", () => {
  describe("isPendingAuthorizationError", () => {
    it("should return true for outstanding auth errors", () => {
      const error = { message: "outstanding auth cannot stop" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });

    it("should return true for card outstanding auth errors", () => {
      const error = { message: "card has an outstanding auth cannot stop" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });

    it("should return true for pending authorization errors", () => {
      const error = { message: "pending authorization" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });

    it("should return true for authorization pending errors", () => {
      const error = { message: "authorization pending" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });

    it("should return true for Corpay specific error code", () => {
      const error = { message: "Error 01215" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });

    it("should return false for other errors", () => {
      const error = { message: "Some other error" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.false;
    });

    it("should handle errors without message property", () => {
      const error = "String error";
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.false;
    });

    it("should handle null/undefined errors", () => {
      expect(DeleteUser["isPendingAuthorizationError"](null)).to.be.false;
      expect(DeleteUser["isPendingAuthorizationError"](undefined)).to.be.false;
    });

    it("should handle empty object errors", () => {
      const error = {};
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.false;
    });

    it("should handle case insensitive matching", () => {
      const error = { message: "OUTSTANDING AUTH CANNOT STOP" };
      expect(DeleteUser["isPendingAuthorizationError"](error)).to.be.true;
    });
  });
});
