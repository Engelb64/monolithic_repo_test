import { ERP_SOURCE_TYPES, ERP_TYPE_CODE, getConnector } from "../erp";

describe("utils/erp", () => {
  it("should export a constant for erpTypes", () => {
    expect(ERP_TYPE_CODE).toBeDefined();
  });

  it("should export constant for Source types", () => {
    expect(ERP_SOURCE_TYPES).toBeDefined();
  });

  it("should export a getConnector function", () => {
    expect(getConnector).toBeDefined();
    expect(typeof getConnector).toBe("function");
  });

  describe("eRP_TYPE_CODE", () => {
    it("should be aware of quickbooks connector", () => {
      expect(ERP_TYPE_CODE.quickbooks).toBeDefined();
    });
  });

  describe("eRP_SOURCE_TYPES", () => {
    it("should know about sources", () => {
      expect(ERP_SOURCE_TYPES.expensetypes).toBeDefined();
      expect(ERP_SOURCE_TYPES.costcenters).toBeDefined();
      expect(ERP_SOURCE_TYPES.settings).toBeDefined();
    });
  });

  describe("getConnector", () => {
    it("should be a function", () => {
      expect(typeof getConnector).toBe("function");
    });
    // function is used to detect pressence, so must return falsy if no connector is found and not throw
    it("should return falsy if not given an erpType", () => {
      expect(getConnector([])).toBeFalsy();
    });

    it("should return falsy if erpType is not a known erpType", () => {
      const connector = { type: "test" };
      expect(getConnector([connector], "test")).toBeFalsy();
    });

    it("should return falsy if erpType is not in passed connectors", () => {
      expect(getConnector([], ERP_TYPE_CODE.mock)).toBeFalsy();
    });

    it("should return falsy if no connectors are passed", () => {
      expect(getConnector(undefined, "test")).toBeFalsy();
    });

    it("should return truthy if found connector", () => {
      const connector = { type: ERP_TYPE_CODE.mock };
      expect(getConnector([connector], ERP_TYPE_CODE.mock)).toBeTruthy();
    });

    it("should return found connector", () => {
      const connector = { type: ERP_TYPE_CODE.mock };
      expect(getConnector([connector], ERP_TYPE_CODE.mock)).toBe(connector);
    });
  });
});
