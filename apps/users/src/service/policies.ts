import {
  Policies as PolicyHelpers,
  Users,
  type IPolicyRuleRecord,
  type IRule,
  type IRuleUpdateRecord,
} from "@core/center-sdk";
import { RuleType } from "@core/center-sdk/src/policies/RuleType";
import { CIDError, type IContext, type IUserWithData, type User } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";
import { ApiResponse } from "@core/service";

import { UserUtilities } from "./utils";

export type SyncDefaultApproverResponse = {
  fail: string[];
  multipleDefaultApproverRules: string[];
  userApproverDiffersFromRule: string[];
  userHasApprover_RuleDoesntExist: string[];
  userHasApproverWithoutRuleID_RuleExists: string[];
  userMissingApprover_RuleExists: string[];
};

export class Policies {
  // Does not relate to effective default approver feature
  /**
   * Queries roles from DynamoDB.
   * @param ctx - Center ID Context
   * @param params.orgID - Organization's ID.
   * @param params.type - Rule type.
   * @param params.dryRun - Indicates whether to mutate user data.
   * @returns Post sync result.
   */
  static async syncDefaultApprover(
    ctx: IContext,
    params: { dryRun: boolean; orgID: string; type: string },
  ): Promise<ApiResponse> {
    const { orgID, dryRun, type } = params;

    const isEffectiveDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      { organization: { key: orgID } },
      "release-effective-approver",
    );
    if (isEffectiveDefaultApproverEnabled) {
      throw ApiResponse.forbidden(
        "Feature Flag 'release-effective-approver' is enabled. Cannot sync default approvers",
      );
    }

    const data: SyncDefaultApproverResponse = {
      userHasApprover_RuleDoesntExist: [],
      fail: [],
      multipleDefaultApproverRules: [],
      userMissingApprover_RuleExists: [],
      userHasApproverWithoutRuleID_RuleExists: [],
      userApproverDiffersFromRule: [],
    };
    const updatedRules: IRuleUpdateRecord[] = [];

    const {
      usersWithNoDefaultApprover,
      usersWithDefaultApproverNoRuleID,
      usersWithDefaultApproverRuleID,
      allUsers,
    } = await this.getUsers(ctx, orgID);

    const rulesMapByUserID = await this.getRulesByTypeMap({ ctx, type, orgID, data });

    // user doesn't have default approver, but rule exists
    for (const user of usersWithNoDefaultApprover ?? []) {
      const { ID: userID } = user;
      const userRule: IPolicyRuleRecord = rulesMapByUserID[userID];

      if (userRule) {
        const approverID = PolicyHelpers.getApproverUserIDFromApprovalRule(userRule);
        const approverUsers: IUserWithData[] = allUsers.filter((u) => u.ID === approverID) ?? [];
        if (!approverUsers || approverUsers.length > 1) {
          throw ApiResponse.notFound("no approver found");
        }

        const [approver] = approverUsers;
        const value: User.IDefaultApprover = {
          name: `${approver?.firstName} ${approver?.lastName}`,
          ruleID: userRule.ID,
          ID: approverID,
        };

        try {
          await this.updateUser({
            ctx,
            userID,
            value,
            dryRun,
            hasApprover: false,
          });
          data.userMissingApprover_RuleExists.push(userID);
        } catch (err) {
          data.fail.push(userID);
          ctx.logger.error("Failed to update user with existing default approver rule", {
            userID,
            err,
          });
        }
      }
    }

    // user has default approver, but rule is not attached or existing rule has different approver
    for (const user of usersWithDefaultApproverNoRuleID ?? []) {
      const { ID: userID, defaultApprover, defaultApproverID, defaultApproverName } = user;
      const userRule = rulesMapByUserID[userID];
      if (userRule) {
        // ensures that the user has a default approver rule without ruleID
        const hasSameApprover = this.hasTheSameApprover(userRule, user);
        const value: User.IDefaultApprover = hasSameApprover
          ? {
              ...defaultApprover,
              ruleID: userRule.ID,
            }
          : {
              // respects the user's defaultApproverID/defaultApproverName values if different
              ID: defaultApproverID,
              name: defaultApproverName,
              ruleID: userRule.ID,
            };
        try {
          await this.updateUser({ ctx, userID, value, dryRun, hasApprover: true });
          if (!hasSameApprover) {
            data.userHasApproverWithoutRuleID_RuleExists.push(userID);
            const newRule = {
              ...userRule,
              evaluation: {
                ...userRule.evaluation,
                actions: [
                  {
                    approver: {
                      ID: defaultApproverID,
                    },
                    operator: "setApproverToSpecificUser",
                  },
                ],
              },
            };
            updatedRules.push({ ID: newRule.ID, rule: newRule });
          }
        } catch (err) {
          data.fail.push(userID);
          ctx.logger.error("Failed to update user with existing default approver rule", {
            userID,
            err,
          });
        }
      } else {
        ctx.logger.verbose("No default approver rule found for user", { user });
        const ruleObject = this.getRuleObject({
          userID,
          defaultApproverID,
        });
        try {
          if (dryRun) {
            data.userHasApprover_RuleDoesntExist.push(userID);
          } else {
            const rule = await PolicyHelpers.createRule(ctx, ruleObject, orgID);
            const value: User.IDefaultApprover = {
              ...defaultApprover,
              ruleID: rule.ID,
            };
            await this.updateUser({ ctx, userID, value, dryRun, hasApprover: true });
            data.userHasApprover_RuleDoesntExist.push(userID);
          }
        } catch (err) {
          data.fail.push(userID);
          ctx.logger.error("Failed update user with created default approver rule", {
            userID,
            err,
          });
        }
      }
    }

    // users might have default approver ruleID, but the approver was changed
    for (const user of usersWithDefaultApproverRuleID) {
      const { ID: userID, defaultApproverID } = user;

      const userRule = rulesMapByUserID[userID];
      if (userRule) {
        const hasSameApprover = this.hasTheSameApprover(userRule, user);
        if (!hasSameApprover) {
          ctx.logger.info(
            `User ${userID} has approver ${defaultApproverID} but rule was created for another one ${JSON.stringify(
              userRule,
            )}`,
          );
          data.userApproverDiffersFromRule.push(userID);
          const newRule = {
            ...userRule,
            evaluation: {
              ...userRule.evaluation,
              actions: [
                {
                  approver: {
                    ID: defaultApproverID,
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          };
          updatedRules.push({ ID: newRule.ID, rule: newRule });
        }
      }
    }

    try {
      updatedRules.length && (await this.updateDefaultApproverRules(ctx, updatedRules, dryRun));
    } catch (err) {
      ctx.logger.error("Failed to update default approval rules", { err });
      return ApiResponse.serverError(err);
    }
    return ApiResponse.ok(data);
  }

  static async updateUser({
    ctx,
    userID,
    value,
    dryRun,
    hasApprover,
  }: {
    ctx: IContext;
    dryRun: boolean;
    hasApprover: boolean;
    userID: string;
    value: User.IDefaultApprover;
  }) {
    if (!dryRun) {
      hasApprover
        ? await Users.patchUser(userID, ctx, [
            {
              op: "replace",
              path: "/defaultApprover",
              value,
            },
          ])
        : await Users.patchUser(userID, ctx, [
            {
              op: "add",
              path: "/defaultApprover",
              value,
            },
          ]);

      ctx.logger.info("Updating user with default approver rule", { userID, value, dryRun });
    }
  }

  static async updateDefaultApproverRules(
    ctx: IContext,
    rules: IRuleUpdateRecord[],
    dryRun: boolean,
  ) {
    if (!dryRun) {
      await PolicyHelpers.updateRules(ctx, rules);

      ctx.logger.info("Updating approval rules", {
        rules: rules.map((e) => e.ID),
        dryRun,
      });
    }
  }

  static async getUsers(
    ctx: IContext,
    orgID: string,
  ): Promise<{
    allUsers: IUserWithData[];
    usersWithDefaultApproverNoRuleID: IUserWithData[];
    usersWithDefaultApproverRuleID: IUserWithData[];
    usersWithNoDefaultApprover: IUserWithData[];
  }> {
    let usersWithDefaultApproverNoRuleID: IUserWithData[] = [];
    let usersWithNoDefaultApprover: IUserWithData[] = [];
    let usersWithDefaultApproverRuleID: IUserWithData[] = [];
    let allUsers: IUserWithData[] = [];
    try {
      const users = await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: false,
      });
      if (Array.isArray(users) && users.length) {
        const usersWithNoDefaultApproverRuleID = users.filter(
          (user) => !user.defaultApprover?.ruleID,
        );
        usersWithDefaultApproverNoRuleID = usersWithNoDefaultApproverRuleID.filter(
          (user) => user.defaultApprover?.ID,
        );
        usersWithNoDefaultApprover = usersWithNoDefaultApproverRuleID.filter(
          (user) => !user.defaultApprover?.ID,
        );
        usersWithDefaultApproverRuleID = users.filter(
          (user) => user.defaultApprover?.ID && user.defaultApprover.ruleID,
        );
        allUsers = users;
      } else {
        ctx.logger.error("No users", { orgID });
      }
    } catch (err) {
      ctx.logger.error("Failed to get users", { orgID, err: CIDError.exposeErrorProperties(err) });
      throw ApiResponse.serverError(err);
    }
    return {
      usersWithNoDefaultApprover,
      usersWithDefaultApproverNoRuleID,
      usersWithDefaultApproverRuleID,
      allUsers,
    };
  }

  static hasTheSameApprover(rule: IPolicyRuleRecord, user: IUserWithData): boolean {
    const approverFromRule = PolicyHelpers.getApproverUserIDFromApprovalRule(rule);
    const approverFromUser = user.defaultApprover?.ID;
    return approverFromRule === approverFromUser;
  }

  static async getRulesByTypeMap({
    ctx,
    type,
    orgID,
    data,
  }: {
    ctx: IContext;
    data: SyncDefaultApproverResponse;
    orgID: string;
    type: string;
  }): Promise<Record<string, IPolicyRuleRecord> | ApiResponse> {
    try {
      ctx.user.orgID = orgID;
      const rules = await UserUtilities.getRulesByType(type, ctx);
      if (Array.isArray(rules) && rules.length) {
        const rulesMap = rules.reduce((acc, rule) => {
          const approvee = PolicyHelpers.getTargetUserIDFromApprovalRule(rule);
          if (acc[approvee]) {
            data.multipleDefaultApproverRules.push(approvee);
          } else {
            acc[approvee] = rule;
          }
          return acc;
        }, {});
        return rulesMap;
      } else {
        ctx.logger.error("No rules found", { orgID });
        return ApiResponse.notFound();
      }
    } catch (err) {
      ctx.logger.error("Failed to get default approver policies", {
        orgID,
        err: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static getRuleObject({
    userID,
    defaultApproverID,
  }: {
    userID: string;
    defaultApproverID?: string;
  }): IRule {
    return {
      description: `Set default approver for user ${userID}`,
      evaluation: {
        conditions: [
          {
            property: "userID",
            value: userID,
            operator: ConditionOperator.EQ,
          },
        ],
        if: LogicalOperator.All,
        actions: [
          {
            approver: {
              ID: defaultApproverID,
            },
            operator: "setApproverToSpecificUser",
          },
        ],
      },

      type: RuleType.defaultApprovalRouting,
    };
  }
}
