import { describe, expect, it } from "vitest";

import { parseMerchantNameAndLocation } from "../merchants";

describe("Merchants", () => {
  describe("parseMerchantNameAndLocation", () => {
    it("parseMerchantNameAndLocation extracts name from NameAndLocation", () => {
      const nameAndLocation = "STARBUCKS STORE 03296    SEATTLE      WA";
      const mcc = "5814";
      const merchantData = parseMerchantNameAndLocation(nameAndLocation, mcc);
      expect(merchantData).to.deep.equal({
        name: "STARBUCKS STORE 03296",
        location: "SEATTLE      WA",
        mcc,
      });
    });
    it("parseMerchantNameAndLocation extracts name and submerchant from nameAndLocation", () => {
      const nameAndLocation = "BC.*BASECAMP 2 2677969 CHICAGO       IL";
      const mcc = "5045";
      const merchantData = parseMerchantNameAndLocation(nameAndLocation, mcc);
      expect(merchantData).to.deep.equal({
        name: "BC.*BASECAMP 2 2677969",
        location: "CHICAGO       IL",
        mcc,
        facilitatorName: "BC.",
        submerchantName: "BASECAMP 2 2677969",
      });
    });
    it("parseMerchantNameAndLocation extracts UNKNOWN name from nameAndLocation", () => {
      const nameAndLocation = "*                      CHICAGO       IL";
      const mcc = 5045;
      const merchantData = parseMerchantNameAndLocation(nameAndLocation, mcc);
      expect(merchantData).to.deep.equal({
        name: "UNKNOWN",
        location: "CHICAGO       IL",
        mcc: String(mcc),
      });
    });
    it("parseMerchantNameAndLocation extracts UNKNOWN submerchantName from nameAndLocation", () => {
      const nameAndLocation = "BC.*                   CHICAGO       IL";
      const mcc = 5045;
      const merchantData = parseMerchantNameAndLocation(nameAndLocation, mcc);
      expect(merchantData).to.deep.equal({
        name: "BC.*",
        location: "CHICAGO       IL",
        mcc: String(mcc),
        facilitatorName: "BC.",
        submerchantName: "UNKNOWN",
      });
    });
    it("parseMerchantNameAndLocation extracts UNKNOWN name from null nameAndLocation", () => {
      let merchantData = parseMerchantNameAndLocation(null);
      expect(merchantData).to.deep.equal({
        name: "UNKNOWN",
        location: "",
      });
      merchantData = parseMerchantNameAndLocation(null, 1000);
      expect(merchantData).to.deep.equal({
        name: "UNKNOWN",
        location: "",
        mcc: "1000",
      });
    });
  });
});
