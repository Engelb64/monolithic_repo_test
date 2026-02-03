import _ from "lodash";

import { Time, type IContext } from "@core/common";
import { getDBClient, type IWriteItem } from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import { ExpensePolicies, POLICIES_TABLE } from "../../engine/ExpensePolicies";
import { PolicyItemName, Snapshots } from "../../Snapshots";
import type { IPolicy } from "../../Types";
import type {
  CreateOptions,
  IPolicyRuleRecord,
  IRuleRepository,
  RuleType,
  WriteEventToEventStoreOptions,
} from "../Types";

export class DynamoDBRuleRepository implements IRuleRepository {
  async getByID(orgID: string, ruleID: string, ctx: IContext): Promise<IPolicyRuleRecord> {
    ctx.logger.verbose(
      `Getting current snapshot for ${ruleID} in org ${orgID} from ${PolicyItemName.RULES} DynamoDB table`,
    );
    return (await Snapshots.getItemBy(ruleID, PolicyItemName.RULES, ctx)) as IPolicyRuleRecord;
  }

  async getByType({
    orgID,
    type,
    ctx,
    showDeleted = false,
  }: {
    ctx: IContext;
    orgID: string;
    type: RuleType | null;
    showDeleted?: boolean;
  }): Promise<IPolicyRuleRecord[]> {
    let rules = (await Snapshots.getAllByType({
      orgID,
      type: type!,
      itemName: PolicyItemName.RULES,
      ctx,
      showDeleted,
    })) as IPolicyRuleRecord[];

    if (!rules) rules = [];

    ctx.logger.verbose(
      `Found ${rules.length} rules of type ${type} for orgID ${orgID} in ${PolicyItemName.RULES} DynamoDB table`,
    );
    return rules;
  }

  async getByOrgID(
    orgID: string,
    ctx: IContext,
    showDeleted = false,
  ): Promise<IPolicyRuleRecord[]> {
    return this.getByType({
      orgID,
      type: null,
      ctx,
      showDeleted,
    });
  }

  async getRulesOrderWithinType(
    ruleType: RuleType,
    orgID: string,
    ctx: IContext,
  ): Promise<string[]> {
    const rules = await this.getByType({
      orgID,
      type: ruleType,
      ctx,
    });
    const existingRuleIDs = rules.map(({ ID }) => ID);

    const policies: IPolicy[] = await ExpensePolicies.getAll(orgID, ctx);

    if (_.isEmpty(policies)) {
      throw ApiResponse.notFound("Policies are not available");
    }

    // This should prevent from non-existing ruleIDs to appear in the response
    // @ts-expect-error TS2532
    return _.intersection(policies[0].ruleIDs, existingRuleIDs);
  }

  async setRulesOrder(orgID: string, ruleIDs: string[], ctx: IContext): Promise<void> {
    return await ExpensePolicies.changeRulesOrder(ruleIDs, orgID, ctx);
  }

  async create({
    rule,
    policyID,
    orgID,
    ctx,
    skipEvent = false,
    opts,
    bulkOptions,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    skipEvent: boolean;
    bulkOptions?: {
      ruleIDs?: string[];
      skipPolicyWrite?: boolean;
    };
    opts?: CreateOptions;
    policyID?: string;
  }): Promise<IPolicyRuleRecord> {
    let retry = 0;
    for (; retry < 10; retry++) {
      // Retrying up to 10 times in case of policy conflicts.
      // Reading policies on every retry, to deal with concurrent policy writes.
      // Conflict in rule creating is highly unlikely and not expected by this code.
      let policies: IPolicy[] | null = null;
      if (!bulkOptions?.skipPolicyWrite) {
        policies = await ExpensePolicies.getAll(orgID, ctx);
        if (policyID) {
          // TODO: add to specific policy here
          throw ApiResponse.notImplemented();
        }

        for (const policy of policies) {
          policy.ruleIDs ??= [];

          if (bulkOptions?.ruleIDs?.length) {
            policy.ruleIDs.push(...bulkOptions.ruleIDs);
          } else {
            policy.ruleIDs.push(rule.ID);
          }
        }
      }

      const success = await this.writeEventAndSnapshot({
        orgID,
        eventType: "create",
        eventData: rule,
        addToPolicies: policies,
        ctx,
        skipEvent,
        opts,
        skipPolicyWrite: bulkOptions?.skipPolicyWrite,
      });
      if (success) break;
      ctx.logger.verbose(`Conditional check failed ${retry + 1}/10 times.`);
    }

    // @ts-expect-error TS2322
    return retry === 10 ? null : rule;
  }

  async update({
    orgID,
    rule,
    updates,
    ctx,
    skipEvent,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    updates: Partial<IPolicyRuleRecord>;
    skipEvent?: boolean;
  }) {
    const eventType = "update";
    await this.writeEventAndSnapshot({
      orgID,
      eventType,
      eventData: updates,
      snapshot: rule,
      addToPolicies: null,
      ctx,
      skipEvent,
    });
  }

  async delete({
    rule,
    updates,
    ctx,
    hardDelete,
  }: {
    ctx: IContext;
    rule: IPolicyRuleRecord;
    updates: Partial<IPolicyRuleRecord>;
    hardDelete?: boolean;
  }): Promise<boolean> {
    const policies: IPolicy[] = await ExpensePolicies.getAll(rule.orgID, ctx);

    for (const policy of policies) {
      if (!_.isEmpty(policy.ruleIDs)) {
        policy.ruleIDs = policy.ruleIDs.filter((ruleID) => ruleID !== rule.ID);
      }
    }

    const eventType = hardDelete ? "hardDelete" : "delete";

    return await this.writeEventAndSnapshot({
      orgID: rule.orgID,
      eventType,
      eventData: updates,
      snapshot: rule,
      addToPolicies: policies,
      ctx,
    });
  }

  async restore(
    rule: IPolicyRuleRecord,
    updates: Partial<IPolicyRuleRecord>,
    ctx: IContext,
  ): Promise<boolean> {
    const policies: IPolicy[] = await ExpensePolicies.getAll(rule.orgID, ctx);

    for (const policy of policies) {
      if (_.isEmpty(policy.ruleIDs)) {
        policy.ruleIDs = [rule.ID];
      } else {
        policy.ruleIDs.push(rule.ID);
      }
    }

    return await this.writeEventAndSnapshot({
      orgID: rule.orgID,
      eventType: "update",
      eventData: updates,
      snapshot: rule,
      addToPolicies: policies,
      ctx,
    });
  }

  // On a retriable error, returns false. On success returns true. Non retriable errors throw.
  async writeEventAndSnapshot({
    orgID,
    eventType,
    eventData,
    snapshot,
    addToPolicies,
    ctx,
    skipEvent = false,
    opts,
    skipPolicyWrite,
  }: {
    addToPolicies: IPolicy[] | null;
    ctx: IContext;
    eventData: Partial<IPolicyRuleRecord>;
    eventType: string;
    orgID: string;
    opts?: WriteEventToEventStoreOptions;
    skipEvent?: boolean;
    skipPolicyWrite?: boolean;
    snapshot?: IPolicyRuleRecord;
  }): Promise<boolean> {
    let snapshotCopy: Partial<IPolicyRuleRecord> | undefined = snapshot;
    const eventsRequireSpecifyPolicies = ["create", "delete", "hardDelete"];

    const isCreateOrDeleteEventType = eventsRequireSpecifyPolicies.includes(eventType);
    const addToPoliciesExist = Array.isArray(addToPolicies);

    if (isCreateOrDeleteEventType && !addToPoliciesExist && !skipPolicyWrite) {
      const error = new Error(
        `addToPolicies should be specified for ${eventsRequireSpecifyPolicies.toString()} event types`,
      );
      ctx.logger.error("Error in Rules.writeEventAndSnapshot", { error });
      throw error;
    }

    // @ts-expect-error TS18048
    const event: any = ctx.params.eventStoreClient.createEvent(
      eventType,
      orgID,
      eventData,
      opts?.timeStamp,
    );

    if (event.alias !== ctx.alias) {
      event.alias = ctx.alias;
    }
    if (skipEvent) event.skip = true;
    if (!snapshotCopy) {
      snapshotCopy = eventData;
    }

    const items: IWriteItem[] = [];

    // check if hard delete event
    // then delete rule entirely instead of update it
    if (eventType === "hardDelete") {
      items.push({
        tableName: PolicyItemName.RULES,
        keyToDelete: { ID: eventData.ID },
      });
    } else {
      items.push({
        tableName: PolicyItemName.RULES,
        itemToPut: snapshotCopy,
      });
    }

    // and put event about changes anyway
    items.push({
      tableName: PolicyItemName.EVENT_STORE,
      itemToPut: event,
      conditions: {
        timeStamp: undefined,
      },
    });

    if (addToPolicies) {
      for (const addToPolicy of addToPolicies) {
        if (addToPolicy.ID) {
          const { updatedDateTime } = addToPolicy;
          addToPolicy.updatedDateTime = Time.now();

          items.push(
            updatedDateTime
              ? {
                  tableName: POLICIES_TABLE,
                  itemToPut: addToPolicy,
                  conditions: {
                    updatedDateTime,
                  },
                }
              : {
                  tableName: POLICIES_TABLE,
                  itemToPut: addToPolicy,
                  conditions: {
                    updatedDateTime: undefined, // attribute_not_exists
                  },
                },
          );
        }
      }
    }

    let success = true;
    try {
      await getDBClient(ctx).write(...items);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.code == "ConditionalCheckFailedException") {
        ctx.logger.error("Conditional Check Failed.");
        success = false;
      } else {
        ctx.logger.error("Error in Rules.writeEventAndSnapshot", { error: err });
        throw err;
      }
    }
    return success;
  }
}
