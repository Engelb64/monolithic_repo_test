import _ from "lodash";
import moment from "moment";

import {
  Forms,
  Users,
  type IBatchEvent,
  type IBatchEventData,
  type IExpense,
} from "@core/center-sdk";
import { Time, Utils, type IContext, type RoleCode } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { Conditions, PaymentType, type IEvaluation } from "@core/rule-builder";

import { Actions } from "./Actions";
import type { IExpenseForm } from "./ExpenseForm";
import { Expenses } from "./Expenses";
import { Flags } from "./Flags";
import { MongoTravelPolicy, MongoTravelRuleGroups } from "./MongoTravelPolicy";
import { RepositoryProvider } from "./repository/RepositoryProvider";
import { TravelExpensePolicies } from "./TravelExpensePolicies";
import { RuleType } from "./Types";

const POLICIES_TABLE = "ExpensePolicies";
const POLICY_MAPS_TABLE = "ExpensePolicyMaps";

const fieldUITypeToTypeMap = {
  "input-dropdown-list": "dropdown-list",
  "input-dropdown-list-search": "dropdown-list-search",
  "input-toggle": "toggle",
  "input-text-field": "string",
  "input-numeric-field": "numeric-field",
  "input-currency-field": "currency-field",
  "input-date-field": "date-field",
  "input-object": "object",
};

export type IPolicyCache = Record<string, Record<string, any>>;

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

  static async createPolicy(orgID: string, policy: IExpensePolicy, ctx: IContext): Promise<string> {
    const record: any = _.cloneDeep(policy);
    record.ID = Utils.newID();
    record.orgID = orgID;
    record.status = "draft";

    await getDBClient(ctx).write({
      tableName: POLICIES_TABLE,
      itemToPut: record,
    });

    return record.ID;
  }

  static async deletePolicy(policyID: string, ctx: IContext) {
    await getDBClient(ctx).write({
      tableName: POLICIES_TABLE,
      keyToDelete: { ID: policyID },
    });
  }

  static async deletePolicyMap(mappingID: string, ctx: IContext) {
    await getDBClient(ctx).write({
      tableName: POLICY_MAPS_TABLE,
      keyToDelete: { ID: mappingID },
    });
  }

  static async executePolicyRules(
    ctx: IContext,
    {
      orgID,
      expense,
      ruleTypesToExecute,
      skipRetry,
      needToClearCache,
    }: {
      expense: IExpense;
      orgID: string;
      needToClearCache?: boolean;
      ruleTypesToExecute?: RuleType[] | null;
      skipRetry?: boolean;
    },
  ): Promise<void> {
    const oldExpense = _.cloneDeep(expense);
    if (this.isInLoop(expense, ctx) === false) {
      const changes: IBatchEvent = {};

      if (ruleTypesToExecute) {
        ctx.logger.verbose("Execute only the following rule types", { ruleTypesToExecute });
      } else {
        ctx.logger.verbose("Execute rules of all existing types.");
      }

      await this.executePolicyRulesInternal(ctx, {
        orgID,
        expense: structuredClone(expense),
        cache: {},
        changes,
        ruleTypesToExecute: ruleTypesToExecute!,
        needToClearCache,
      });

      // If it is only update, check if it would modify expense
      ctx.logger.verbose("Changes after execute policy rules", { changes });
      if (changes?.update && _.keys(changes).length === 1) {
        const updatedExpense = Object.assign(_.cloneDeep(expense), changes.update);
        if (_.isEqual(expense, updatedExpense)) {
          delete changes.update;
        }
      }
      if (!_.isEmpty(changes)) {
        // @ts-expect-error TS18048
        if (ctx.params.IsPolicyRun) {
          expense.policyRanDateTime = Time.now();
        }
        await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
          orgID,
          eventType: "batch",
          data: {
            ID: expense.ID,
            batch: changes,
          } as IBatchEventData,
          snapshot: expense,
          oldExpense,
          skipRetry,
        });
      }
    } else {
      ctx.logger.warn(
        "Found possible infinite event update loop. Not executing policies for this expense ID: ",
        { expenseID: expense.ID },
      );
    }
  }

  private static async executePolicyRulesInternal(
    ctx: IContext,
    {
      orgID,
      expense,
      cache,
      changes,
      ruleTypesToExecute,
      needToClearCache,
    }: {
      cache: IPolicyCache;
      changes: IBatchEvent;
      expense: any;
      orgID: string;
      needToClearCache?: boolean;
      ruleTypesToExecute?: RuleType[];
    },
  ) {
    ctx.logger.verbose("This expense will be evaluated by policy engines:", { expense });

    const policies = await ExpensePolicies.get(ctx, {
      orgID,
      expense,
      cache,
    });

    const policy = policies?.[0] ?? null;

    expense.hasSplits = _.isEmpty(expense.splits) === false;

    if (expense.receiptAffidavit) {
      expense.hasReceiptAffidavit = expense.receiptAffidavit.receiptAffidavitAvailable;
    }

    const shouldSkipFlagRules =
      ruleTypesToExecute && !ruleTypesToExecute.includes(RuleType.FlagRules);

    if (policy) {
      if (policy.rules) {
        for (const rule of policy.rules) {
          if (shouldSkipFlagRules) {
            // skip flag rules
            const isFlagRule = rule.actions?.some((action) => "flag" in action && action.flag?.ID);
            if (isFlagRule) continue;
          }
          ctx.logger.verbose(`Evaluating rule ${rule.description} for ${expense.ID}...`);
          if (Conditions.match(expense, rule)) {
            ctx.logger.verbose(`Conditions match for ${expense.ID}. Executing actions...`, {
              ruleActions: rule.actions,
            });

            await Actions.execute(ctx, { orgID, entity: expense, actions: rule.actions!, changes });
          } else {
            ctx.logger.verbose("Conditions do not match. Actions will not be executed.");
          }
        }
      } else {
        ctx.logger.warn(`No rules found for policy ${policy.ID} in org ${orgID}`);
      }
    }

    if (ctx.user.hasToggle("expense.travelPolicy.flag") && !shouldSkipFlagRules) {
      const travelExpensePolicies = new TravelExpensePolicies(
        new MongoTravelPolicy(ctx),
        new MongoTravelRuleGroups(ctx),
      );
      await travelExpensePolicies.applyTravelPolicy(ctx, {
        orgID,
        expense,
        changes,
      });
    }

    if (expense.hasSplits) {
      const difference = (object: any, base: any): any => {
        const getChanges = (o: any, b: any) => {
          return _.transform(o, function (result: Record<string, unknown>, value, key: string) {
            if (!_.isEqual(value, b[key])) {
              result[key] =
                _.isObject(value) && _.isObject(b[key]) ? getChanges(value, b[key]) : value;
              if (
                (_.isNil(result[key]) && _.isNil(b[key])) ||
                (_.isObject(result[key]) && _.isEmpty(result[key]) && !Array.isArray(result[key]))
              ) {
                delete result[key];
              }
            }
          });
        };
        return getChanges(object, base);
      };

      ctx.logger.verbose("Evaluating rules for splits");

      let isSplitsChanged = false;
      for (const split of expense.splits) {
        // Even though the split should have isASplit property set at this point,
        // we are making sure it's set in case an org's expenses haven't been reprojected yet
        split.hasSplits = false;
        split.isASplit = true;
        split.hasReceipts = expense.hasReceipts;
        split.receiptAffidavit = expense.receiptAffidavit;

        const splitBefore = _.cloneDeep(split);
        await ExpensePolicies.executePolicyRulesInternal(ctx, {
          orgID,
          expense: split,
          cache,
          changes,
          ruleTypesToExecute: ruleTypesToExecute!,
        });
        const splitDiff = _.omit(difference(split, splitBefore), "hasReceiptAffidavit");
        if (!_(splitDiff).isEmpty()) {
          ctx.logger.verbose(`Policy modified split ${split.ID} for Expense ${expense.ID}`, {
            splitDiff,
          });
          isSplitsChanged = true;
        }
      }

      // Do it even if splits not changed, because expense could be just submitted
      // Unsubmitted expenses are always in draft not allowing to copy flags to parent until it is submitted
      if (!expense.areSplitsInDraft) {
        const newFlags = Expenses.getFlagsBySplits(expense);
        ctx.logger.verbose(`Getting flags by splits for Expense ${expense.ID}`, { newFlags });
        const [flagsToAdd, flagsToRemove] = Expenses.getDifferenceFlags(expense.flags, newFlags);
        if (flagsToAdd?.length) {
          if (changes.addFlag) {
            changes.addFlag.flag = [...changes.addFlag.flag, ...flagsToAdd];
          } else {
            changes.addFlag = {
              flag: flagsToAdd,
            };
          }
        }

        if (flagsToRemove?.length) {
          const flagIDsToRemove = flagsToRemove.map((flag: any) => flag.ID);
          if (changes.removeFlag) {
            changes.removeFlag.flagID = [...changes.removeFlag.flagID, ...flagIDsToRemove];
          } else {
            changes.removeFlag = {
              flagID: flagIDsToRemove,
            };
          }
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
            userFirstName: ctx.user.firstName,
            userLastName: ctx.user.lastName,
            splits: expense.splits,
          };
        }
      }
    }

    ctx.logger.verbose("Checking if we need to call policies service...");

    if (!expense.isASplit) {
      const policiesChanges = await Actions.getChangesFromPoliciesService(ctx, {
        entity: expense,
        needToClearCache,
        ruleTypesToExecute,
      });
      _.merge(changes, policiesChanges);
    }
  }

  static async getChangesFromPoliciesService(
    ctx: IContext,
    {
      expense,
      ruleTypesToExecute,
      changes,
    }: {
      changes: unknown;
      expense: IExpense;
      ruleTypesToExecute: RuleType[];
    },
  ) {
    const policiesChanges = await Actions.getChangesFromPoliciesService(ctx, {
      entity: expense,
      needToClearCache: false,
      ruleTypesToExecute,
    });
    return _.merge(changes, policiesChanges);
  }

  static findDefaultPolicy(
    ctx: IContext,
    {
      userGroups,
      costCenterID,
      policyMap,
    }: {
      costCenterID: string | null;
      policyMap: IExpensePolicyMap[];
      userGroups: string;
    },
  ) {
    let map: IExpensePolicyMap | undefined;

    if (userGroups && userGroups.length !== 0) {
      ctx.logger.verbose("Looking for a default policy that maps to one of the user's groups...");
      map = _.find(policyMap, (m) => {
        return (
          _.isNil(m.expenseTypeID) &&
          !m.isPersonal &&
          _.includes(userGroups, m.groupID) &&
          _.isNil(m.costCenterID)
        );
      })!;
    }

    if (costCenterID && !map) {
      ctx.logger.verbose("Looking for a default policy that maps to the cost center...");
      map = _.find(policyMap, (m) => {
        return (
          _.isNil(m.expenseTypeID) &&
          !m.isPersonal &&
          m.costCenterID === costCenterID &&
          _.isNil(m.groupID)
        );
      })!;
    }

    //If we still haven't found a policy, then look for a company default policy.
    if (!map) {
      ctx.logger.verbose("Looking for a default policy that maps to the organization...");
      map = _.find(policyMap, (m) => {
        return (
          _.isNil(m.expenseTypeID) && !m.isPersonal && _.isNil(m.costCenterID) && _.isNil(m.groupID)
        );
      })!;
    }

    return map;
  }

  static findPolicyForExpenseType(
    ctx: IContext,
    {
      userGroups,
      costCenterID,
      expenseTypeID,
      policyMap,
    }: {
      costCenterID: string;
      expenseTypeID: string;
      policyMap: IExpensePolicyMap[];
      userGroups: string[];
    },
  ) {
    let map: IExpensePolicyMap | undefined;

    if (userGroups && userGroups.length !== 0) {
      ctx.logger.verbose(
        "Looking for a policy that maps to the expense type in one of the user's groups...",
      );
      map = _.find(policyMap, (m) => {
        return _.includes(userGroups, m.groupID) && m.expenseTypeID === expenseTypeID;
      })!;
    }

    if (costCenterID && !map) {
      ctx.logger.verbose(
        "Looking for a policy that maps to the expense type for the cost center...",
      );
      map = _.find(policyMap, (m) => {
        return m.costCenterID === costCenterID && m.expenseTypeID === expenseTypeID;
      })!;
    }

    if (!map) {
      ctx.logger.verbose(
        "Looking for a policy that maps to the expense type for the organization ...",
      );
      map = _.find(policyMap, (m) => {
        return m.expenseTypeID === expenseTypeID && _.isNil(m.groupID) && _.isNil(m.costCenterID);
      })!;
    }

    return map;
  }

  static findPolicyForPersonalExpenses(
    ctx: IContext,
    {
      userGroups,
      costCenterID,
      policyMap,
    }: {
      costCenterID: string;
      policyMap: IExpensePolicyMap[];
      userGroups: string[];
    },
  ) {
    let map: IExpensePolicyMap | undefined;

    if (userGroups && userGroups.length !== 0) {
      ctx.logger.verbose(
        "Looking for personal expense policy mapped to any groups the user is a member of...",
      );
      map = _.find(policyMap, (m) => {
        return m.isPersonal && _.includes(userGroups, m.groupID);
      }) as IExpensePolicyMap;
    }

    if (!costCenterID && !map) {
      ctx.logger.verbose("Looking for personal expense policy mapped to the cost center...");
      map = _.find(policyMap, (m) => {
        return m.isPersonal && m.costCenterID === costCenterID;
      }) as IExpensePolicyMap;
    }

    if (!map) {
      ctx.logger.verbose("Looking for personal expense policy mapped to the organization...");
      map = _.find(policyMap, (m) => {
        return m.isPersonal && _.isNil(m.groupID) && _.isNil(m.costCenterID);
      }) as IExpensePolicyMap;
    }

    return map;
  }

  static async getPoliciesMapsAndUserGroups(
    ctx: IContext,
    {
      orgID,
      userID,
      cache,
    }: {
      cache: IPolicyCache;
      orgID: string;
      userID: string;
    },
  ) {
    return {
      allPolicies: await ExpensePolicies.getCachedPolicy({
        name: "org",
        id: orgID,
        cache,
        fnGet: (id) => ExpensePolicies.getAll(id, ctx),
      }),
      policyMap: await ExpensePolicies.getCachedPolicy({
        name: "maps",
        id: orgID,
        cache,
        fnGet: (id) => ExpensePolicies.getPolicyMappings(id, ctx),
      }),
      userGroups: await ExpensePolicies.getCachedPolicy({
        name: "groups",
        id: userID,
        cache,
        fnGet: () => ExpensePolicies.getUserGroups(),
      }),
    };
  }

  static async getForForm(
    ctx: IContext,
    {
      orgID,
      expense,
      prioritizeRole,
      skipValues = true,
    }: {
      expense: IExpense;
      orgID: string;
      prioritizeRole?: RoleCode;
      skipValues?: boolean;
    },
  ): Promise<IExpensePolicy[]> {
    const expenseToSend = _.cloneDeep(expense);
    delete expenseToSend.events;

    const form = await Forms.evaluateForm(ctx, {
      expenseBody: expenseToSend,
      prioritizeRole,
      skipValues,
    });

    ctx.logger.verbose("The next form was returned from Forms service", { form });

    const splitsReady = _.get(form, "areSplitsReadyToSubmit", []);
    const areSplitsReadyToSubmit = splitsReady.every((reason) =>
      _.isEmpty(reason.notReadyToSubmitReasons),
    );

    let notReadyToSubmitReasons: string[] = _.get(form, "notReadyToSubmitReasons", []);
    const splitsReasonMessage = "Splits are not ready to submit";

    if (!areSplitsReadyToSubmit && !notReadyToSubmitReasons.includes(splitsReasonMessage)) {
      // if any split is not ready to submit and parent still has no error about this fact
      // then add this error to into parent expense
      notReadyToSubmitReasons.unshift(splitsReasonMessage);
    }
    if (areSplitsReadyToSubmit) {
      // if splits are ready then we need to remove the error from the parent if it is still there
      notReadyToSubmitReasons = notReadyToSubmitReasons.filter(
        (error) => error !== splitsReasonMessage,
      );
    }

    const expenseForm: IExpenseForm = {
      ID: form.ID,
      name: form.name,
      // @ts-expect-error TS2322
      notReadyToSubmitReason: notReadyToSubmitReasons.filter(Boolean).join(", ") || null,
      fields: [],
      createdDateTime: form.createdDateTime,
      areSplitsReadyToSubmit: form.areSplitsReadyToSubmit,
    };

    if (!form.fields.some((field) => field.property === "receipt")) {
      const formField = {
        property: "receipt",
        description: "Receipt",
        custom: false,
        defaultValue: null,
        hidden: false,
        required: false,
        type: "object",
      };

      // @ts-expect-error TS2345
      expenseForm.fields.push(formField);
    }

    form.fields.forEach((field) => {
      if (
        !field.property?.includes("reimbursementRate") &&
        field.property !== "amount" &&
        field.property !== "merchant.name" &&
        field.property !== "dateTime" &&
        field.property !== "isPersonal"
      ) {
        // transform form to IExpenseForm
        const formField = {
          hidden: !field.isVisible,
          defaultValue: field.defaultValue,
          calculatedProperties: field.calculatedProperties,
          values: field.values,
          custom:
            field.isUserDefined ||
            field.property === "customFields.distance" ||
            field.property === "customFields.distanceUnits",
          valueType: field.valueType,
          property: field.property,
          description: field.name,
          required: field.isRequired,
          visibilityRuleIDs: field.visibilityRuleIDs,
          type:
            field.property === "receipt" || field.property === "hasReceiptAffidavit"
              ? "object"
              : ExpensePolicies.mapUiTypeToType(field.uiType),
          readOnly: !field.isEnabled,
          ID: field.ID,
          referenceID: field.referenceID,
        };

        if (!_.isEmpty(field.offset)) _.set(formField, "offset", field.offset);
        if (_.isNumber(field.totalValuesSize))
          _.set(formField, "totalValuesSize", field.totalValuesSize);
        if (_.isBoolean(field.isFieldValueValid))
          _.set(formField, "isFieldValueValid", field.isFieldValueValid);

        expenseForm.fields.push(formField);
      }
    });

    return [
      {
        ID: form.ID,
        name: form.name,
        form: expenseForm,
        orgID,
        rules: [],
        effectiveDateTime: Time.now(),
        isActive: true,
      },
    ];
  }

  private static mapUiTypeToType(uiType: string): string {
    return fieldUITypeToTypeMap[uiType] || uiType;
  }

  static async get(
    ctx: IContext,
    {
      orgID,
      expense,
      cache,
    }: {
      cache: IPolicyCache;
      expense: IExpense;
      orgID: string;
    },
  ): Promise<IExpensePolicy[]> {
    let map: IExpensePolicyMap | undefined;
    const matchingPolicies: IExpensePolicy[] = [];
    const results: IExpensePolicy[] = [];

    //Get additional data we need to find policies...

    const data: any = await this.getCachedPolicy({
      name: "user",
      id: expense.userID,
      cache,
      fnGet: async (id) =>
        ExpensePolicies.getPoliciesMapsAndUserGroups(ctx, {
          orgID,
          userID: id,
          cache,
        }),
    });

    //
    //*** Lookup is from most specific to least specific match! ***
    //
    if (expense.isPersonal) {
      map = ExpensePolicies.findPolicyForPersonalExpenses(ctx, {
        userGroups: data.userGroups,
        costCenterID: expense.costCenterID,
        policyMap: data.policyMap,
      });
    } else if (expense.expenseTypeID) {
      map = ExpensePolicies.findPolicyForExpenseType(ctx, {
        userGroups: data.userGroups,
        costCenterID: expense.costCenterID,
        expenseTypeID: expense.expenseTypeID,
        policyMap: data.policyMap,
      });
    }

    //If we found a map, then get the policy template. If not, then return the system default policy.
    let policyTemplate = null;
    if (map) {
      policyTemplate = _.find(data.allPolicies, (policy) => {
        // @ts-expect-error TS18047
        return policy.ID === map.policyID;
      });
    }

    if (!policyTemplate) {
      map = ExpensePolicies.findDefaultPolicy(ctx, {
        userGroups: data.userGroups,
        costCenterID: null,
        policyMap: data.policyMap,
      });

      if (map) {
        policyTemplate = _.find(data.allPolicies, (policy) => {
          // @ts-expect-error TS18047
          return policy.ID === map.policyID;
        });
      }
    }

    if (policyTemplate) {
      // @ts-expect-error TS2339
      ctx.logger.verbose(`Found. Policy is ${policyTemplate.name}.`);
    } else {
      ctx.logger.verbose("The policy was not found.");
      return [];
    }

    matchingPolicies.push(policyTemplate);

    const entity: any = ExpensePolicies.prepareExpense(expense);

    matchingPolicies.forEach((policy) => {
      //Make a copy so we don't clobber the policies in memory while running unit tests.
      const policyInstance = _.cloneDeep(policy);

      //Evaluate conditions for boolean properties.
      if (policyInstance.form && !_.isEmpty(_.get(policyInstance.form, "fields", []))) {
        policyInstance.form.fields.forEach((field) => {
          let rule: any;
          rule = _.get(field, "required");
          if (rule?.conditions) {
            field.required = Conditions.match(entity, rule);
          }

          rule = _.get(field, "hidden");
          if (rule?.conditions) {
            field.hidden = Conditions.match(entity, rule);
          }

          // TODO: Make this fully controllable by policies
          // Field "fields.mileage.distance" will not be hidden on isMileage expenses
          if (field.property === "fields.mileage.distance" && field.hidden === false) {
            let fieldValue = _.get(entity, field.property);
            fieldValue = fieldValue ? fieldValue / 100 : 0;

            // @ts-expect-error TS18048
            field.calculatedProperties.forEach((calculatedProperty) => {
              if (calculatedProperty.property === "amount") {
                // We are avoiding dealing with floating point calculations, assuming that clients will multiply
                // by 100 on their side
                // @ts-expect-error TS18048
                calculatedProperty.value = Math.round(calculatedProperty.rate * fieldValue);
              }
            });
          }
        });
      }

      results.push(policyInstance);
    });

    return results;
  }

  static async getAll(orgID: string, ctx: IContext): Promise<IExpensePolicy[]> {
    const policies = await getDBClient(ctx).read<IExpensePolicy>(POLICIES_TABLE, {
      indexName: "orgID-index",
      key: { orgID },
    });
    policies.forEach(({ ID, form }) => {
      if (ID && form) form.ID = ID;
    });
    return policies;
  }

  static getByID(policyID: string, ctx: IContext): Promise<IExpensePolicy> {
    return getDBClient(ctx).get(POLICIES_TABLE, { ID: policyID });
  }

  static async getForms(
    ctx: IContext,
    expense: IExpense,
    prioritizeRole?: RoleCode,
  ): Promise<IExpenseForm[]> {
    const policies = await ExpensePolicies.getForForm(ctx, {
      orgID: ctx.user.orgID,
      expense,
      prioritizeRole,
      skipValues: false,
    });
    return policies.map((policy) => policy.form);
  }

  static getPolicyMapping(mappingID: string, ctx: IContext): Promise<IExpensePolicyMap> {
    return getDBClient(ctx).get(POLICY_MAPS_TABLE, { ID: mappingID });
  }

  static getPolicyMappings(orgID: string, ctx: IContext): Promise<IExpensePolicyMap[]> {
    return getDBClient(ctx).read(POLICY_MAPS_TABLE, {
      indexName: "orgID-index",
      key: { orgID },
    });
  }

  static async mapPolicy(mapping, ctx: IContext) {
    await getDBClient(ctx).write({
      tableName: POLICY_MAPS_TABLE,
      itemToPut: mapping,
    });
  }

  static getUserGroups() {
    //TODO: Implement once we have user groups.
    return [];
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

  static isValueFilled(fieldName, value): boolean {
    return ["receipt", "hasReceipts", "hasReceiptAffidavit"].includes(fieldName)
      ? value
      : !_.isNil(value) && value !== "";
  }

  static async isReadyToSubmit(
    ctx: IContext,
    {
      expense,
      form,
      orgID,
    }: {
      expense: IExpense;
      form: IExpenseForm;
      orgID: string;
    },
  ): Promise<boolean | string> {
    //Expenses are ready to submit when all their required fields are filled in.
    //Required fields include the base fields we need to determine the expense policy,
    //and the required fields defined on the policy's form.
    ctx.logger.verbose(`Checking if ${expense.ID} expense is ready to be submitted...`);
    let isReady = true;
    let reason = null;
    const skipFieldsIfParent = new Set(["costCenterID", "expenseTypeID", "purpose"]);
    const isParent = !_.isEmpty(expense.splits);

    //Only check the status if it's a parent expense.
    //Splits won't have a status yet since they haven't been born again. :-)
    //An expense can only be ready to submit if it isn't already submitted.
    if (isParent && expense.status !== "unsubmitted" && expense.status !== "readyToSubmit") {
      isReady = false;
      // @ts-expect-error TS2322
      reason = "Expense has already been submitted.";
      // @ts-expect-error TS2345
      ctx.logger.verbose(reason);
    }

    // @ts-expect-error TS18048
    if (ctx.params.IsUnitTest) {
      // These fields are required for all expenses, whether business or personal.
      const requiredFields: Record<string, string> = {
        amount: "Expense does not have an amount.",
        dateTime: "Expense does not have a transaction date and time.",
        "merchant.name": "Expense does not have a merchant name.",
      };

      for (const path in requiredFields) {
        const value = _.get(expense, path, null);
        if (_.isNil(value)) {
          isReady = false;
          // @ts-expect-error TS2322
          reason = requiredFields[path];
          // @ts-expect-error TS2345
          ctx.logger.verbose(reason, {
            expenseID: expense.ID,
          });
          break;
        }
      }

      //Now evaluate the required form fields...
      form.fields.forEach((field) => {
        const fieldName = field.property;
        let value: any = _.get(expense, fieldName);

        //Evaluate any special fields...
        if (field.items) {
          //If the form field has an items property, then we know the field is an array.
          //If it is required, it should have a length of at least 1. If it doesn't, we
          //need to set the value to null so it evaluates to false later in this function.
          value = _.get(expense, `${fieldName}.length`);
          if (value === 0) value = null;
        } else if (fieldName === "receipt" || fieldName === "hasReceipts") {
          value = _.get(expense.parent || expense, "hasReceipts", null);
        } else if (fieldName === "hasReceiptAffidavit") {
          value = _.get(
            expense.parent || expense,
            "receiptAffidavit.receiptAffidavitAvailable",
            null,
          );
        } else {
          value = _.get(expense, fieldName, null);
        }

        //Log the status of the field to make debugging easier.
        if (field.required) {
          if (ExpensePolicies.isValueFilled(fieldName, value)) {
            ctx.logger.verbose(`${field.description} is required and has been provided.`);
          } else {
            //Skip Cost Center and Expense Type are required for no business and Parent in splitted expenses.
            if ((isParent || expense.isPersonal) && skipFieldsIfParent.has(fieldName)) {
              const reasons = [];
              // @ts-expect-error TS2345
              if (isParent) reasons.push("'Parent' for splitted expenses");
              // @ts-expect-error TS2345
              if (expense.isPersonal) reasons.push("'Personal'");

              ctx.logger.verbose(
                `${fieldName} is required and has been skipped. (The Expense is ${reasons.join(
                  " and ",
                )} )`,
              );
            } else {
              isReady = false;
              // @ts-expect-error TS2322
              reason = `${field.description} is required but has not been provided.`;
              ctx.logger.verbose(`${field.description} is required but has not been provided.`);
            }
          }
        } else {
          if (ExpensePolicies.isValueFilled(fieldName, value))
            ctx.logger.verbose(`${field.description} is optional but has been provided.`);
          else ctx.logger.verbose(`${field.description} is optional and has not been provided.`);
        }
      });

      // Checking each split if it's ready, and if all are, then the parent expense is ready
      if (isReady && isParent) {
        for (const splitExpense of expense.splits) {
          ctx.logger.verbose("Getting expense policy for split...");
          // Adding a parent substitute to indicate that this expense is a split and removing it after getting policy
          splitExpense.parent = expense;
          const [policy] = await ExpensePolicies.getForForm(ctx, {
            orgID,
            expense: splitExpense,
          });

          if (!policy) {
            throw new Error(`Policy not found for split ${splitExpense.ID}`);
          }

          ctx.logger.verbose(`Checking if split ${splitExpense.ID} is ready to be submitted...`);
          const result = await ExpensePolicies.isReadyToSubmit(ctx, {
            expense: splitExpense,
            form: policy.form,
            orgID,
          });
          if (result === true) {
            ctx.logger.verbose(`Split ${splitExpense.ID} is ready to be submitted`);
            splitExpense.requiresAttention = false;
            splitExpense.status = "readyToSubmit";
          } else {
            ctx.logger.verbose(
              `Split ${splitExpense.ID} is NOT ready to be submitted, reason:`,
              result,
            );
            isReady = false;
            // @ts-expect-error TS2322
            reason = result;
            break;
          }
        }
      }

      // Dedicated loop to remove parent from splits. DO NOT INSERT BREAKS! This loop must go through all the splits
      if (isParent) {
        for (const splitExpense of expense.splits) {
          delete splitExpense.parent;
        }
      }
    } else {
      if (_.isString(form.notReadyToSubmitReason)) {
        isReady = false;
        // @ts-expect-error TS2322
        reason = form.notReadyToSubmitReason;
      } else {
        isReady = true;
      }
    }

    //Log the final outcome.
    if (isReady) {
      ctx.logger.verbose("The expense is ready to be submitted.");
      return true;
    } else {
      ctx.logger.verbose("The expense is not ready to be submitted.");
      // @ts-expect-error TS2322
      return reason;
    }
  }

  static async updatePolicy(
    ctx: IContext,
    {
      orgID,
      policyID,
      policy,
    }: {
      orgID: string;
      policy: IExpensePolicy;
      policyID: string;
    },
  ) {
    const record: any = _.cloneDeep(policy);
    record.ID = policyID;
    record.orgID = orgID;

    await getDBClient(ctx).write({
      tableName: POLICIES_TABLE,
      itemToPut: record,
    });
  }

  static async validatePolicyData(orgID: any, body: any, ctx: IContext) {
    ctx.logger.verbose("Checking if policy update contains flags");
    const { rules } = body;
    let orgFlagIDs = [];
    let orgUserIDs = [];
    let validationResult = "";

    for (const rule of rules) {
      const actions = _.get(rule, "actions");
      const containsFlag =
        actions && _.includes(["flagExpense", "unFlagExpense"], _.get(actions[0], "operator"));
      const userIDs = ExpensePolicies.getUserIDsInRule(rule, ctx);
      try {
        if (containsFlag) {
          if (orgFlagIDs.length === 0) {
            ctx.logger.verbose("Getting flags for the org...");
            const flags = await Flags.getAll(ctx);
            // @ts-expect-error TS2322
            orgFlagIDs = flags.items.map((flag) => flag.ID);
          }

          const flagID = _.get(actions[0], "flag.ID");
          if (!_.includes(orgFlagIDs, flagID)) {
            validationResult = `Flag ID ${flagID} is not present in org's flags array.`;
            ctx.logger.verbose(validationResult, { orgFlagIDs });
          }
          // @ts-expect-error TS18048
        } else if (userIDs.length > 0) {
          if (orgUserIDs.length === 0) {
            ctx.logger.verbose("Getting users for the org...");
            // @ts-expect-error TS2322
            orgUserIDs = await Users.getAllUserIDsForOrg(ctx);
          }

          const matchedIDs = _.intersection(orgUserIDs, userIDs);
          const difference = _.difference(userIDs, matchedIDs);
          if (matchedIDs.length != userIDs?.length) {
            validationResult = `User ID(s) ${difference.join(", ")} is/are not present in the org.`;
            // Will log the user ids we did not find in the org
            ctx.logger.verbose(validationResult);
          }
        }
      } catch (e) {
        ctx.logger.error("An error occurred while validating policy data", { error: e });
      }
    }
    return validationResult;
  }

  private static getUserIDsInRule(rule: any, ctx: IContext) {
    const userIDs: string[] = [];
    if (rule) {
      const actions = _.get(rule, "actions");

      if (actions && _.includes(["setApproverToSpecificUser"], _.get(actions[0], "operator"))) {
        const id = _.get(actions[0], "approver.ID");
        if (id && !_.includes(userIDs, id)) {
          ctx.logger.verbose("Found user id in action", { id });
          userIDs.push(id);
        }
      }

      if (rule.conditions) {
        for (const condition of rule.conditions) {
          if (_.includes(["userID", "currentApprover.user.ID"], _.get(condition, "property"))) {
            const id = _.get(condition, "value");
            if (id && !_.includes(userIDs, id)) {
              ctx.logger.verbose("Found user id in condition", { id });
              userIDs.push(id);
            }
          }
        }
      }

      return userIDs;
    }
  }

  private static containsUserID(conditions: any[], ctx: IContext) {
    ctx.logger.verbose("Checking id conditions contain user id...", { conditions });
    if (conditions) {
      for (const condition of conditions) {
        if (_.includes(["userID", "currentApprover.user.ID"], _.get(condition, "property"))) {
          ctx.logger.verbose("Found user id in conditions", { condition });
          return true;
        }
      }
    }
    return false;
  }

  static prepareExpense(expense: IExpense) {
    const entity: any = _.cloneDeep(expense);

    // Additional setup to prepare for policy checks
    entity.hasSplits = !_.isEmpty(expense.splits);

    if (expense.receiptAffidavit) {
      const receiptAffidavitNotes = _.get(expense, "receiptAffidavit.receiptAffidavitNotes", "");
      entity.hasReceiptAffidavitNotes = receiptAffidavitNotes.length !== 0;
      entity.hasReceiptAffidavit = expense.receiptAffidavit.receiptAffidavitAvailable;
    }

    if (_.isNil(entity.hasAutogeneratedReceipt)) {
      entity.hasAutogeneratedReceipt = false;
    }

    if (_.isNil(entity.receipt)) {
      entity.receipt = entity.hasReceipts;
    }

    if (_.isNil(entity.isMileage)) {
      entity.isMileage = false;
    }

    if (_.isNil(entity.isOOP)) {
      entity.isOOP = false;
    }

    if (_.isNil(entity.isASplit)) {
      entity.isASplit = false;
    }

    if (_.isNil(entity.isPersonal)) {
      entity.isPersonal = false;
    }

    if (_.isNil(entity.paymentType)) {
      if (entity.isPersonal) {
        entity.paymentType = PaymentType.Personal;
      } else if (entity.isMileage) {
        entity.paymentType = PaymentType.Mileage;
      } else if (entity.isOOP) {
        entity.paymentType = PaymentType.Reimbursable;
      } else {
        entity.paymentType = PaymentType.Card;
      }
    }

    return entity;
  }
}

export type IExpensePolicy = {
  ID: string;
  effectiveDateTime: string;
  form: IExpenseForm;
  // Do we want this here?
  isActive: boolean;
  name: string;
  orgID: string;
  rules: IRule[];
};

export type IExpensePolicyMap = {
  ID: string;
  effectiveDateTime: string;
  orgID: string;
  policyID: string;
  policyName: string;
  costCenterID?: string;
  expenseTypeID?: string;
  groupID?: string;
  isPersonal?: boolean;
};

export type IRule = {
  description: string;
} & IEvaluation;
