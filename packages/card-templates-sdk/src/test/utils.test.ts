import { describe, expect, it } from "vitest";

import { MCCGroups, type ValidMCC } from "@core/merchants-sdk";

import {
  getCountOfMCCsInGroup,
  getCountOfMCCsInRule,
  getMCCGroupsAffectedByRule,
  getMCCsInRuleForGroup,
  getParentGroupsForMccs,
  isMCCGroupPartiallySelected,
  validateLimits,
  validateMerchantRules,
  type MerchantLimitRule,
  type MerchantRestrictionRule,
} from "../";

describe("validateMerchantRules", () => {
  it("Valid rules with allow restriction rule", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5499", "5541"],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [
          { ID: "30001", code: "fuel" },
          { ID: "30005", code: "airline" },
        ],
        mccs: ["5499", "5541"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: true });
  });

  it("Valid rules with deny restriction rule", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "deny",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5499", "5541"],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [{ ID: "30011", code: "medical" }],
        mccs: ["9211", "9222"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: true });
  });

  it("Has limit rule for MCC in blocked MCC group", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "deny",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: [],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [],
        mccs: ["0763"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });

  it("Has limit rule for MCC group that is blocked", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "deny",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: [],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [{ ID: "30001", code: "fuel" }],
        mccs: [],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });

  it("Has limit rule for MCC that is blocked", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "deny",
      mccGroups: [],
      mccs: ["0763"],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [],
        mccs: ["0763"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });

  it("Has limit rule for MCC that is not in allowed rule", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [],
      mccs: ["0763"],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [],
        mccs: ["4468"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });

  it("Has limit rule for MCC that doesn't have its parent group in allowed rule", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: [],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [],
        mccs: ["5533"],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });

  it("Has limit rule for MCC group that is not in allowed rule", () => {
    const restrictionRule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: [],
    };
    const limitRules: MerchantLimitRule[] = [
      {
        controlType: "spendingLimit",
        mccGroups: [{ ID: "30002", code: "vehicleMaintenance" }],
        mccs: [],
        cardLimit: 10000,
        dailyLimit: 5000,
        transactionLimit: 200,
      },
    ];

    expect(
      validateMerchantRules({
        restrictionRule,
        limitRules,
      }),
    ).toEqual({ isValid: false, errors: ["There is a conflict in the rules"] });
  });
});

describe("getCountOfMCCsInGroup", () => {
  it("Returns count of MCCs in group when group was selected", () => {
    const rule: MerchantLimitRule = {
      controlType: "spendingLimit",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5532", "5935", "7535", "7011"],
      cardLimit: 10000,
      dailyLimit: 5000,
      transactionLimit: 200,
    };

    expect(getCountOfMCCsInGroup(rule, "30001")).toBe(7);
  });

  it("Returns count of MCCs in group when individual mccs were selected", () => {
    const rule: MerchantLimitRule = {
      controlType: "spendingLimit",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5532", "5935", "7535", "7011"],
      cardLimit: 10000,
      dailyLimit: 5000,
      transactionLimit: 200,
    };

    expect(getCountOfMCCsInGroup(rule, "30002")).toBe(3);
  });
});

describe("getCountOfMCCsInRule", () => {
  it("Returns count of MCCs in rule", () => {
    const rule: MerchantLimitRule = {
      controlType: "spendingLimit",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5532", "5935", "7535", "7011"],
      cardLimit: 10000,
      dailyLimit: 5000,
      transactionLimit: 200,
    };

    const expectedLength =
      Object.keys(MCCGroups.fuel.mccs).length +
      Object.keys(MCCGroups.airline.mccs).length +
      rule.mccs.length;
    expect(getCountOfMCCsInRule(rule)).toBe(expectedLength);
  });
});

describe("isMCCGroupPartiallySelected", () => {
  it("Returns true if group is partially selected", () => {
    const rule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: ["5511"],
    };
    expect(isMCCGroupPartiallySelected(rule, "30002")).toBe(true);
  });

  it("Returns false if group is not selected", () => {
    const rule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [{ ID: "30005", code: "airline" }],
      mccs: [],
    };
    expect(isMCCGroupPartiallySelected(rule, "30002")).toBe(false);
  });

  it("Returns false if group is fully selected", () => {
    const rule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [
        { ID: "30001", code: "fuel" },
        { ID: "30005", code: "airline" },
      ],
      mccs: [],
    };
    expect(isMCCGroupPartiallySelected(rule, "30001")).toBe(false);
  });
});

describe("getMCCGroupsAffectedByRule", () => {
  it("Returns all groups that have at least one MCC selected or the entire group selected", () => {
    const rule: MerchantLimitRule = {
      controlType: "spendingLimit",
      mccGroups: [{ ID: "30001", code: "fuel" }],
      mccs: ["5533", "5935"],
      cardLimit: 10000,
      dailyLimit: 5000,
      transactionLimit: 200,
    };
    const affected = getMCCGroupsAffectedByRule(rule);
    expect(affected.some((g) => g.ID === "30001")).toBe(true);
    expect(affected.some((g) => g.ID === "30010")).toBe(false);
  });

  it("Returns an empty array when no MCCs or groups are selected", () => {
    const rule: MerchantLimitRule = {
      controlType: "spendingLimit",
      mccGroups: [],
      mccs: [],
      cardLimit: 10000,
      dailyLimit: 5000,
      transactionLimit: 200,
    };
    const affected = getMCCGroupsAffectedByRule(rule);
    expect(affected).toEqual([]);
  });
});

describe("getMCCsInRuleForGroup", () => {
  it("Returns only the MCCs in the rule that belong to the specified group", () => {
    const rule: MerchantRestrictionRule = {
      controlType: "allow",
      mccGroups: [],
      mccs: ["5532", "5533", "5541", "5935"],
    };
    const groupID = "30001";
    const mccsInGroup = getMCCsInRuleForGroup(rule, groupID);
    expect(mccsInGroup).toEqual([
      {
        ID: "5541",
        name: "Service Stations (with or without Ancillary Services)",
      },
    ]);
  });

  it("Returns an empty array if none of the MCCs in the rule belong to the specified group", () => {
    const rule: MerchantRestrictionRule = {
      controlType: "deny",
      mccGroups: [],
      mccs: ["4582", "5992"],
    };
    const groupID = "30001";
    const mccsInGroup = getMCCsInRuleForGroup(rule, groupID);
    expect(mccsInGroup).toEqual([]);
  });
});

describe("validateLimits", () => {
  it("Sets an error if totalCardLimit is not provided", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: undefined,
      maxDailyLimit: 10000,
      singleTransactionLimit: 1000,
    });
    expect(result.totalCardLimit).toBe("Please enter an amount");
  });

  it("Sets an error if totalCardLimit is below MIN_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 99,
      maxDailyLimit: 200,
      singleTransactionLimit: 200,
    });
    expect(result.totalCardLimit).toBe("Must be greater than 0");
  });

  it("Sets an error if totalCardLimit exceeds MAX_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 1000000000,
      maxDailyLimit: 200,
      singleTransactionLimit: 200,
    });
    expect(result.totalCardLimit).toBe("Must be less than or equal to 9,999,999");
  });

  it("Sets an error if maxDailyLimit < MIN_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 10000,
      maxDailyLimit: 50,
      singleTransactionLimit: 200,
    });
    expect(result.maxDailyLimit).toBe("Must be greater than 0");
  });

  it("Sets an error if maxDailyLimit > MAX_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 1000000001,
      maxDailyLimit: 1000000000,
      singleTransactionLimit: 200,
    });
    expect(result.maxDailyLimit).toBe("Must be less than or equal to 9,999,999");
  });

  it("Sets an error if singleTransactionLimit < MIN_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 10000,
      maxDailyLimit: 2000,
      singleTransactionLimit: 50,
    });
    expect(result.singleTransactionLimit).toBe("Must be greater than 0");
  });

  it("Sets an error if singleTransactionLimit > MAX_LIMIT", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 1000000002,
      maxDailyLimit: 1000000001,
      singleTransactionLimit: 1000000000,
    });
    expect(result.singleTransactionLimit).toBe("Must be less than or equal to 9,999,999");
  });

  it("Sets an error if maxDailyLimit > totalCardLimit", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 5000,
      maxDailyLimit: 6000,
      singleTransactionLimit: 200,
    });
    expect(result.maxDailyLimit).toBe("Must be lower than total card limit");
  });

  it("Sets an error if singleTransactionLimit > maxDailyLimit", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 10000,
      maxDailyLimit: 1000,
      singleTransactionLimit: 2000,
    });
    expect(result.singleTransactionLimit).toBe("Must be lower than max daily limit");
  });

  it("Has no errors if limits are valid", () => {
    const result: Record<string, string> = {};
    validateLimits({
      result,
      totalCardLimit: 10000,
      maxDailyLimit: 5000,
      singleTransactionLimit: 200,
    });
    expect(Object.keys(result).length).toBe(0);
  });
});

describe("getParentGroupsForMccs", () => {
  it("Returns distinct parent groups for the given MCCs", () => {
    const mccs: ValidMCC[] = ["5532", "5935", "5541"];
    const expectedParentGroupIds = ["30002", "30001"];
    const parentGroups = getParentGroupsForMccs(mccs);
    expect(parentGroups).toBeInstanceOf(Array);
    expect(parentGroups.length).toBeGreaterThan(0);
    const parentGroupIds = parentGroups.map((g) => g.ID);
    expect(parentGroupIds).toEqual(expectedParentGroupIds);
  });

  it("Returns an empty array if no MCCs provided", () => {
    const parentGroups = getParentGroupsForMccs([]);
    expect(parentGroups).toEqual([]);
  });
});
