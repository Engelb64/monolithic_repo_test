import _ from "lodash";
import moment from "moment";

import { Forms, type IBatchEvent, type IExpense, type IListItem } from "@core/center-sdk";
import { Time, Utils, type IContext } from "@core/common";
import { EventStoreBase, getDBClient, isRetryableError, type IWriteItem } from "@core/dynamodb";
import { Conditions, LogicalOperator, type IEvaluation } from "@core/rule-builder";

import { defaultOrgRules } from "../assets/defaultOrgRules";
import { Expenses } from "../Expenses";
import { Rules, RuleType, type IPolicyRuleRecord } from "../rules";
import { ExpenseEvaluationRuleType, PolicyType, type IPolicy } from "../Types";
import { Actions, DEFAULT_APPROVER_LOOKUP_KEY } from "./Actions";
import { ActionExecutionStatus } from "./Types";

export const POLICIES_TABLE = "Policies";

export type IPolicyCache = Record<string, Record<string, any>>;

type ActionExecutionLogItem = {
  acted: boolean;
  rule: IPolicyRuleRecord;
};

enum RuleGroups {
  Approval,
  MappingConfiguration,
  Reimbursable,
}

type IRuleGroup = {
  onlyOneRuleExecutable: boolean;
  processingOrder: RuleType[];
  type: RuleGroups;
};

class PolicyExecutionLog {
  private readonly ruleGroups: IRuleGroup[] = [
    {
      type: RuleGroups.MappingConfiguration,
      processingOrder: [RuleType.mappingConfiguration],
      onlyOneRuleExecutable: false,
    },
    {
      type: RuleGroups.Approval,
      processingOrder: [
        RuleType.autoApproval,
        RuleType.customApprovalRouting,
        RuleType.defaultApprovalRouting,
      ],
      onlyOneRuleExecutable: true,
    },
    {
      type: RuleGroups.Reimbursable,
      processingOrder: [RuleType.directReimbursable],
      onlyOneRuleExecutable: true,
    },
  ];

  private currentRuleGroupIndex = 0;
  executionLog: Record<RuleType, ActionExecutionLogItem[]>;
  constructor() {
    this.executionLog = {} as Record<RuleType, ActionExecutionLogItem[]>;
  }

  private getFirstAvailableRule(ctx) {
    for (let i = this.currentRuleGroupIndex; i < this.ruleGroups.length; i++) {
      // @ts-expect-error TS2532
      for (const ruleType of this.ruleGroups[i].processingOrder) {
        if (this.executionLog[ruleType] && this.executionLog[ruleType].length !== 0) {
          ctx.logger.verbose(`Found ${this.executionLog[ruleType].length} ${ruleType} rules.`);
          this.currentRuleGroupIndex = i;
          // @ts-expect-error TS2532
          return this.executionLog[ruleType][0].rule;
        }
      }
    }
    return null;
  }

  getNextRuleToExecuteFrom(previousRule: IPolicyRuleRecord, ctx: IContext): IPolicyRuleRecord {
    // If execution of higher priority rule type (higher priority == lower index number) produced any actions,
    // then rules with lower priority should not be evaluated at all

    if (previousRule) {
      // This would fail if same rule is included twice into execution log.
      const previousRuleIndex = this.executionLog[previousRule.type].findIndex(
        (item: ActionExecutionLogItem) => {
          return item.rule.ID === previousRule.ID;
        },
      );

      if (
        // @ts-expect-error TS2532
        this.executionLog[previousRule.type][previousRuleIndex].acted === true &&
        // @ts-expect-error TS2532
        this.ruleGroups[this.currentRuleGroupIndex].onlyOneRuleExecutable
      ) {
        // If acted we and reach last rule item should stop
        if (this.currentRuleGroupIndex === this.ruleGroups.length - 1) {
          // @ts-expect-error TS2322
          return null;
        } else {
          this.currentRuleGroupIndex += 1;
          // @ts-expect-error TS2322
          return this.getFirstAvailableRule(ctx);
        }
      }

      if (this.executionLog[previousRule.type].length - 1 === previousRuleIndex) {
        // We've reached end of array of rules of one type and maybe all rule types
        // Let's find current rule type index in priority list
        // @ts-expect-error TS2532
        let ruleTypeIndex = this.ruleGroups[this.currentRuleGroupIndex].processingOrder.indexOf(
          previousRule.type,
        );
        let nextExecutionItem = null;
        ruleTypeIndex += 1;
        while (this.currentRuleGroupIndex < this.ruleGroups.length && !nextExecutionItem) {
          while (
            // @ts-expect-error TS2532
            ruleTypeIndex < this.ruleGroups[this.currentRuleGroupIndex].processingOrder.length &&
            !nextExecutionItem
          ) {
            const nextRuleType =
              // @ts-expect-error TS2532
              this.ruleGroups[this.currentRuleGroupIndex].processingOrder[ruleTypeIndex];
            // @ts-expect-error TS2538
            [nextExecutionItem] = this.executionLog[nextRuleType] || [];
            if (nextExecutionItem) {
              ctx.logger.verbose(
                // @ts-expect-error TS2538
                `Found ${this.executionLog[nextRuleType].length} ${nextRuleType} rules.`,
              );
              // @ts-expect-error TS2339
              return nextExecutionItem.rule;
            }
            ruleTypeIndex += 1;
          }
          this.currentRuleGroupIndex += 1;
          ruleTypeIndex = 0;
        }

        // @ts-expect-error TS2322
        return null;
      } else {
        // Try next rule
        // @ts-expect-error TS2532
        return this.executionLog[previousRule.type][previousRuleIndex + 1].rule;
      }
    } else {
      // Let's just get first rule in priority order by group
      // @ts-expect-error TS2322
      return this.getFirstAvailableRule(ctx);
    }
  }

  updateExecutionLog(status: ActionExecutionStatus, rule: IPolicyRuleRecord) {
    let acted = false;
    if (status === ActionExecutionStatus.acted || status === ActionExecutionStatus.alreadySet) {
      acted = true;
    }

    const currentRuleIndex = this.executionLog[rule.type].findIndex(
      (item: ActionExecutionLogItem) => {
        return item.rule.ID === rule.ID;
      },
    );
    // @ts-expect-error TS2532
    this.executionLog[rule.type][currentRuleIndex].acted = acted;
  }

  getActedRulesByType(type: RuleType) {
    return this.executionLog[type]?.filter(({ acted }) => acted) ?? [];
  }
}

// This class use approval rules getting from DynamoDB
class PolicyExecutionLogV1 extends PolicyExecutionLog {
  constructor({
    ctx,
    policy,
    rules,
    ruleTypesToExecute,
  }: {
    ctx: IContext;
    policy: IPolicy;
    rules: IPolicyRuleRecord[];
    ruleTypesToExecute?: ExpenseEvaluationRuleType[];
  }) {
    super();

    const rulesMap = _.keyBy(rules, "ID");

    for (const ruleID of policy.ruleIDs) {
      const rule = rulesMap[ruleID];

      if (rule) {
        if (
          ruleTypesToExecute &&
          !ruleTypesToExecute.some((ruleTypeToExecute) => rule.type.includes(ruleTypeToExecute))
        ) {
          continue;
        }

        const logItem: ActionExecutionLogItem = {
          rule,
          acted: false,
        };
        if (!this.executionLog[rule.type]) this.executionLog[rule.type] = [];
        const existingLog = _.find(this.executionLog[rule.type], function (item) {
          return item.rule.ID === ruleID;
        });
        if (existingLog) {
          ctx.logger.warn(`Same rule ${ruleID} mentioned twice in policy ${policy.ID}`);
        } else {
          this.executionLog[rule.type].push(logItem);
        }
      } else {
        ctx.logger.warn(`Cannot find rule ${ruleID} mentioned in policy ${policy.ID}`);
      }
    }
  }
}

export class ExpensePolicies {
  private static async getCachedPolicy({
    name,
    id,
    cache,
    fnGet,
  }: {
    cache: IPolicyCache;
    fnGet: (id: string) => any;
    id: string;
    name: string;
  }): Promise<any> {
    // @ts-expect-error TS2532
    if (cache?.[name]?.[id]) return cache[name][id];

    const data = await fnGet(id);

    if (cache) {
      if (!cache[name]) cache[name] = {};
      // @ts-expect-error TS2532
      cache[name][id] = data;
    }

    return data;
  }

  static async createOrgPolicy(orgID: string, ctx: IContext): Promise<IPolicy> {
    const rules = await Rules.getByOrgID(orgID, ctx);

    const record: IPolicy = {
      ID: Utils.newID(),
      orgID,
      type: PolicyType.expense,
      name: "Default Expense Policy",
      ruleIDs: (rules || []).map((rule) => rule.ID),
      updatedDateTime: Time.now(),
    };

    await getDBClient(ctx).write({
      tableName: POLICIES_TABLE,
      itemToPut: record,
    });

    const defaultRules: IPolicyRuleRecord[] = defaultOrgRules;
    _.remove(
      defaultRules,
      (d) => !!rules.some((r) => r.type === d.type && r.description === d.description),
    );

    if (defaultRules.length > 0) {
      for (const rule of defaultRules) {
        const newRule = await Rules.create({
          ctx,
          body: rule,
          policyID: null,
          orgID,
        });
        record.ruleIDs.push(newRule.ID);
      }
    }

    return record;
  }

  static async changeRulesOrder(ruleIDs: string[], orgID: string, ctx: IContext) {
    const policies: IPolicy[] = await ExpensePolicies.getAll(orgID, ctx);

    for (const policy of policies) {
      if (!policy.ruleIDs) policy.ruleIDs = [];

      // Filtering out these IDs
      const difference = policy.ruleIDs.filter((ruleID) => !_.includes(ruleIDs, ruleID));
      // Adding them again in new order
      policy.ruleIDs = [...difference, ...ruleIDs];
    }

    await this.writeEventAndSnapshot({
      orgID,
      entityType: "policy",
      eventType: "updateRuleIDsOrder",
      data: ruleIDs,
      policies,
      ctx,
    });
  }

  static async writeEventAndSnapshot({
    orgID,
    entityType,
    eventType,
    data,
    policies,
    ctx,
  }: {
    ctx: IContext;
    data;
    entityType: string;
    eventType: string;
    orgID: string;
    policies: IPolicy[];
  }): Promise<any> {
    const event = EventStoreBase.createEvent(entityType, eventType, orgID, data.ID, data);

    const items: IWriteItem[] = [
      {
        tableName: "EventStore",
        itemToPut: event,
      },
    ];

    for (const policy of policies) {
      if (policy.ID) {
        policy.updatedDateTime = moment.utc(new Date()).toISOString();

        items.push({
          tableName: POLICIES_TABLE,
          itemToPut: policy,
        });
      }
    }

    try {
      await getDBClient(ctx).write(...items);
    } catch (err) {
      ctx.logger.error("Error in Policies.writeEventAndSnapshot", { error: err });
      throw err;
    }
  }

  static async executeAndWriteExpenseEvents(
    orgID: string,
    expense: any,
    ctx: IContext,
  ): Promise<boolean> {
    let result = true;
    if (this.isInLoop(expense, ctx) === false) {
      const changes: IBatchEvent = {};
      await this.executePolicyRulesInternal({
        orgID,
        expense: structuredClone(expense),
        cache: {},
        changes,
        ctx,
      });
      if (!_.isEmpty(changes)) {
        await Expenses.writeEvent({
          orgID,
          eventType: "batch",
          data: { ID: expense.ID, batch: changes },
          ctx,
        }).catch((err) => {
          if (isRetryableError(err)) {
            result = false;
          } else {
            throw err;
          }
        });
      }
    } else {
      ctx.logger.warn(
        `Found possible infinite event update loop. Not executing policies for this expense ID: ${expense.ID}, orgID: ${orgID}`,
      );
    }
    return result;
  }

  static async executePolicyRules({
    orgID,
    expense,
    ctx,
    ruleTypesToExecute,
  }: {
    ctx: IContext;
    expense: IExpense;
    orgID: string;
    ruleTypesToExecute?: ExpenseEvaluationRuleType[];
  }): Promise<IBatchEvent> {
    const changes: IBatchEvent = {};
    if (this.isInLoop(expense, ctx) === false) {
      await this.executePolicyRulesInternal({
        orgID,
        expense: structuredClone(expense),
        cache: {},
        changes,
        ctx,
        ruleTypesToExecute,
      });
    } else {
      ctx.logger.warn(
        `Found possible infinite event update loop. Not executing policies for this expense ID: ${expense.ID}, orgID: ${orgID}`,
      );
    }
    // If it is only update, check if it would modify expense
    if (changes?.update && _.keys(changes).length === 1) {
      const updatedExpense = _.merge({}, expense, changes.update);
      if (_.isEqual(expense, updatedExpense)) {
        delete changes.update;
      }
    }

    if (_.isEmpty(changes)) {
      ctx.logger.verbose(`No changes to return for ${expense.ID}`);
    } else {
      ctx.logger.verbose(`Returning changes for ${expense.ID}`, { changes });
    }

    return changes;
  }

  static async getListItemsForAllRules(expense, rules, ctx) {
    const mapSearchParams = {};
    rules?.forEach((logItem) => {
      const actions = _.get(logItem, "rule.evaluation.actions", []);
      actions.forEach(({ andSetValuesFrom }) => {
        Array.isArray(andSetValuesFrom) &&
          andSetValuesFrom.forEach((property) => {
            const isCustomProperty = property.startsWith("customFields.");
            const expenseField = property === "glCode" ? "expenseTypeID" : property;
            const fieldValue = _.get(expense, expenseField, null);
            if (
              (isCustomProperty || property === "paymentType" || property === "glCode") &&
              (!_.isNil(fieldValue) || !_.isEmpty(fieldValue))
            ) {
              if (mapSearchParams[expenseField]) {
                !mapSearchParams[expenseField].includes(fieldValue) &&
                  mapSearchParams[expenseField].push(fieldValue);
              } else {
                mapSearchParams[expenseField] = [fieldValue];
              }
            }
          });
      });
    });
    ctx.logger.verbose("mapSearchParams", JSON.stringify(mapSearchParams, null, 4));
    const searchParams = Object.keys(mapSearchParams).map((property) => ({
      property,
      listItems: mapSearchParams[property],
    }));
    ctx.logger.verbose("Getting all list items searchParams", { searchParams });
    if (searchParams.length) {
      return Forms.searchListItems(ctx, {
        searchParams,
        showDeleted: true,
      });
    }
    return [];
  }

  static async replaceIDsWithNamesAndCleanChanges({
    expense,
    changes,
    actedRules,
    ctx,
  }: {
    actedRules: ActionExecutionLogItem[];
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
  }): Promise<void> {
    if (
      expense.hasSplits &&
      !expense.areSplitsInDraft &&
      !_.isEmpty(expense.customFields) &&
      changes.update
    ) {
      _.unset(changes.update, "customFields");
      return;
    }
    if ((_.isEmpty(changes.update) && !expense.isASplit) || _.isEmpty(actedRules)) {
      return;
    }
    const targetToChange = expense.isASplit ? expense : changes.update;
    if (!targetToChange) {
      return; // Typescript doesn't detect the check right above this
    }
    ctx.logger.verbose("Replacing list item IDs with list item names of custom fields...");
    ctx.logger.verbose(
      "Replacing list item IDs with list item names of custom fields...",
      JSON.stringify(changes),
    );
    const mapSearchParams = {};
    actedRules.forEach((logItem) => {
      const actions = _.get(logItem, "rule.evaluation.actions", []);
      actions.forEach(({ operator, setValueToField }) => {
        const value = _.get(targetToChange, setValueToField);
        if (operator === "multiSetElastic" && setValueToField && value) {
          mapSearchParams[setValueToField] = value;
        }
      });
    });
    const searchParams = Object.keys(mapSearchParams).map((property) => ({
      property,
      listItems: [mapSearchParams[property]],
    }));

    if (searchParams.length) {
      ctx.logger.verbose("Fetch list items from form service", JSON.stringify(searchParams));
      const listItems = await Forms.searchListItems(ctx, {
        searchParams,
        showDeleted: true,
      });
      const mapListItemByProperty = _.keyBy(listItems, "fieldProperty");
      searchParams.forEach((param) => {
        const setValue = _.defaultTo(_.get(mapListItemByProperty, [param.property, "name"]), null);
        _.set(targetToChange, param.property, setValue);
      });
    }

    if (!expense.isASplit) {
      // need to clean up the changes if nothing has changed
      if (!_.isEmpty(targetToChange.customFields)) {
        for (const property in targetToChange.customFields) {
          const setValue = _.get(targetToChange, ["customFields", property], null);
          const oldFieldValue = _.get(expense, ["customFields", property], null);
          if (_.isEqual(setValue, oldFieldValue)) {
            _.unset(targetToChange.customFields, property);
          }
        }
      }

      // If nothing to update need to remove userID and userFullName
      ctx.logger.verbose("Verifying if custom fields are empty", JSON.stringify(targetToChange));
      if (_.isEmpty(targetToChange.customFields)) {
        ctx.logger.verbose("Deleting empty custom fields object");
        delete targetToChange.customFields;
      }
      if (Object.keys(targetToChange).length === 2) {
        delete changes.update;
        return;
      }
    }
    ctx.logger.verbose("IDs have been replaced with names.");
    ctx.logger.verbose("IDs have been replaced with names.", JSON.stringify(targetToChange));
  }

  static async executeRules({
    orgID,
    policy,
    expense,
    cache,
    changes,
    ctx,
    ruleTypesToExecute,
  }: {
    cache: IPolicyCache;
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
    orgID: string;
    policy: IPolicy | null;
    ruleTypesToExecute?: ExpenseEvaluationRuleType[];
  }) {
    if (!policy?.ruleIDs) {
      ctx.logger.warn(`No rules found for policy ${policy?.ID} in org ${orgID}`);
      return;
    }
    const executionLog = new PolicyExecutionLogV1({
      ctx,
      policy,
      rules: (cache.rules?.[orgID] ?? []) as IPolicyRuleRecord[],
      ruleTypesToExecute,
    });

    ctx.logger.verbose(
      "Execute following rule types:",
      _.isArray(ruleTypesToExecute) && !_.isEmpty(ruleTypesToExecute) ? ruleTypesToExecute : "ALL",
    );

    if (
      !ruleTypesToExecute ||
      ruleTypesToExecute.includes(ExpenseEvaluationRuleType.ApprovalRules)
    ) {
      // setup default approval rules
      this.addDefaultApproverRulesForUsersToContext(
        executionLog.executionLog[RuleType.defaultApprovalRouting] ?? [],
        ctx,
      );

      // This effectively replaces all default approval rules with a single lookup same one as used by custom approval rules
      executionLog.executionLog[RuleType.defaultApprovalRouting] = [
        {
          acted: false,
          rule: {
            evaluation: {
              conditions: [],
              if: LogicalOperator.All,
              actions: [
                {
                  approver: {
                    ID: DEFAULT_APPROVER_LOOKUP_KEY,
                  },
                  operator: "setApprover",
                },
              ],
            } as IEvaluation,
            type: RuleType.defaultApprovalRouting,
          } as IPolicyRuleRecord,
        },
      ];
    }

    let basicListItemsMap: Record<string, IListItem> | undefined;
    if (
      !ruleTypesToExecute ||
      ruleTypesToExecute.includes(ExpenseEvaluationRuleType.MappingRules)
    ) {
      // prepare mapping rules
      const allMultiSetRules = executionLog.executionLog[RuleType.mappingConfiguration] ?? [];
      ctx.logger.verbose("allMultiSetRules", JSON.stringify(allMultiSetRules, null, 4));
      const basicListItems = await this.getListItemsForAllRules(expense, allMultiSetRules, ctx);
      ctx.logger.verbose("basicListItems", JSON.stringify(basicListItems, null, 4));
      basicListItemsMap = _.keyBy(basicListItems, "fieldProperty");
    }

    // start rule execution
    // @ts-expect-error TS2345
    let rule = executionLog.getNextRuleToExecuteFrom(null, ctx);
    while (rule) {
      // Comparing UTC ISO time strings should be safe
      const mappingAlreadyEvaluated =
        rule.type === RuleType.mappingConfiguration &&
        (!rule.validatedDateTime ||
          (expense.policyRanDateTime &&
            // @ts-expect-error TS18048
            expense.lastEventTimeStamp < expense.policyRanDateTime &&
            rule.validatedDateTime < expense.policyRanDateTime));
      const shouldReEvaluateMappingDuringPolicyRun =
        ruleTypesToExecute?.includes(ExpenseEvaluationRuleType.MappingRules) &&
        (ctx.params?.IsPolicyRun || ruleTypesToExecute?.length === 1);
      if (mappingAlreadyEvaluated && !shouldReEvaluateMappingDuringPolicyRun) {
        ctx.logger.verbose(
          `Mapping rule ${rule.ID} was already evaluated during one of previous policy runs and nothing has changed since. Skipping..`,
        );
        rule = executionLog.getNextRuleToExecuteFrom(rule, ctx);
        continue;
      }
      ctx.logger.verbose(`Evaluating rule ${rule.description}...`);
      if (Conditions.match(expense, rule.evaluation)) {
        ctx.logger.verbose(`Conditions match for ${rule.ID}. Executing actions...`);
        let expenseForActionExecute;
        if (
          changes.update?.customFields &&
          [
            RuleType.autoApproval,
            RuleType.defaultApprovalRouting,
            RuleType.customApprovalRouting,
          ].includes(rule.type)
        ) {
          expenseForActionExecute = _.cloneDeep(expense);
          _.merge(expenseForActionExecute.customFields, changes.update.customFields);
        } else {
          expenseForActionExecute = expense;
        }
        const executionStatus = await Actions.execute({
          orgID,
          entity: expenseForActionExecute,
          changes,
          ctx,
          rule,
          basicListItemsMap,
        });
        executionLog.updateExecutionLog(executionStatus, rule);
      } else {
        ctx.logger.verbose("Conditions do not match. Actions will not be executed.");
      }

      rule = executionLog.getNextRuleToExecuteFrom(rule, ctx);
    }

    const actedMultiSetRules = executionLog.getActedRulesByType(RuleType.mappingConfiguration);
    await this.replaceIDsWithNamesAndCleanChanges({
      expense,
      changes,
      actedRules: actedMultiSetRules,
      ctx,
    });
  }

  static async executePolicyRulesInternal({
    orgID,
    expense,
    cache,
    changes,
    ctx,
    ruleTypesToExecute,
  }: {
    cache: IPolicyCache;
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
    orgID: string;
    ruleTypesToExecute?: ExpenseEvaluationRuleType[];
  }) {
    const policy = await ExpensePolicies.get(orgID, cache, ctx);
    await ExpensePolicies.executeRules({
      orgID,
      policy,
      expense,
      cache,
      changes,
      ctx,
      ruleTypesToExecute,
    });

    if (expense.hasSplits) {
      const difference = (object: object, base: object) => {
        const innerChanges = (innerObject: object, innerBase: object) => {
          return _.transform(innerObject, function (result, value, key) {
            if (!_.isEqual(value, innerBase[key])) {
              // @ts-expect-error TS18046
              result[key] =
                _.isObject(value) && _.isObject(innerBase[key])
                  ? innerChanges(value, innerBase[key])
                  : value;
              if (
                // @ts-expect-error TS18046
                (_.isNil(result[key]) && _.isNil(innerBase[key])) ||
                // @ts-expect-error TS18046
                (_.isObject(result[key]) && _.isEmpty(result[key]) && !Array.isArray(result[key]))
              ) {
                // @ts-expect-error TS18046
                delete result[key];
              }
            }
          });
        };
        return innerChanges(object, base);
      };

      ctx.logger.verbose("Evaluating rules for splits");

      let isSplitsChanged = false;
      for (const split of expense.splits) {
        // Even though the split should have isASplit property set at this point,
        // we are making sure it's set in case an org's expenses haven't been reprojected yet
        split.hasSplits = false;
        split.isASplit = true;

        const splitBefore = _.cloneDeep(split);
        await ExpensePolicies.executePolicyRulesInternal({
          orgID,
          expense: split,
          cache,
          changes,
          ctx,
          ruleTypesToExecute,
        });
        const splitDiff = difference(split, splitBefore);
        if (!_(splitDiff).isEmpty()) {
          ctx.logger.verbose(
            `Policy modified split ${split.ID} for Expense ${expense.ID}`,
            splitDiff,
          );
          isSplitsChanged = true;
        }
      }

      if (isSplitsChanged) {
        if (changes.update) {
          changes.update.splits = expense.splits;
        } else {
          changes.update = {
            ID: expense.ID,
            userID: ctx.user.ID,
            userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
            splits: expense.splits,
          };
        }
      }
    }
  }

  static async get(orgID, cache: IPolicyCache, ctx: IContext): Promise<IPolicy> {
    await ExpensePolicies.getCachedPolicy({
      name: "rules",
      id: orgID,
      cache,
      fnGet: (id) => Rules.getByOrgID(id, ctx),
    });

    const policies: IPolicy[] = await ExpensePolicies.getCachedPolicy({
      name: "org",
      id: orgID,
      cache,
      fnGet: (id) => ExpensePolicies.getAll(id, ctx),
    });

    // @ts-expect-error TS2322
    return _.cloneDeep(policies[0]);
  }

  static async getAll(orgID: string, ctx: IContext): Promise<IPolicy[]> {
    const policies = await getDBClient(ctx).read<IPolicy>(POLICIES_TABLE, {
      indexName: "orgID-index",
      key: { orgID },
      filter: { type: PolicyType.expense },
    });

    if (!policies.length) {
      // Orgainzation doesn't have policy. Let's create one
      policies[0] = await ExpensePolicies.createOrgPolicy(orgID, ctx);
    }
    return policies;
  }

  static isInLoop(expense: IExpense, ctx: IContext): boolean {
    // PREVENTING INFINITE POLICY EXECUTION LOOP
    //   Sometimes two or more policies can be configured in such a way that result of first policy execution will cause
    // second policy execution that cancels result of the first policy execution. So, after executing the second policy
    // the first one executes again and then the second policy executes again and so on. Good example of this are
    // flagging/unflagging policies.
    //   We want to prevent this by comparing events on the expense, since result of such a loop are numerous identical events
    // within a small time period.
    //   We shouldn't be running policies on expenses which are in loop to prevent system overload

    const numberOfEventsToCompare = _.get(process, "env.CIRCUIT_BREAKER_NUMBER_OF_EVENTS", 10);
    const timePeriodInMinutes = _.get(process, "env.CIRCUIT_BREAKER_TIME_PERIOD", 1);
    const thresholdPercentage = _.get(
      process,
      "env.CIRCUIT_BREAKER_IDENTICAL_EVENTS_THRESHOLD",
      45,
    );

    let isInLoop = false;
    let tooManyIdenticalEvents = false;

    if (_.isEmpty(expense.events)) {
      return false;
    }

    // @ts-expect-error TS18048
    if (expense.events.length < numberOfEventsToCompare) {
      return false;
    }

    const firstEventTimestamp = moment(
      // @ts-expect-error TS18048
      expense.events[expense.events.length - numberOfEventsToCompare].timeStamp,
    );
    // @ts-expect-error TS18048
    const lastEvent = expense.events.at(-1);
    const nowTimeStamp = moment();

    // @ts-expect-error TS18048
    const lastNEvents = expense.events.slice(expense.events.length - numberOfEventsToCompare);

    const delta = nowTimeStamp.diff(firstEventTimestamp, "minutes");
    let numberOfIdenticalEvents = 0;
    let currentPercentageOfIdenticalEvents = 0;

    // @ts-expect-error TS2365
    const areEventsWithinTheTimePeriod = timePeriodInMinutes > delta;

    if (areEventsWithinTheTimePeriod) {
      lastNEvents.forEach((event) => {
        if (
          // @ts-expect-error TS18048
          event.type === lastEvent.type && // @ts-expect-error TS18048
          _.isEqual(lastEvent.values, event.values)
        ) {
          numberOfIdenticalEvents++;
          currentPercentageOfIdenticalEvents =
            // @ts-expect-error TS2363
            (numberOfIdenticalEvents / numberOfEventsToCompare) * 100;

          // @ts-expect-error TS2365
          if (currentPercentageOfIdenticalEvents >= thresholdPercentage) {
            tooManyIdenticalEvents = true;

            return;
          }
        }
      });

      if (tooManyIdenticalEvents) {
        isInLoop = true;

        ctx.logger.warn(
          `StormBreaker triggered for expense ${expense.ID} with ${numberOfIdenticalEvents} events identical to this one given a percentage of ${currentPercentageOfIdenticalEvents} which exceeds our threshold of ${thresholdPercentage}`,
        );
      }
    }

    return isInLoop;
  }

  private static addDefaultApproverRulesForUsersToContext(
    defaultApproverRules: ActionExecutionLogItem[],
    ctx: IContext,
  ): void {
    const defaultApproverRulesForUsers: Record<string, IPolicyRuleRecord> = {};

    defaultApproverRules.forEach((ruleLog) => {
      const conditionWithUsedID = _.find(ruleLog.rule.evaluation.conditions, [
        "property",
        "userID",
      ]);
      // @ts-expect-error TS18048
      const userID = conditionWithUsedID.value as string;
      // @ts-expect-error TS18048
      const defaultApprover = ruleLog.rule.evaluation.actions[0].approver;
      if (!_.isNil(defaultApprover?.ID)) {
        defaultApproverRulesForUsers[userID] = defaultApprover;
      }
      if (!_.isEmpty(defaultApproverRulesForUsers[userID]) && _.isNil(defaultApprover?.ID)) {
        delete defaultApproverRulesForUsers[userID];
      }
    });

    // @ts-expect-error TS18048
    ctx.params.defaultApproverRulesForUsers = defaultApproverRulesForUsers;
  }
}
