import _ from "lodash";

import { Utils, type IContext } from "@core/common";
import {
  ConditionOperator,
  type IAction,
  type IBaseRule,
  type ICondition,
} from "@core/rule-builder";

import type { IField } from "../forms";
import type { IPolicyRule, IPolicyRuleRecord } from "./IPolicy";
import type { IRuleUpdateRecord } from "./IRuleUpdateRecord";
import { RuleType } from "./RuleType";

export type { IPolicyRuleRecord } from "./IPolicy";
export type { IRuleUpdateRecord } from "./IRuleUpdateRecord";

export type IRule = {
  ID?: string;
  listItems?: string[];
} & IBaseRule<string>;

type UpdateRuleInput = {
  rule: IRule;
  ruleID: string;
  orgID?: string;
};

type DeleteRuleInput = {
  ruleID: string;
  hardDelete?: boolean;
  orgID?: string;
};

type DeleteFieldInRulesByConditionsInput = {
  fieldProperty: string;
  orgID: string;
  rules: IPolicyRuleRecord[];
};

export class Policies {
  static async createRule(ctx: IContext, rule: IRule, orgID?: string): Promise<{ ID: string }> {
    const request = Utils.getLambdaServiceRequest("policies", 3, 0, "POST", "/v3.0/rules", ctx);
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    request.body = rule;
    return request.send();
  }

  static async updateRule(ctx: IContext, { ruleID, rule, orgID }: UpdateRuleInput): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "PUT",
      "/v3.0/rules/{ruleID}",
      ctx,
    );
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    request.pathParams = { ruleID };
    request.body = rule;
    return request.send();
  }

  static async deleteRule(
    ctx: IContext,
    { ruleID, orgID, hardDelete }: DeleteRuleInput,
  ): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "DELETE",
      "/v3.0/rules/{ruleID}",
      ctx,
    );
    request.pathParams = { ruleID };
    if (orgID) _.set(request, "queryParams.orgid", orgID);
    if (hardDelete) _.set(request, "queryParams.hardDelete", hardDelete);
    return request.send();
  }

  static async restoreRule(ctx: IContext, ruleID: string, orgID?: string): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "PUT",
      "/v3.0/rules/{ruleID}/status",
      ctx,
    );
    request.pathParams = { ruleID };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
      _.set(request, "queryParams.dryRun", ctx.dryRun);
    }
    return request.send();
  }

  static async getRulesByOrg(ctx: IContext, orgID?: string): Promise<IPolicyRuleRecord[]> {
    const request = Utils.getLambdaServiceRequest("policies", 3, 0, "GET", "/v3.0/rules", ctx);
    if (orgID) _.set(request, "queryParams.orgid", orgID);
    return request.send();
  }

  static async updateRules(ctx: IContext, rules: IRuleUpdateRecord[], orgID?: string) {
    const request = Utils.getLambdaServiceRequest("policies", 3, 0, "PUT", "/v3.0/rules", ctx);
    if (orgID) _.set(request, "queryParams.orgid", orgID);
    request.body = rules;
    return request.send();
  }

  //Delete custom field in rules conditions
  static async deleteFieldInRulesByConditions(
    ctx: IContext,
    { rules, fieldProperty, orgID }: DeleteFieldInRulesByConditionsInput,
  ) {
    const updateRules: { ID: string; rule: IPolicyRuleRecord }[] = [];
    for (const rule of rules) {
      //Clear conditions
      let conditions = rule?.evaluation?.conditions;
      let actions = rule?.evaluation?.actions;

      if (rule.evaluation.conditions?.length) {
        conditions = rule.evaluation.conditions.filter(
          (condition: ICondition) => condition.property !== fieldProperty,
        );
      }

      if (rule.evaluation.actions?.length) {
        actions = rule.evaluation.actions.filter((action: IAction) => {
          return (
            (!action.setValueToField && !action.andSetValuesFrom) ||
            (action.setValueToField !== fieldProperty &&
              !action.andSetValuesFrom.includes(fieldProperty))
          );
        });
      }

      if (
        (conditions && conditions.length !== rule.evaluation.conditions.length) ||
        (actions && rule.evaluation.actions && actions.length !== rule.evaluation.actions.length)
      ) {
        rule.evaluation.actions = actions;
        rule.evaluation.conditions = conditions;
        updateRules.push({ ID: rule.ID, rule });
      }
    }

    if (updateRules.length) await Policies.updateRules(ctx, updateRules, orgID);
  }

  //Remove rules by field
  static async deleteRuleByField(ctx: IContext, field: IField, orgID: string): Promise<void> {
    ctx.logger.verbose("Remove rules and conditions for field...");
    //Remove mapping rule
    if (field.mappingRuleID) {
      await Policies.deleteRule(ctx, {
        ruleID: field.mappingRuleID,
        orgID,
        hardDelete: true,
      });
    }
    //Clear field from all organization rules
    const rules = await Policies.getRulesByOrg(ctx, orgID);
    if (rules.length) {
      await Policies.deleteFieldInRulesByConditions(ctx, {
        rules,
        fieldProperty: field.property,
        orgID,
      });
    }
  }

  static exportMappingRules(ctx: IContext, ruleID: string): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "GET",
      "/v3.0/rules/{ruleID}/export",
      ctx,
    );
    request.pathParams = { ruleID };
    return request.send();
  }

  static getApproverUserIDFromApprovalRule(rule: IPolicyRuleRecord | IPolicyRule): string {
    if (
      rule.type === RuleType.defaultApprovalRouting ||
      rule.type === RuleType.customApprovalRouting
    ) {
      for (const action of rule.evaluation.actions as any) {
        if (action.operator === "setApproverToSpecificUser" || action.operator === "setApprover") {
          const approver = action.approvers?.[0] || action.approver;
          if (approver) {
            return approver.ID;
          }
        }
      }
    }
    return "";
  }

  static getTargetUserIDFromApprovalRule(rule: IPolicyRuleRecord | IPolicyRule): string {
    if (
      rule.type === RuleType.defaultApprovalRouting ||
      rule.type === RuleType.customApprovalRouting
    ) {
      for (const condition of rule.evaluation.conditions) {
        if (condition.operator === ConditionOperator.EQ && condition.property === "userID") {
          return condition.value as string;
        }
      }
    }
    return "";
  }
}
