import _ from "lodash";
import moment from "moment";

import { CanBeUsedOnType, Forms, Users, type IField } from "@core/center-sdk";
import { Utils, type IContext, type IUser } from "@core/common";
import { ConditionOperator, type IAction } from "@core/rule-builder";
import { ApiResponse } from "@core/service";

import { API } from "../api";
import {
  RuleType,
  type CreateOptions,
  type IApprovalRuleService,
  type IMappingConfigurationRuleService,
  type IPolicyRule,
  type IPolicyRuleRecord,
  type IRuleRepositoryProvider,
  type IRuleService,
  type RuleValidator,
} from "./Types";

export class Rules implements IRuleService, IApprovalRuleService, IMappingConfigurationRuleService {
  private ruleValidators: { [key in RuleType]?: RuleValidator[] } = {};
  private readonly repositoryProvider: IRuleRepositoryProvider;
  private targetUsers: IUser[] | null = null;
  private approverUsers: IUser[] | null = null;
  private existingDefaultApprovalRules: IPolicyRuleRecord[] | null = null;
  private skipDupeCheck: boolean | undefined = false;

  constructor(provider: IRuleRepositoryProvider) {
    this.repositoryProvider = provider;

    // register validators for different rule types
    [
      RuleType.autoApproval,
      RuleType.defaultApprovalRouting,
      RuleType.customApprovalRouting,
    ].forEach((ruleType) => {
      this.registerValidator(ruleType, this.validateApprovalRule.bind(this));
    });
    this.registerValidator(
      RuleType.mappingConfiguration,
      this.validateMappingConfigurationRule.bind(this),
    );
  }

  registerValidator(ruleType: RuleType, validator: RuleValidator): void {
    if (!_.isArray(this.ruleValidators[ruleType])) {
      this.ruleValidators[ruleType] = [];
    }
    if (!_.isFunction(validator)) {
      throw new Error("Rule validator should be a function.");
    }
    // @ts-expect-error TS2532
    this.ruleValidators[ruleType].push(validator);
  }

  async validateRule(
    rule: IPolicyRuleRecord,
    onCreate: boolean,
    ctx: IContext,
    bulkOptions?: {
      skipGuestTravelerCheck?: boolean;
    },
  ): Promise<IPolicyRuleRecord> {
    try {
      if (_.isNil(rule) || _.isEmpty(rule)) {
        throw new Error("Rule is empty.");
      }

      if (_.isNil(rule.type)) {
        ctx.logger.warn("Updates for rule don't contain rule type. Validation is skipped.");
        return rule;
      }

      const validators = this.ruleValidators[rule.type];
      if (_.isEmpty(validators)) {
        ctx.logger.warn(`Not found validators for ${rule.type} rule type.`);
        return rule;
      }

      if (!bulkOptions?.skipGuestTravelerCheck) {
        const guestTravelersIDs = await API.getGuestTravelersIDs([rule], ctx);
        if (guestTravelersIDs.length) throw new Error("GT in approvers list");
      }

      let validationResult = _.cloneDeep(rule);
      // @ts-expect-error TS18048
      for (const validator of validators) {
        validationResult = await validator(validationResult, onCreate, ctx);
      }
      return validationResult;
    } catch (error) {
      // @ts-expect-error TS2339
      const errorMessage = `Invalid rule: ${error?.message ?? error}`;
      throw new Error(errorMessage);
    }
  }

  /** Validators section */

  private async validateApprovalRule(
    rule: IPolicyRuleRecord,
    onCreate: boolean,
    ctx: IContext,
  ): Promise<IPolicyRuleRecord> {
    // Prevent mapping fields from being used as condition criteria
    if (onCreate) {
      ctx.logger.verbose("Start validating new approval rule");
    } else {
      ctx.logger.verbose(`Start validating approval rule: ${rule.ID}`);
    }
    ctx.logger.verbose("Start validating approval rule:", { rule });

    const fieldPropertiesFromConditions: string[] = rule.evaluation.conditions?.map(
      (condition) => condition.property,
    );

    let allowedFieldProperties: string[] = [];
    try {
      ctx.logger.verbose("Getting all existing fields not allowed for usage in conditions...");
      const existingFields: IField[] = await Forms.getExpenseFields(ctx, {
        insertListItems: false,
        showDeleted: !onCreate,
        orgID: ctx.user.orgID,
      });
      allowedFieldProperties = existingFields
        .filter(({ canBeUsedOn }) => canBeUsedOn?.includes(CanBeUsedOnType.ApprovalRule))
        .map(({ property }) => property);
      allowedFieldProperties = [
        ...allowedFieldProperties,
        "hasReceipts",
        "receiptAffidavit.receiptAffidavitAvailable",
        "currentApprover.user.ID",
      ];
      ctx.logger.verbose(
        `Received all existing fields allowed for usage in conditions: ${allowedFieldProperties.toString()}`,
      );
    } catch (error) {
      const errorMessage = `Error during approval rule validation: ${error as string}`;
      ctx.logger.error("Error during approval rule validation");
      throw new Error(errorMessage);
    }

    const notAllowedFieldProperties: string[] = fieldPropertiesFromConditions.filter(
      (property) => !allowedFieldProperties.includes(property),
    );
    if (!_.isEmpty(notAllowedFieldProperties)) {
      const errorMessage = `Approval rule contains not allowed fields in conditions: ${notAllowedFieldProperties.toString()}`;
      ctx.logger.error(errorMessage);
      throw new Error(errorMessage);
    }

    if (rule.type === RuleType.defaultApprovalRouting) {
      // Checking users
      const approverID = this.getApproverUserIDFromApprovalRule(rule);
      if (approverID) {
        const approverUser = await this.getUserFromApprovalRule(rule, "approver", ctx);
        if (!approverUser) {
          // It should be possible to create a rule without approver, but not possible when wrong userID is provided
          throw new Error("Approver user from Default approval rule actions not found!");
        }
      }

      const targetUser = await this.getUserFromApprovalRule(rule, "target", ctx);
      if (targetUser) {
        ctx.logger.verbose("User exists, checking for duplicated default approval rules");

        if (
          onCreate &&
          !this.skipDupeCheck &&
          (await this.checkForDuplicatedDefaultApprovalsFor(targetUser, ctx))
        ) {
          throw new Error(`Default approval rule for user ${targetUser.ID} already exists!`);
        }
      } else {
        throw new Error("Target user from Default approval rule conditions not found!");
      }

      if (
        onCreate && // Checking conditions
        rule.evaluation.conditions.length > 2
      ) {
        throw new Error("Default approval rule can have only two conditions!");
      }
    }

    if (rule.type === RuleType.autoApproval && onCreate) {
      // auto approval rule should have an action with "autoApprove" operator and shouldn't have an approver
      // @ts-expect-error TS18048
      const foundAutoApproveAction = rule.evaluation.actions.some(
        (action) => action.operator === "autoApprove",
      );
      if (!foundAutoApproveAction) {
        throw new Error('Rule doesn\'t contain required action with "autoApprove" operator!');
      }

      const restrictedActionOperators = new Set([
        "setApprover",
        "setApproverToSpecificUser",
        "setApproverToUserInCostCenter",
      ]);
      // @ts-expect-error TS18048
      const foundSetApproverAction = rule.evaluation.actions.some((action) =>
        restrictedActionOperators.has(action.operator),
      );
      if (foundSetApproverAction) {
        throw new Error("Auto approval rule can not have action that sets an approver");
      }
    }

    return rule;
  }

  private async validateMappingConfigurationRule(
    rule: IPolicyRuleRecord,
    onCreate: boolean,
    ctx: IContext,
  ): Promise<IPolicyRuleRecord> {
    // @ts-expect-error TS2322
    const ruleMappingAction: IAction = rule.evaluation?.actions?.find(
      (item) => item.andSetValuesFrom,
    );
    if (!_.isNil(ruleMappingAction?.defaultValue?.ID)) {
      // check if list item with this ID exists
      try {
        const defaultListItem = await Forms.getListItemByItemID(
          ctx,
          ruleMappingAction?.defaultValue?.ID,
        );
        ruleMappingAction.defaultValue = defaultListItem.ID;
        ctx.logger.verbose("Transformed mapping rule: ", { rule });
      } catch (error) {
        throw new Error(
          `andSetValuesFrom.defaultValue ${ruleMappingAction?.defaultValue} is invalid for mapping rule: ${
            // @ts-expect-error TS18046
            error.message || error
          }`,
        );
      }
    }
    return rule;
  }

  /** Helpers */

  getApproverUserIDFromApprovalRule(rule: IPolicyRuleRecord | IPolicyRule): string {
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

  getTargetUserIDFromApprovalRule(rule: IPolicyRuleRecord | IPolicyRule): string {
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

  async checkForDuplicatedDefaultApprovalsFor(user: IUser, ctx: IContext): Promise<boolean> {
    const defaultApprovals = this.existingDefaultApprovalRules?.length
      ? this.existingDefaultApprovalRules
      : await this.getByType({
          orgID: ctx.user.orgID,
          type: RuleType.defaultApprovalRouting,
          ctx,
        });

    // Find duplicated default approval rule
    for (const rule of defaultApprovals) {
      const targetUserID = this.getTargetUserIDFromApprovalRule(rule);
      if (user.ID === targetUserID) {
        return true;
      }
    }
    return false;
  }

  async getUserFromApprovalRule(
    rule: IPolicyRule | IPolicyRuleRecord,
    userType: "approver" | "target",
    ctx: IContext,
  ): Promise<IUser | void> {
    try {
      let userID: string;
      let user: IUser | null = null;

      switch (userType) {
        case "approver":
          {
            userID = this.getApproverUserIDFromApprovalRule(rule);
            if (this.approverUsers?.length) {
              user = this.approverUsers.find((usr) => usr.ID === userID) ?? null;
            }
          }
          break;
        case "target":
          {
            userID = this.getTargetUserIDFromApprovalRule(rule);
            if (this.targetUsers?.length) {
              user = this.targetUsers.find((usr) => usr.ID === userID) ?? null;
            }
          }
          break;
        default:
      }

      if (user) return user;

      // @ts-expect-error TS2454
      if (!_.isEmpty(userID)) {
        // @ts-expect-error TS2454
        ctx.logger.verbose(`Checking if ${userType} user exists in the org. UserID: `, { userID });

        const user = await Utils.retry(
          async () => await Users.getByID_private(userID, ctx),
          () => true,
          3,
        );
        return user;
      }
    } catch (error) {
      ctx.logger.error("Error on getting user from rule.", { error });
      // @ts-expect-error TS2322
      return null;
    }
  }

  async updateValuesInCustomApprovalRules(rule: IPolicyRuleRecord, data: any, ctx: IContext) {
    const clonedRule = structuredClone(rule);
    const matchCondition = clonedRule?.evaluation?.conditions?.find(
      (cond) =>
        data.prevName &&
        cond.property === data.fieldProperty &&
        (cond.value === data.prevName ||
          (Array.isArray(cond.value) && cond.value.includes(data.prevName))),
    );

    if (matchCondition) {
      if (typeof matchCondition.value === "string") {
        ctx.logger.verbose(`Update string value in rule ${rule.ID}`);
        matchCondition.value = data.name;
      } else if (Array.isArray(matchCondition.value)) {
        ctx.logger.verbose(`Update array value in rule ${rule.ID}`);
        matchCondition.value = matchCondition.value.map((element) =>
          element === data.prevName ? data.name : element,
        );
      }
    }

    const updates = this.getUpdates(rule, clonedRule);

    if (updates) {
      ctx.logger.verbose(`Updating rule ${rule.ID}...`);
      await this.update({
        ctx,
        orgID: ctx.user.orgID,
        rule,
        updates,
      });
    }
  }

  getUpdates(rule: IPolicyRuleRecord, requestBody: Partial<IPolicyRuleRecord>): any {
    const updates = {};

    const updateableBuiltInProperties: Record<string, boolean> = {
      effectiveDateTime: true,
      endDateTime: true,
      description: true,
      evaluation: true,
    };

    for (const key in requestBody) {
      if (updateableBuiltInProperties[key]) {
        const originalValue = _.get(rule, key);
        const newValue = _.get(requestBody, key);
        if (!_.isEqual(originalValue, newValue)) _.set(updates, key, newValue);
      }
    }

    return _.isEmpty(updates) ? null : updates;
  }

  /** IRuleService implementation section */

  async getByID(orgID: string, ruleID: string, ctx: IContext): Promise<IPolicyRuleRecord> {
    const dynamoRepository = this.repositoryProvider.getDynamoDBRepository();

    let rule = await dynamoRepository.getByID(orgID, ruleID, ctx);

    if (rule) {
      // If CR wants to change a rule and gives an mismatching orgID, we need to detect that
      // when we are getting the rule and send back a 404.
      // @ts-expect-error TS2322
      if (_.get(rule, "orgID") && _.get(rule, "orgID") !== orgID) return null;
    } else {
      ctx.logger.warn(`Rule ${ruleID} not found!`);
      // @ts-expect-error TS2322
      return null;
    }

    if (rule.type === RuleType.mappingConfiguration) {
      rule = await this.evaluateRuleDefaultValue(rule, ctx);
    }

    return rule;
  }

  async getByType({
    orgID,
    type,
    ctx,
    showDeleted,
  }: {
    ctx: IContext;
    orgID: string;
    type: RuleType;
    showDeleted?: boolean;
  }): Promise<IPolicyRuleRecord[]> {
    if (type) {
      const repository = this.repositoryProvider.getDynamoDBRepository();
      const rules = await repository.getByType({
        orgID,
        type,
        ctx,
        showDeleted,
      });
      return rules;
    } else {
      // in case when RuleType isn't provided then loading all rules for specified organization
      return await this.getByOrgID(orgID, ctx, showDeleted);
    }
  }

  async getByOrgID(
    orgID: string,
    ctx: IContext,
    showDeleted?: boolean,
  ): Promise<IPolicyRuleRecord[]> {
    // load all rules from DynamoDB anyway
    const dynamoDBRepository = this.repositoryProvider.getDynamoDBRepository();
    const rulesFromDynamoDB = await dynamoDBRepository.getByOrgID(orgID, ctx, showDeleted);

    return rulesFromDynamoDB;
  }

  /**
   * Sort rules of specified type
   * @param ruleType - type of rules to be sorted
   * @param orgID - ID of organization
   * @param ctx - context
   * @returns - IDs of sorted rules
   */
  async getRulesOrderWithinType(
    ruleType: RuleType,
    orgID: string,
    ctx: IContext,
  ): Promise<string[]> {
    ctx.logger.verbose("Getting rules order of type: ", { ruleType });
    const repository = this.repositoryProvider.getDynamoDBRepository();
    return await repository.getRulesOrderWithinType(ruleType, orgID, ctx);
  }

  /**
   * Updates order of rules for execution
   * @param orgID - ID of organization
   * @param ruleType - type of types to be re-ordered
   * @param ruleIDs - ordered IDs of rules
   * @param ctx - context
   */
  async setRulesOrder({
    orgID,
    ruleIDs,
    ctx,
  }: {
    ctx: IContext;
    orgID: string;
    ruleIDs: string[];
  }): Promise<void> {
    const repository = this.repositoryProvider.getDynamoDBRepository();
    await repository.setRulesOrder(orgID, ruleIDs, ctx);
  }

  async create({
    ctx,
    body,
    policyID,
    orgID,
    skipEvent,
    opts,
    bulkOptions,
  }: {
    body: IPolicyRuleRecord;
    ctx: IContext;
    orgID: string;
    bulkOptions?: {
      approverUsers?: IUser[];
      existingDefaultApprovalRules?: IPolicyRuleRecord[];
      ruleIDs?: string[];
      skipDupeCheck?: boolean;
      skipGuestTravelerCheck?: boolean;
      skipPolicyWrite?: boolean;
      targetUsers?: IUser[];
    };
    opts?: CreateOptions;
    policyID?: string | null;
    skipEvent?: boolean;
  }): Promise<IPolicyRuleRecord> {
    this.skipDupeCheck = bulkOptions?.skipDupeCheck;
    try {
      if (bulkOptions?.targetUsers?.length) this.targetUsers = bulkOptions?.targetUsers;
      if (bulkOptions?.approverUsers?.length) this.approverUsers = bulkOptions?.approverUsers;
      if (bulkOptions?.existingDefaultApprovalRules?.length)
        this.existingDefaultApprovalRules = bulkOptions?.existingDefaultApprovalRules;
      await this.validateRule(body, true, ctx, {
        skipGuestTravelerCheck: bulkOptions?.skipGuestTravelerCheck,
      });
    } catch (error) {
      // @ts-expect-error TS2339
      throw ApiResponse.invalidRequest(error?.message ?? error);
    }

    const rule: IPolicyRuleRecord = {
      creator: ctx.user.ID,
      description: body.description,
      createdDateTime: new Date().toISOString(),
      effectiveDateTime:
        moment.utc(body.effectiveDateTime).toISOString() || new Date().toISOString(),
      // @ts-expect-error TS2322
      endDateTime: null,
      evaluation: body.evaluation,
      isDeleted: false,
      status: "active",
      type: body.type,
      ID: Utils.newID(),
      events: [],
      orgID,
    };

    // on last rule creation, add rule ID at this point since the calling code push will be too late
    // need this so that ruleIDs are added to expense policy in POLICIES table
    if (!bulkOptions?.skipPolicyWrite) {
      bulkOptions?.ruleIDs?.push(rule.ID);
    }

    const repository = this.repositoryProvider.getDynamoDBRepository();

    return await repository.create({
      rule,
      policyID: policyID!,
      orgID,
      ctx,
      skipEvent,
      opts,
      bulkOptions: {
        ruleIDs: bulkOptions?.ruleIDs,
        skipPolicyWrite: bulkOptions?.skipPolicyWrite,
      },
    });
  }

  async update({
    ctx,
    orgID,
    rule,
    updates,
    skipEvent = false,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    updates;
    skipEvent?: boolean;
  }) {
    let ruleToUpdate: IPolicyRuleRecord = _.cloneDeep(rule);
    this.restoreRuleDefaultValue(ruleToUpdate);

    if (_.get(updates, ["evaluation", "conditions"])) {
      _.unset(ruleToUpdate, ["evaluation", "conditions"]);
    }

    if (_.get(updates, ["evaluation", "actions"])) {
      _.unset(ruleToUpdate, ["evaluation", "actions"]);
    }

    ruleToUpdate = _.merge(ruleToUpdate, updates);

    switch (ruleToUpdate.type) {
      case RuleType.customApprovalRouting:
      case RuleType.defaultApprovalRouting:
      case RuleType.autoApproval: {
        try {
          ruleToUpdate = await this.validateRule(ruleToUpdate, false, ctx);
        } catch (error) {
          // @ts-expect-error TS2339
          throw ApiResponse.invalidRequest(error?.message ?? error);
        }
        break;
      }
    }

    updates.ID = rule.ID;
    updates.type = rule.type;

    const repository = this.repositoryProvider.getDynamoDBRepository();
    await repository.update({
      orgID,
      rule: ruleToUpdate,
      updates,
      ctx,
      skipEvent,
    });
  }

  async delete({
    rule,
    ctx,
    hardDelete,
  }: {
    ctx: IContext;
    rule: IPolicyRuleRecord;
    hardDelete?: boolean;
  }): Promise<boolean> {
    let ruleToDelete: IPolicyRuleRecord = _.cloneDeep(rule);

    const updates: Partial<IPolicyRuleRecord> = {
      ID: rule.ID,
      type: rule.type,
      isDeleted: true,
    };

    ruleToDelete = _.merge(ruleToDelete, updates);
    ruleToDelete = await this.validateRule(ruleToDelete, false, ctx);

    const repository = this.repositoryProvider.getDynamoDBRepository();
    return await repository.delete({
      rule: ruleToDelete,
      updates,
      ctx,
      hardDelete,
    });
  }

  async restore(rule: IPolicyRuleRecord, ctx: IContext): Promise<boolean> {
    let ruleToRestore: IPolicyRuleRecord = _.cloneDeep(rule);

    const updates: Partial<IPolicyRuleRecord> = {
      ID: rule.ID,
      type: rule.type,
      isDeleted: false,
    };

    ruleToRestore = _.merge(ruleToRestore, updates);
    ruleToRestore = await this.validateRule(ruleToRestore, false, ctx);

    const repository = this.repositoryProvider.getDynamoDBRepository();
    return await repository.restore(ruleToRestore, updates, ctx);
  }

  restoreRuleDefaultValue(rule: IPolicyRuleRecord): IPolicyRuleRecord {
    // prepare mapping configuration rule for update
    const ruleMappingAction = rule.evaluation.actions?.find((item) => item.andSetValuesFrom);
    if (ruleMappingAction && !_.isNil(ruleMappingAction?.defaultValue?.ID)) {
      // defaultValue property should store ID of list item which is used as default value
      ruleMappingAction.defaultValue = ruleMappingAction.defaultValue.ID;
    }
    return rule;
  }

  async evaluateRuleDefaultValue(
    rule: IPolicyRuleRecord,
    ctx: IContext,
  ): Promise<IPolicyRuleRecord> {
    // prepare mapping configuration rule
    // @ts-expect-error TS18048
    let ruleMappingAction = rule.evaluation.actions.find((item) => item.andSetValuesFrom);
    if (!_.isNil(ruleMappingAction?.defaultValue)) {
      // defaultValue property stores ID of list item which is used as default value
      try {
        // try to replace the ID with list item
        const defaultValueListItem = await Forms.getListItemByItemID(
          ctx,
          ruleMappingAction?.defaultValue,
        );
        ctx.logger.verbose(
          "Received list item for andSetValuesFrom.defaultValue: ",
          defaultValueListItem,
        );
        if (ruleMappingAction) {
          // replace with received list item
          ruleMappingAction.defaultValue = defaultValueListItem;
        } else {
          ruleMappingAction = { defaultValue: defaultValueListItem } as unknown as IAction;
        }
      } catch (error) {
        ctx.logger.warn("Error during getting list item for rule.defaultValue: ", { error });
        // remove defaultValue from rule for response
        ctx.logger.warn(
          `Exclude invalid defaultValue ${ruleMappingAction?.defaultValue} from rule ${rule.ID}.`,
        );
        delete ruleMappingAction?.defaultValue;
      }
    }
    return rule;
  }
  /** IApprovalRuleService implementation section */

  async removeUserID(data: any, ctx: IContext): Promise<void> {
    const removeID = data?.ID;
    if (removeID) {
      let defaultRules = await this.getByType({
        orgID: ctx.user.orgID,
        type: RuleType.defaultApprovalRouting,
        ctx,
      });
      if (!defaultRules) defaultRules = [];

      for (const rule of defaultRules) {
        const spenderID = this.getTargetUserIDFromApprovalRule(rule);
        const approverID = this.getApproverUserIDFromApprovalRule(rule);

        if (rule.orgID !== ctx.user.orgID) continue;
        if (spenderID === removeID) {
          ctx.logger.verbose("User just got deleted, disabling rule:", { ruleID: rule.ID });
          await this.delete({ rule, ctx });
        } else if (approverID === removeID) {
          ctx.logger.verbose(`Approver ${approverID} just got deleted, updating rule: ${rule.ID}`);
          const changes = {
            evaluation: {
              actions: [
                {
                  approver: {
                    ID: null,
                  },
                },
              ],
              conditions: [
                {
                  operator: "eq",
                  property: "userID",
                  value: spenderID,
                },
              ],
            },
          };

          await this.update({
            ctx,
            orgID: ctx.user.orgID,
            rule,
            updates: changes,
          });
        }
      }
    }
  }

  async restoreUserID(data: any, ctx: IContext): Promise<void> {
    const restoreID = data.ID;
    if (data?.changes?.includes("archived")) {
      ctx.logger.verbose("Restore rules data: ", { data });
      let defaultRules = await this.getByType({
        orgID: ctx.user.orgID,
        type: RuleType.defaultApprovalRouting,
        ctx,
        showDeleted: true,
      });
      if (!defaultRules) defaultRules = [];

      for (const rule of defaultRules) {
        const spenderID = this.getTargetUserIDFromApprovalRule(rule);

        if (rule.orgID !== ctx.user.orgID) continue;
        if (spenderID === restoreID) {
          ctx.logger.verbose("User just got restored, enabling rule: ", { ruleID: rule.ID });
          await this.restore(rule, ctx);
        }
      }
    }
  }

  getUserIDsFromRules(rules: IPolicyRuleRecord[]) {
    return rules.reduce((acc, rule) => {
      rule?.evaluation?.conditions?.forEach((cond) => {
        if (cond?.property === "userID") {
          if (_.isArray(cond?.value) && cond?.value?.length) {
            cond?.value?.forEach((value) => {
              acc.add(value);
            });
          } else {
            acc.add(cond?.value as string);
          }
        }
      });
      rule?.evaluation?.actions?.forEach((action) => {
        action?.approvers?.forEach((approver) => {
          acc.add(approver.ID);
        });
      });
      return acc;
    }, new Set<string>());
  }

  updateRulesWithUsersData(rules: IPolicyRuleRecord[], usersMap): IPolicyRuleRecord[] {
    return rules.reduce((acc, rule) => {
      const conditions = [];
      const actions = [];
      rule?.evaluation?.conditions?.forEach((cond) => {
        if (cond.property === "userID") {
          cond.value =
            _.isArray(cond?.value) && cond?.value?.length
              ? cond?.value?.map((item) => usersMap[item])
              : usersMap[cond.value as string];
        }
        // @ts-expect-error TS2345
        conditions.push(cond);
      });
      rule?.evaluation?.actions?.forEach((action) => {
        // @ts-expect-error TS2345
        actions.push({
          ...action,
          approvers: action?.approvers?.map((approver) => ({
            ID: approver?.ID,
            fullName:
              approver?.ID === "DEFAULT_APPROVER"
                ? "Default Approver"
                : usersMap[approver.ID]?.name,
          })),
        });
      });
      // @ts-expect-error TS2345
      acc.push({ ...rule, evaluation: { ...rule.evaluation, conditions, actions } });
      return acc;
    }, []);
  }

  async injectUsersForRules(
    ctx: IContext,
    rules: IPolicyRuleRecord[],
    orgID: string,
  ): Promise<IPolicyRuleRecord[]> {
    const usersIDs = this.getUserIDsFromRules(rules);
    const users: Partial<IUser>[] = await Users.getBatchUsers_private(ctx, {
      userIDs: [...usersIDs],
      orgID,
      properties: ["ID", "firstName", "lastName"],
      includeArchived: true,
    });
    const usersMap = users.reduce((acc, item) => {
      // @ts-expect-error TS2538
      acc[item.ID] = { ID: item.ID, name: `${item.firstName} ${item.lastName}` };
      return acc;
    }, {});
    return this.updateRulesWithUsersData(rules, usersMap);
  }
}
