import { describe, expect, it } from "vitest";

import { ImportUsers } from "../importUsers";

describe("Import validation", () => {
  describe("Validate user name", () => {
    it("should return false if text contains dashes", () => {
      expect(ImportUsers.nameContainsForbiddenCharacters("Madikizela-Mandela")).to.be.false;
    });
    it("should return false if text contains apostrophe", () => {
      expect(ImportUsers.nameContainsForbiddenCharacters("O'Connor")).to.be.false;
    });
    it("should return false if text contains space", () => {
      expect(ImportUsers.nameContainsForbiddenCharacters("Master Yoda")).to.be.false;
    });
    it("should return false if text contains letters", () => {
      expect(ImportUsers.nameContainsForbiddenCharacters("Smith")).to.be.false;
    });
    it("should return true if text contains numbers", () => {
      expect(ImportUsers.nameContainsForbiddenCharacters("123Smith")).to.be.true;
    });
    it("should return true if text contains special symbols such as !@#$%^&*()_+=[]{};:\\", () => {
      const symbols = '!@#$%^&*()_+=[]{};:"\\|,.<>/?~';
      [...symbols].forEach((s) => {
        expect(ImportUsers.nameContainsForbiddenCharacters(s)).to.be.true;
      });
    });
  });
});
