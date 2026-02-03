import { allMCCs, MCCGroups, type MCC, type MCCGroup, type ValidMCC } from "@core/merchants-sdk";

import type { CardTemplate, MerchantLimitRule, MerchantRestrictionRule } from "./types";

const MIN_LIMIT = 100;
const MIN_LIMIT_ERROR = "Must be greater than 0";
const MAX_LIMIT = 999999900;
const MAX_LIMIT_ERROR = "Must be less than or equal to 9,999,999";

export const getMCCGroups = (): MCCGroup[] => {
  return Object.values(MCCGroups);
};

export const getCountOfMCCsInGroup = (
  rule: MerchantLimitRule | MerchantRestrictionRule,
  groupID: string,
) => {
  const mccDict = getMCCGroups();
  const mccGroup = mccDict.find((dictGroup) => dictGroup.ID === groupID)!;

  // If group is selected, return all mccs in group
  if (rule.mccGroups.some((ruleMccGroup) => ruleMccGroup.ID === groupID)) {
    return Object.keys(mccGroup.mccs).length;
  }

  // If group is not selected, return all mccs in group that are selected
  return rule.mccs.filter((mcc) => mccGroup.mccs[mcc]).length;
};

export const getCountOfMCCsInRule = (rule: MerchantLimitRule | MerchantRestrictionRule) => {
  const mccDict = getMCCGroups();
  return mccDict.reduce((acc, mccGroup) => {
    return acc + getCountOfMCCsInGroup(rule, mccGroup.ID);
  }, 0);
};

export const isMCCGroupPartiallySelected = (
  rule: MerchantLimitRule | MerchantRestrictionRule,
  groupID: string,
) => {
  const mccDict = getMCCGroups();
  const count = getCountOfMCCsInGroup(rule, groupID);
  return (
    Object.keys(mccDict.find((group) => group.ID === groupID)!.mccs).length !== count && count > 0
  );
};

export const getMCCGroupsAffectedByRule = (rule: MerchantLimitRule | MerchantRestrictionRule) => {
  const mccDict = getMCCGroups();
  return mccDict.filter((group) => getCountOfMCCsInGroup(rule, group.ID) > 0);
};

export const getMCCsInRuleForGroup = (
  rule: MerchantLimitRule | MerchantRestrictionRule,
  groupID: string,
) => {
  const mccDict = getMCCGroups();
  const mccGroup = mccDict.find((dictGroup) => dictGroup.ID === groupID)!;

  if (rule.mccGroups.some((ruleMccGroup) => ruleMccGroup.ID === groupID)) {
    return Object.values(mccGroup.mccs);
  }

  const result: MCC[] = [];
  rule.mccs.forEach((mcc) => {
    if (mccGroup.mccs[mcc]) {
      result.push(mccGroup.mccs[mcc]!);
    }
  });

  return result;
};

/*
 * Validate merchant rules
 * Make sure that if mcc is in block or isn't in allow list, it's not in limit list
 */
export const validateMerchantRules = ({
  restrictionRule,
  limitRules,
  shouldAllowLimitRulesWithoutRestrictRule = false,
}: {
  limitRules: MerchantLimitRule[];
  restrictionRule: MerchantRestrictionRule;
  shouldAllowLimitRulesWithoutRestrictRule?: boolean;
}): {
  isValid: boolean;
  errors?: string[];
} => {
  const mccDict = getMCCGroups();
  if (
    !restrictionRule.mccGroups.length &&
    !restrictionRule.mccs.length &&
    !shouldAllowLimitRulesWithoutRestrictRule
  ) {
    return {
      isValid: false,
      errors: ["At least one MCC group or MCC must be selected for merchant restriction"],
    };
  }

  if (restrictionRule.controlType === "allow") {
    const allowedMccGroups = new Set(restrictionRule.mccGroups.map((group) => group.ID));
    const allowedMccs = restrictionRule.mccGroups.reduce((acc, group) => {
      const allowedGroup = mccDict.find((mccGroup) => mccGroup.ID === group.ID)!;
      return [...acc, ...Object.keys(allowedGroup.mccs)];
    }, [] as string[]);
    allowedMccs.push(...restrictionRule.mccs);
    const allowedMccsSet = new Set(allowedMccs);

    const hasInvalidMccGroups = limitRules.some((limitRule) => {
      return limitRule.mccGroups.some((group) => !allowedMccGroups.has(group.ID));
    });
    if (hasInvalidMccGroups) {
      return {
        isValid: false,
        errors: ["There is a conflict in the rules"],
      };
    }
    const invalidMccs = limitRules.some((limitRule) => {
      return limitRule.mccs.some((mcc) => !allowedMccsSet.has(mcc));
    });
    if (invalidMccs) {
      return {
        isValid: false,
        errors: ["There is a conflict in the rules"],
      };
    }
  }

  if (restrictionRule.controlType === "deny") {
    const deniedMccGroups = new Set(restrictionRule.mccGroups.map((group) => group.ID));
    const deniedMccs = restrictionRule.mccGroups.reduce((acc, group) => {
      const deniedGroup = mccDict.find((mccGroup) => mccGroup.ID === group.ID)!;
      return [...acc, ...Object.keys(deniedGroup.mccs)];
    }, [] as string[]);
    deniedMccs.push(...restrictionRule.mccs);
    const deniedMccsSet = new Set(deniedMccs);

    const hasInvalidMccGroups = limitRules.some((limitRule) => {
      return limitRule.mccGroups.some((group) => deniedMccGroups.has(group.ID));
    });
    if (hasInvalidMccGroups) {
      return {
        isValid: false,
        errors: ["There is a conflict in the rules"],
      };
    }
    const invalidMccs = limitRules.some((limitRule) => {
      return limitRule.mccs.some((mcc) => deniedMccsSet.has(mcc));
    });
    if (invalidMccs) {
      return {
        isValid: false,
        errors: ["There is a conflict in the rules"],
      };
    }
  }

  return { isValid: true };
};

// Card limit in cents. 100 = $1.00, 10000 = $100.00, etc.
// Also, limit must not contain cents, e.g, 10055 = $100.55 is not allowed
export const validateLimits = ({
  result,
  totalCardLimit,
  maxDailyLimit,
  singleTransactionLimit,
}) => {
  if (!totalCardLimit) {
    result.totalCardLimit = "Please enter an amount";
  }
  if (totalCardLimit != null && totalCardLimit < MIN_LIMIT) {
    result.totalCardLimit = MIN_LIMIT_ERROR;
  }
  if (totalCardLimit != null && totalCardLimit >= MAX_LIMIT) {
    result.totalCardLimit = MAX_LIMIT_ERROR;
  }
  if (maxDailyLimit != null && maxDailyLimit < MIN_LIMIT) {
    result.maxDailyLimit = MIN_LIMIT_ERROR;
  }
  if (maxDailyLimit != null && maxDailyLimit >= MAX_LIMIT) {
    result.maxDailyLimit = MAX_LIMIT_ERROR;
  }
  if (singleTransactionLimit != null && singleTransactionLimit < MIN_LIMIT) {
    result.singleTransactionLimit = MIN_LIMIT_ERROR;
  }
  if (singleTransactionLimit != null && singleTransactionLimit >= MAX_LIMIT) {
    result.singleTransactionLimit = MAX_LIMIT_ERROR;
  }
  if (maxDailyLimit != null && totalCardLimit != null && maxDailyLimit >= totalCardLimit) {
    result.maxDailyLimit = "Must be lower than total card limit";
  }
  if (
    singleTransactionLimit != null &&
    totalCardLimit != null &&
    singleTransactionLimit >= totalCardLimit
  ) {
    result.singleTransactionLimit = "Must be lower than total card limit";
  }
  if (
    singleTransactionLimit != null &&
    maxDailyLimit != null &&
    singleTransactionLimit >= maxDailyLimit
  ) {
    result.singleTransactionLimit = "Must be lower than max daily limit";
  }
};

export const getParentGroupsForMccs = (mccs: ValidMCC[]): MCCGroup[] => {
  const mccDict = getMCCGroups();
  const parentGroups = new Map<string, MCCGroup>();
  mccs.forEach((mcc) => {
    const group = mccDict.find((mccGroup) => mccGroup.mccs[mcc])!;
    parentGroups.set(group.ID, group);
  });
  return [...parentGroups.values()];
};

export const getMccOrGroupTitleByID = (id: string) => {
  if (MCCGroups[id]) {
    return MCCGroups[id].name;
  }
  if (allMCCs[id]) {
    return allMCCs[id].name;
  }
};

export const hasTemplateMerchantRules = (template?: CardTemplate | null) => {
  return template?.rules?.enabled && (template.rules.restrict || template.rules.limit?.length);
};
