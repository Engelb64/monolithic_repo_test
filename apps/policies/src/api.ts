/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2018 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */

import _ from "lodash";

import { Jobs, NOT_REVIEWED_STATUSES, Users } from "@core/center-sdk";
import {
  FeatureTogglesV2,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IContext,
  type IUser,
} from "@core/common";
import { isRetryableError } from "@core/dynamodb/src/DynamoDBClient";
import { PaymentType } from "@core/rule-builder";
import { ApiResponse, LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { ExpensePolicies } from "./engine/ExpensePolicies";
import { Expenses } from "./Expenses";
import { ImportCSV } from "./ImportCSV";
import { ImportDefaultApprover } from "./ImportDefaultApprover";
import { MappingRuleItems } from "./MappingRuleItems";
import { MongoTravelPolicy } from "./MongoTravelPolicy";
import { MongoTravelPolicyRuleGroup } from "./MongoTravelPolicyRuleGroup";
import { Rules, RuleType, type IPolicyRuleRecord } from "./rules";
import { ExpenseEvaluationRuleType, SourceOfFields } from "./Types";
import { Utils as LocalUtils } from "./utils";

type IRequest = Api.IRequest;
const JOBS_SERVICE_LOGIN_ID = "jobs-service@centerid.com";

type CreateRulesBulkResponse = {
  success: boolean;
  error?: string;
  ruleID?: string;
} & IPolicyRuleRecord;

export const DEFAULT_SIZE_LIMIT = 400;

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", API.getPolicies.bind(this));

    this.on("GET", "/v3.0/rules", API.getRules.bind(this));
    this.on("GET", "/v3.0/rules/{ruleID}", API.getRuleByID.bind(this));
    this.on("POST", "/v3.0/rules", API.createRule.bind(this));
    this.on("POST", "/v3.0/rules/bulk", API.createRulesBulk.bind(this));
    this.on("PUT", "/v3.0/rules/{ruleID}", API.updateRule.bind(this));
    this.on("PUT", "/v3.0/rules", API.updateRules.bind(this));
    this.on("GET", "/v3.0/order/rules/{type}", API.getRulesOrderWithinType.bind(this));
    this.on("PUT", "/v3.0/order/rules/{type}", API.changeRulesOrder.bind(this));
    this.on("DELETE", "/v3.0/rules/{ruleID}", API.deleteRule.bind(this));
    this.on("PUT", "/v3.0/rules/{ruleID}/status", API.restoreRule.bind(this));

    this.on("GET", "/v3.0/rules/{ruleID}/items", API.getRuleItems.bind(this));
    this.on("GET", "/v3.0/rules/{ruleID}/items/{itemID}", API.getRuleItem.bind(this));
    this.on("POST", "/v3.0/rules/{ruleID}/items", API.createRuleItem.bind(this));
    this.on("PUT", "/v3.0/rules/{ruleID}/items/{itemID}", API.updateRuleItem.bind(this));
    this.on(
      "PUT",
      "/v3.0/rules/{ruleID}/items/bulksetvalue",
      API.updateSetMappingRuleItems.bind(this),
    );
    this.on("DELETE", "/v3.0/rules/{ruleID}/items", API.deleteRuleItems.bind(this));
    this.on("POST", "/v3.0/rules/{ruleID}/items/validate", API.validateMappingRuleItems.bind(this));
    this.on("GET", "/v3.0/rules/items/uploaduri", API.getMappingRuleItemsFileURI.bind(this));
    this.on(
      "GET",
      "/v3.0/rules/{ruleID}/items/verifyfile",
      API.verifyMappingRuleItemsFileURI.bind(this),
    );
    this.on("PUT", "/v3.0/rules/{ruleID}/items/import", API.importMappingRuleItems.bind(this));
    this.on("GET", "/v3.0/rules/{ruleID}/export", API.exportMappingRules.bind(this));
    this.on(
      "PUT",
      "/v3.0/import/defaultapprover/{filename}",
      API.importUserDefaultApprover.bind(this),
    );

    this.on(
      "PUT",
      "/v3.0/expense/workflow/execution",
      API.evaluateAndWriteExpenseEvents.bind(this),
    );
    this.on("POST", "/v3.0/expense/workflow/execution", API.evaluateExpense.bind(this));

    this.on("GET", "/v3.0/travelpolicygroups", API.getTravelPolicyGroups.bind(this));
    this.on(
      "GET",
      "/v3.0/travelpolicyrulegroup/{policyID}",
      API.getTravelPolicyRuleGroup.bind(this),
    );
  }

  // Expenses evaluation

  static async evaluateAndWriteExpenseEvents(request: IRequest, ctx: IContext) {
    if (!request.requestBody) throw ApiResponse.requestBodyRequired();

    const expense = request.requestBody;
    let { orgID } = ctx.user;

    if (_.isEmpty(expense.orgID)) throw ApiResponse.parameterRequired("orgID");

    const { orgID: expenseOrgID } = expense;

    orgID = expenseOrgID;

    const { orgID: ctxOrgID } = ctx.user;

    if (orgID !== ctxOrgID) throw ApiResponse.invalidRequest("Request have incorrect orgID");

    await ExpensePolicies.executeAndWriteExpenseEvents(orgID, expense, ctx);

    return ApiResponse.noContent();
  }

  static async evaluateExpense(request: IRequest, ctx: IContext) {
    if (!request.requestBody) throw ApiResponse.requestBodyRequired();

    // @ts-expect-error TS18048
    ctx.params.IsPolicyRun = _.get(request, "queryParams.ispolicyrun", false);

    const expense = request.requestBody;
    // getting list of rule types to execute from query, e.g. "approval,mapping,flags"
    const ruleTypesToExecuteAsString = _.get(request, "queryParams.ruletypes");
    let ruleTypesToExecute: ExpenseEvaluationRuleType[] | undefined;
    try {
      if (_.isString(ruleTypesToExecuteAsString) && !_.isEmpty(ruleTypesToExecuteAsString)) {
        const parsedRuleTypes = ruleTypesToExecuteAsString.split(
          ",",
        ) as ExpenseEvaluationRuleType[];
        const availableTypes = Object.values(ExpenseEvaluationRuleType);
        // if at least one from specified types is invalid
        if (parsedRuleTypes.some((ruleType) => !availableTypes.includes(ruleType))) {
          // break handling the response
          throw ApiResponse.invalidParameter("ruleTypes");
        }
        ruleTypesToExecute = parsedRuleTypes;
      }
    } catch {
      // break handling the response
      throw ApiResponse.invalidParameter("ruleTypes");
    }

    if (_.isNil(expense.paymentType)) {
      if (expense.isPersonal) {
        expense.paymentType = PaymentType.Personal;
      } else if (expense.isMileage) {
        expense.paymentType = PaymentType.Mileage;
      } else if (expense.isOOP) {
        expense.paymentType = PaymentType.Reimbursable;
      } else {
        expense.paymentType = PaymentType.Card;
      }
    }

    let { orgID } = ctx.user;

    if (_.isEmpty(expense.orgID)) throw ApiResponse.parameterRequired("orgID");
    const { orgID: expenseOrgID } = expense;
    orgID = expenseOrgID;

    const { orgID: ctxOrgID } = ctx.user;

    if (orgID !== ctxOrgID) throw ApiResponse.invalidRequest("Request have incorrect orgID");

    const needToClearCache = Utils.asBool(_.get(request, "queryParams.clearcache", "false"));

    if (needToClearCache) {
      LocalUtils.clearUsersCache(orgID);
    }

    const changes = await ExpensePolicies.executePolicyRules({
      orgID,
      expense,
      ctx,
      ruleTypesToExecute,
    });

    return ApiResponse.ok(changes);
  }

  static async getPolicies(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    ctx.logger.verbose("Retrieving all policies from database...");
    const policies = await ExpensePolicies.getAll(orgID, ctx);

    return ApiResponse.ok(policies);
  }

  // Rules section
  static async getRules(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    // @ts-expect-error TS18048
    const type = request.queryParams.type as RuleType;
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");
    const rules = await Rules.getByType({
      orgID,
      type,
      ctx,
    });

    if (injectUsersName && rules?.length) {
      const updatedRules = await Rules.injectUsersForRules(ctx, rules, orgID);
      return ApiResponse.ok(updatedRules);
    }

    return ApiResponse.ok(rules);
  }

  static async getRuleByID(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");
    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    ctx.logger.verbose(`Getting rule ${ruleID}...`);
    const rule = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.verbose("Rule does not exist in the system.");
      throw ApiResponse.notFound();
    }

    if (injectUsersName) {
      const updatedRule = await Rules.injectUsersForRules(ctx, [rule], orgID);
      return ApiResponse.ok(updatedRule[0]);
    }

    return ApiResponse.ok(rule);
  }

  static async createRulesBulk(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("Create Rules Bulk...");
    const { orgID } = ctx.user;

    const body: IPolicyRuleRecord[] = request.requestBody;

    if (!Array.isArray(body)) {
      const error = "Validation error. Rule items was not correct";
      ctx.logger.error(error);
      return ApiResponse.invalidRequest(error);
    }

    /// approver users
    const approversIds = body.flatMap((rule) => API.getRuleApproversIds(rule) || []);
    const validApproversIds = new Set(approversIds);

    let approvers: IUser[] = [];

    if (validApproversIds.size) {
      approvers = await Users.getBatchUsers_private(ctx, {
        userIDs: [...validApproversIds],
        orgID,
        properties: ["roles"],
      });
    } else {
      ctx.logger.info("No approver users found in rules");
    }

    /// Target Users
    const targetIDs = body.flatMap((rule) => Rules.getTargetUserIDFromApprovalRule(rule) || []);
    const validTargetIds = new Set(targetIDs);

    let targets: IUser[] = [];
    if (validTargetIds.size) {
      targets = await Users.getBatchUsers_private(ctx, {
        userIDs: [...validTargetIds],
        orgID,
        properties: ["roles"],
      });
    } else {
      ctx.logger.info("No target users found in rules");
    }

    // find approvers that are guest travelers
    const guestTravelersIDs = approvers.reduce<string[]>((acc, approver) => {
      if (approver?.roles?.includes(RoleCode.guestTraveler)) {
        acc.push(approver.ID);
      }
      return acc;
    }, []);

    const skipDupeCheck = Utils.asBool(request.queryParams?.skipdupecheck);

    const existingDefaultApprovalRules = skipDupeCheck
      ? []
      : await Rules.getByType({
          orgID,
          type: RuleType.defaultApprovalRouting,
          ctx,
        });

    const allRuleIDs: string[] = [];

    const results: CreateRulesBulkResponse[] = [];
    let index = 0;
    for (const item of body) {
      const updatedItem: CreateRulesBulkResponse = item as CreateRulesBulkResponse;
      try {
        ctx.logger.verbose("Validating the request...", { item });

        const errors = Validators.SchemaValidator.validate(
          item,
          // @ts-expect-error TS18048
          ctx.params.OpenAPI.definitions.CreateNewRule,
        );

        if (errors.length !== 0) {
          ctx.logger.warn("Validation error", errors[0].message);
          updatedItem.error = errors[0].message;
          results.push(updatedItem);
          continue;
        }

        if (item.type === RuleType.mappingConfiguration) {
          updatedItem.error = "Bad request, rule type mappingConfiguration was not allowed";
          ctx.logger.warn("Bad request", { error: updatedItem.error });
          results.push(updatedItem);
          continue;
        }

        if (item.evaluation?.actions?.length === 0) {
          updatedItem.error = "evaluation.actions should not be empty";
          ctx.logger.warn(updatedItem.error);
          results.push(updatedItem);
          continue;
        }

        if (item.evaluation.conditions.length === 0) {
          updatedItem.error = "evaluation.conditions should not be empty";
          ctx.logger.warn(updatedItem.error);
          results.push(updatedItem);
          continue;
        }

        if (_.isEmpty(item.evaluation.if)) {
          updatedItem.error = "evaluation.if should not be empty";
          ctx.logger.warn(updatedItem.error);
          results.push(updatedItem);
          continue;
        }

        const approversIDs = API.getRuleApproversIds(item);
        const guestTravelersInApproversList = _.intersection(guestTravelersIDs, approversIDs);
        if (guestTravelersInApproversList.length) {
          ctx.logger.warn("GTs in approvers list", guestTravelersInApproversList);
          updatedItem.error = "GTs in approvers list";
          results.push(updatedItem);
          continue;
        }

        ctx.logger.verbose("Creating new rule of type: ", { type: item.type });

        const isLastItem = index === body.length - 1;
        const shouldSkipPolicyWrite = !isLastItem;

        const rule: IPolicyRuleRecord = await Rules.create({
          ctx,
          body: item,
          policyID: null,
          orgID,
          bulkOptions: {
            skipPolicyWrite: shouldSkipPolicyWrite,
            targetUsers: targets,
            approverUsers: approvers,
            ruleIDs: shouldSkipPolicyWrite ? [] : allRuleIDs,
            existingDefaultApprovalRules,
            skipDupeCheck,
            skipGuestTravelerCheck: true,
          },
        });

        if (_.isEmpty(rule)) {
          updatedItem.error = "Exhausted number of retries (10), rule was not created";
          ctx.logger.error(updatedItem.error);
          results.push(updatedItem);
          continue;
        }

        allRuleIDs.push(rule.ID);

        ctx.logger.verbose("New rule has been created. Rule ID: ", { ruleID: rule.ID });

        updatedItem.ruleID = rule.ID;
        updatedItem.success = true;
      } catch (err) {
        ctx.logger.error("Unexpected error.", { error: err });
        // @ts-expect-error TS18046
        updatedItem.error = err.message;
      }
      results.push(updatedItem);
      index++;
    }

    return ApiResponse.ok(results);
  }

  static async createRule(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    let body = request.requestBody;
    const onboardTimeStamp = request.queryParams?.onboard;
    ctx.logger.verbose(`Onboard timestamp: ${onboardTimeStamp}`);
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.CreateNewRule,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    try {
      body = await Rules.validateRule(body, true, ctx);
    } catch (error) {
      // @ts-expect-error TS2339
      throw ApiResponse.invalidRequest(error?.message ?? error);
    }

    if (body.evaluation.actions.length === 0)
      throw ApiResponse.invalidRequest("evaluation.actions should not be empty");

    if (body.evaluation.conditions.length === 0)
      throw ApiResponse.invalidRequest("evaluation.conditions should not be empty");

    if (_.isEmpty(body.evaluation.if))
      throw ApiResponse.invalidRequest("evaluation.if should not be empty");

    if (
      !ctx.callerHasAdminAccess() &&
      (ctx.user.hasRole(RoleCode.travelArranger) || ctx.user.hasRole(RoleCode.TM)) &&
      body.type !== RuleType.defaultApprovalRouting
    ) {
      throw ApiResponse.forbidden(
        `Travel ${
          ctx.user.hasRole(RoleCode.TM) ? "manager" : "arranger"
        } can't create rule of this type!`,
      );
    }

    ctx.logger.verbose("Creating new rule of type: ", { bodyType: body.type });

    const rule: IPolicyRuleRecord = await Rules.create({
      ctx,
      body,
      policyID: null,
      orgID,
      skipEvent: false,
      opts: {
        timeStamp: onboardTimeStamp,
      },
    });
    if (_.isEmpty(rule)) {
      ctx.logger.error("Exhausted number of retries (10), rule was not created");
      throw ApiResponse.serverError();
    }

    ctx.logger.verbose("New rule has been created. Rule ID: ", { ruleID: rule.ID });

    return ApiResponse.ok(rule);
  }

  static async updateRules(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;
    const expenseIDsToUpdate: string[] = [];

    const rulesObjects = _.get(request, "requestBody") || [];
    const rules = _.map(rulesObjects, (rulesObject) => rulesObject.rule);

    const guestTravelersIDs = await API.getGuestTravelersIDs(rules, ctx);

    const result = body.map(async (item) => {
      try {
        item.success = false;

        const ruleID = item.ID;
        const defaultApproverRule: IPolicyRuleRecord = item.rule;

        const approversIDs = API.getRuleApproversIds(defaultApproverRule);
        if (_.intersection(guestTravelersIDs, approversIDs).length) {
          ctx.logger.warn("GTs in approvers list", _.intersection(guestTravelersIDs, approversIDs));
          item.error = "GTs in approvers list";
          return item;
        }

        if (!ruleID) {
          ctx.logger.warn("Missing required parameter 'ID'.", { ruleID });
          item.error = "Missing required parameter 'ID'.";
          return item;
        }

        const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
        if (!rule) {
          ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
          item.error = "Not Found. Invalid rule 'ID'.";
          return item;
        }

        const updates = Rules.getUpdates(rule, defaultApproverRule);

        if (updates) {
          ctx.logger.verbose("Request would change data on the rule.", updates);
        } else {
          ctx.logger.verbose(
            "Request would not change any values. We will not write an event to the database.",
            updates,
          );
          item.error =
            "Request would not change any values. We will not write an event to the database.";
          return item;
        }

        ctx.logger.verbose(`Updating rule ${rule.ID}...`);
        await Rules.update({
          ctx,
          orgID,
          rule,
          updates,
        });
        if (rule.type === RuleType.defaultApprovalRouting) {
          const userID = Rules.getTargetUserIDFromApprovalRule(rule);
          ctx.logger.verbose(`Updated defaultApproval rule for user "${userID}".`, rule);
          const expenses = await Expenses.getIDsByUserID({
            userID,
            ctx,
            statuses: NOT_REVIEWED_STATUSES,
          });
          expenseIDsToUpdate.push(...expenses);
        }
      } catch (err) {
        ctx.logger.error("Unexpected error.", { error: err });
        // @ts-expect-error TS18046
        item.error = err.message;
        return item;
      }

      item.success = true;
      return item;
    });

    const temp = await Promise.all(result);

    if (expenseIDsToUpdate.length > 0) {
      LocalUtils.clearUsersCache(orgID);
      ctx.logger.verbose("Will trigger the policyrun for expenses to update.");
      await Jobs.startExpensePolicyRunJob(expenseIDsToUpdate, ctx);
    }

    return ApiResponse.ok(temp);
  }

  static async updateRule(request: IRequest, ctx: IContext) {
    try {
      const { orgID } = ctx.user;
      //Validate the request...
      ctx.logger.verbose("Validating the request...");
      const body = request.requestBody;

      // @ts-expect-error TS18048
      const { ruleID } = request.pathParams;

      if (!ruleID) {
        ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
        throw ApiResponse.parameterRequired("ruleID");
      }

      const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
      if (!rule) {
        ctx.logger.warn("Not found. Invalid rule ID.", { ruleID });
        throw ApiResponse.notFound("Invalid rule ID.");
      }

      let updates: IPolicyRuleRecord = { ...body, type: rule.type };
      const hasAdminAccess = ctx.callerHasAdminAccess();

      if (!hasAdminAccess && ctx.user.hasRole(RoleCode.travelArranger)) {
        const hasTravelArrangerPermission = await LocalUtils.hasTravelArrangerPermission(
          ctx,
          updates,
        );
        if (!hasTravelArrangerPermission)
          throw ApiResponse.forbidden("Travel arranger can't update this rule!");
      }

      if (!hasAdminAccess && ctx.user.hasRole(RoleCode.TM)) {
        const hasTravelManagerPermission = await LocalUtils.hasTravelManagerPermission(
          ctx,
          updates,
        );
        if (!hasTravelManagerPermission)
          throw ApiResponse.forbidden("Travel manager can't update this rule!");
      }

      try {
        updates = await Rules.validateRule(updates, false, ctx);
      } catch (error) {
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(error?.message ?? error);
      }

      updates = Rules.getUpdates(rule, updates);

      if (updates) {
        ctx.logger.verbose("Request would change data on the rule.", updates);
      } else {
        ctx.logger.verbose(
          "Request would not change any values. We will not write an event to the database.",
        );
        return ApiResponse.noContent();
      }

      ctx.logger.verbose(`Updating rule ${rule.ID}...`);
      await Rules.update({
        ctx,
        orgID,
        rule,
        updates,
      });

      ctx.logger.verbose(`Rule ${rule.ID} updated successfully.`, rule.type);

      if (rule.type === RuleType.defaultApprovalRouting) {
        const userID = Rules.getTargetUserIDFromApprovalRule(rule);
        ctx.logger.verbose(`Updated defaultApproval rule for user "${userID}".`, rule);
        const expenses = await Expenses.getIDsByUserID({
          userID,
          ctx,
          statuses: NOT_REVIEWED_STATUSES,
        });
        if (expenses.length > 0) {
          LocalUtils.clearUsersCache(orgID);
          ctx.logger.verbose("Will trigger the policyrun for expenses to update.", rule);
          await Jobs.startExpensePolicyRunJob(expenses, ctx, true);
        }
      }

      if (rule.type === RuleType.mappingConfiguration) {
        // @ts-expect-error TS18048
        const ruleMappingAction = rule.evaluation?.actions.find((item) => item.andSetValuesFrom);
        const bodyMappingAction = body.evaluation?.actions.find((item) => item.andSetValuesFrom);

        if (_.isNil(ruleMappingAction) || !_.isArray(ruleMappingAction.andSetValuesFrom)) {
          ctx.logger.warn("Invalid rule mapping action.", { ruleMappingAction });
          throw ApiResponse.invalidRequest("Invalid rule mapping action.");
        }

        if (_.isNil(bodyMappingAction) || !_.isArray(bodyMappingAction.andSetValuesFrom)) {
          ctx.logger.warn("Invalid body mapping action.", { bodyMappingAction });
          throw ApiResponse.invalidRequest("Invalid body mapping action.");
        }

        const conditionsForDeleting = _.differenceBy(
          ruleMappingAction.andSetValuesFrom,
          bodyMappingAction.andSetValuesFrom,
        );
        ctx.logger.verbose("Need to delete conditions with next fields", conditionsForDeleting);
        if (conditionsForDeleting.length) {
          await MappingRuleItems.updateHashesInRuleItems(
            ctx,
            ruleID,
            bodyMappingAction.andSetValuesFrom,
          );
        }
      }

      return ApiResponse.noContent();
    } catch (err) {
      if (isRetryableError(err)) {
        ctx.params!.LambdaServiceRequest!.decrementRetryCount!(request);
        return await API.updateRule(request, ctx);
      }
      throw err;
    }
  }

  static async getRuleItems(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const limit = Number(_.get(request, "queryParams.limit", DEFAULT_SIZE_LIMIT));
    // @ts-expect-error TS2322
    let offset: string = _.get(request, "queryParams.offset");

    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }
    if (_.isString(offset)) {
      offset = decodeURIComponent(offset);
    }

    if (offset && !(_.isString(offset) && offset.includes("|"))) {
      throw ApiResponse.invalidParameter("offset");
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not found. Invalid rule ID.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    ctx.logger.verbose(`Getting rule items for rule ${ruleID}`);

    const response = await MappingRuleItems.getRuleItemsByRuleID({
      ctx,
      rule,
      offset,
      limit,
    });

    ctx.logger.verbose(`${response.totalCount} rule items have been received`);

    return ApiResponse.formatPagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      false,
      response.items,
      response.offset,
      limit,
      response.totalCount,
      response.backOffset,
    );
  }

  static async getRuleItem(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const ruleID = _.get(request, "pathParams.ruleID");
    const itemID = _.get(request, "pathParams.itemID");

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    if (!itemID) {
      ctx.logger.warn("Missing required parameter 'itemID'.", { itemID });
      throw ApiResponse.parameterRequired("itemID");
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not found. Invalid rule ID.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    ctx.logger.verbose(`Getting rule item with ID ${itemID} for rule ${ruleID}`);

    const ruleItem = await MappingRuleItems.getRuleItemByID(ruleID, itemID, ctx);
    if (!ruleItem) {
      ctx.logger.warn("Not found. Invalid item ID.", { itemID });
      throw ApiResponse.notFound("Invalid item ID.");
    }
    ctx.logger.verbose(`${JSON.stringify(ruleItem, null, 4)} rule item has been received`);
    return ApiResponse.ok(ruleItem);
  }

  static async createRuleItem(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const ruleID = _.get(request, "pathParams.ruleID");
    const ruleListItemBody = request.requestBody;

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    // rule items can be added only into rule with 'mappingConfiguration' type
    if (rule.type !== RuleType.mappingConfiguration) {
      ctx.logger.warn("Rule with incorrect type.", { ruleID });
      throw ApiResponse.invalidRequest("Invalid rule type");
    }

    const errors = Validators.SchemaValidator.validate(
      ruleListItemBody,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.CreateRuleItemBody,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const ruleValidationErrors = await MappingRuleItems.validateMappingConfigurationRuleItem(
      ruleListItemBody,
      ctx,
    );
    if (ruleValidationErrors.length) {
      ctx.logger.warn("Invalid rule item body.", { ruleValidationErrors });
      const firstError = _.head(ruleValidationErrors);
      // @ts-expect-error TS18048
      throw ApiResponse.invalidRequest(`Invalid rule item body: ${firstError.message}.`);
    }

    ctx.logger.verbose("Creating new rule item");
    const createdRuleItemID: string = await MappingRuleItems.createRuleItem(
      rule,
      ruleListItemBody,
      ctx,
    );

    ctx.logger.verbose("New rule item has been created. Rule Item ID: ", createdRuleItemID);

    return ApiResponse.ok({ ID: createdRuleItemID });
  }

  static async updateRuleItem(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const ruleID = _.get(request, "pathParams.ruleID");
    const itemID = _.get(request, "pathParams.itemID");
    const ruleListItemBody = request.requestBody;

    if (API.isNotAbleToUpdateRules(ctx)) {
      throw ApiResponse.forbidden("This user can't update rule!");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }
    if (!itemID) {
      ctx.logger.warn("Missing required parameter 'itemID'.", { itemID });
      throw ApiResponse.parameterRequired("itemID");
    }

    const errors = Validators.SchemaValidator.validate(
      ruleListItemBody,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.UpdateRuleItemBody,
    );
    if (errors.length !== 0) {
      ctx.logger.warn("Invalid body request:", { error: errors[0].message });
      throw ApiResponse.invalidRequest(errors[0].message);
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    // rule items can be changed only for rule with 'mappingConfiguration' type
    if (rule.type !== RuleType.mappingConfiguration) {
      ctx.logger.warn("Rule with incorrect type.", { ruleID });
      throw ApiResponse.invalidRequest("ruleID");
    }

    const ruleValidationErrors = await MappingRuleItems.validateMappingConfigurationRuleItem(
      ruleListItemBody,
      ctx,
    );
    if (ruleValidationErrors.length) {
      ctx.logger.warn("Invalid rule item body.", { ruleValidationErrors });
      const firstError = _.head(ruleValidationErrors);
      // @ts-expect-error TS18048
      throw ApiResponse.invalidRequest(`Invalid rule item body: ${firstError.message}.`);
    }

    const ruleItem = await MappingRuleItems.getRuleItemByID(ruleID, itemID, ctx);
    if (!ruleItem) {
      ctx.logger.warn("Invalid rule item ID.", { itemID });
      throw ApiResponse.notFound("Invalid item ID.");
    }

    ctx.logger.verbose(`Updating ${itemID} rule item`);
    await MappingRuleItems.updateRuleItem({
      rule,
      itemID,
      ruleItem: ruleListItemBody,
      ctx,
    });
    ctx.logger.verbose("Rule item has been updated. Rule Item ID: ", itemID);
    return ApiResponse.ok({ ...ruleListItemBody, ID: itemID });
  }

  static async updateSetMappingRuleItems(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    if (API.isNotAbleToUpdateRules(ctx)) {
      throw ApiResponse.forbidden("This user can't update rule!");
    }

    const ruleID = _.get(request, "pathParams.ruleID");
    const { requestBody } = request;

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const errors = Validators.SchemaValidator.validate(
      requestBody,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.UpdateSetMappingRuleItems,
    );
    if (errors?.length) {
      ctx.logger.warn("Invalid body request:", { error: errors[0].message });
      throw ApiResponse.invalidRequest(errors[0].message);
    }

    const { itemIDs, set } = requestBody;

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("ruleID");
    }

    // rule items can be changed only for rule with 'mappingConfiguration' type
    if (rule.type !== RuleType.mappingConfiguration) {
      ctx.logger.warn("Rule with incorrect type.", { ruleID });
      throw ApiResponse.invalidRequest("ruleID");
    }

    await MappingRuleItems.updateMappingSetRuleItems({ rule, itemIDs, set, ctx });
    return ApiResponse.noContent();
  }

  static async deleteRuleItems(request: IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.DeleteMappingRuleItems,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    if (!body.itemIDs.length) throw ApiResponse.parameterRequired("itemIDs");

    const { orgID } = ctx.user;

    const ruleID = _.get(request, "pathParams.ruleID");
    const { itemIDs } = body;

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    // rule items can be deleted only from rule with 'mappingConfiguration' type
    if (rule.type !== RuleType.mappingConfiguration) {
      ctx.logger.warn("Rule with incorrect type.", { ruleID });
      throw ApiResponse.invalidRequest("ruleID");
    }

    ctx.logger.verbose(`Deleting rule items from ${ruleID} rule`, { itemIDs });

    await MappingRuleItems.deleteRuleItems(ruleID, itemIDs, ctx);

    ctx.logger.verbose("Rule item has been deleted. Rule Item IDs: ", itemIDs);

    return ApiResponse.noContent();
  }

  static async getMappingRuleItemsFileURI(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2322
    const contentType: string = _.get(request, "queryParams.contenttype");
    if (!contentType) throw ApiResponse.parameterRequired("contenttype");

    const fileName = `${Utils.newID()}.csv`;
    const result = await ImportCSV.getMappingRuleItemsFileURI(ctx, fileName, contentType);
    ctx.logger.verbose("Mapping items file URI and FileName for S3: ", result);
    return ApiResponse.ok(result);
  }

  static async verifyMappingRuleItemsFileURI(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    // @ts-expect-error TS2322
    const fileName: string = _.get(request, "queryParams.filename");
    // @ts-expect-error TS2322
    const bucket: string = _.get(request, "queryParams.bucket");
    if (!fileName) throw ApiResponse.parameterRequired("filename");
    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }
    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    let fieldPropertyToSet;
    // @ts-expect-error TS18048
    rule.evaluation.actions.forEach(({ operator, setValueToField }) => {
      if (operator === "multiSetElastic" && setValueToField) {
        fieldPropertyToSet = setValueToField;
      }
    });

    if (!fieldPropertyToSet) {
      ctx.logger.warn("Rule does not contain Set field", { ruleID });
      throw ApiResponse.notFound("Rule does not contain Set field");
    }

    await ImportCSV.checkMappingRuleItems({
      ctx,
      fileName,
      fieldPropertyToSet,
      bucketName: bucket,
    });
    return ApiResponse.noContent();
  }

  static async importMappingRuleItems(request: IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.ImportRuleItems,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    if (API.isNotAbleToUpdateRules(ctx)) {
      throw ApiResponse.forbidden("This user can't update rule!");
    }

    const { orgID } = ctx.user;
    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not Found. Invalid rule 'ID'.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }

    const isDeactivate = body.deactivateExistingItems;
    const { fileName } = body;
    const { bucket } = body;
    await ImportCSV.importRuleMappingItems({
      ctx,
      orgID,
      rule,
      fileName,
      isDeactivate,
      bucketName: bucket,
    });
    await API.updateValidatedDateTime(ctx, orgID, rule);

    return ApiResponse.noContent();
  }

  static async exportMappingRules(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const ruleID = _.get(request, ["pathParams", "ruleID"]);
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }
    const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.warn("Not found. Invalid rule ID.", { ruleID });
      throw ApiResponse.notFound("Invalid rule ID.");
    }
    ctx.logger.verbose(`Getting rule items for rule ${ruleID} for export`);

    const resultArray = await MappingRuleItems.exportMappingRules({ ctx, orgID, ruleID, rule });

    let downloadURI = null;

    if (resultArray.length > 0) {
      const usersFilePath = `${ruleID}.csv`;
      const bucket = ImportCSV.getBucketName(ctx);
      const bufferForS3 = Buffer.from(resultArray.join("\r\n"));
      // @ts-expect-error TS18048
      await ctx.params.s3UtilsV2.writeFile(bucket, usersFilePath, bufferForS3);
      // @ts-expect-error TS18048
      downloadURI = await ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", usersFilePath);
    }
    return ApiResponse.ok({ downloadURI });
  }

  static async importUserDefaultApprover(request: IRequest, ctx: IContext) {
    const { orgID, loginID } = ctx.user;
    if (loginID === JOBS_SERVICE_LOGIN_ID) {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }
    const body = request.requestBody;
    const fileName: string = _.get(request, ["pathParams", "filename"]) ?? "";
    if (!fileName) throw ApiResponse.parameterRequired("filename");
    const bucket: string = body?.bucket || null;
    const range: { from: number; to: number } = body?.range || null;
    const { rowCount, hasError, downloadURI, totalRows, defaultApproversObject, rolesObject } =
      await ImportDefaultApprover.importUsersDefaultApprover({
        ctx,
        orgID,
        fileName,
        externalBucket: bucket,
        range,
      });
    // if file have some errors, cloud return link for download file with error and status 400
    if (hasError) {
      const invalidRequestData = {
        errorMessage: {
          usersCount: rowCount,
          totalRows,
          message:
            "Invalid request. The file contains invalid data. Please correct the data and try again.",
          downloadURI,
          defaultApproversObject,
          rolesObject,
        },
      };
      ctx.logger.error(
        "Validation: Incorrect file data: Return downloadURI for error file",
        invalidRequestData,
      );
      throw ApiResponse.invalidRequest(invalidRequestData, true);
    }

    return ApiResponse.ok({
      usersCount: rowCount,
      totalRows,
      defaultApproversObject,
      rolesObject,
    });
  }

  static async getRulesOrderWithinType(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    // @ts-expect-error TS18048
    const ruleType = request.pathParams.type as RuleType;

    if (!ruleType) {
      ctx.logger.warn("Missing required parameter 'type'.");
      throw ApiResponse.parameterRequired("type");
    }

    if (!_.includes(Object.values(RuleType), ruleType)) {
      ctx.logger.warn(`Rule type ${ruleType} doesn't support ordering`);
      throw ApiResponse.invalidRequest(`Rule type ${ruleType} doesn't support ordering`);
    }

    const ruleIDs = await Rules.getRulesOrderWithinType(ruleType, orgID, ctx);

    return ApiResponse.ok({ ruleIDs });
  }

  static async changeRulesOrder(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PutRulesOrderRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    // @ts-expect-error TS18048
    const ruleType = request.pathParams.type as RuleType;

    if (!ruleType) {
      ctx.logger.warn("Missing required parameter 'type'.");
      throw ApiResponse.parameterRequired("type");
    }

    if (ruleType === RuleType.defaultApprovalRouting) {
      throw ApiResponse.invalidRequest("Default rule type doesn't support ordering");
    }

    if (body.ruleIDs.length === 0) {
      throw ApiResponse.invalidRequest("ruleIDs array should not be empty");
    }

    const { ruleIDs } = body;

    ctx.logger.verbose("Verifying provided rules IDs of type: ", ruleType);
    const rules = await Rules.getByType({
      orgID,
      type: ruleType,
      ctx,
    });
    if (ruleIDs.length !== rules.length) {
      throw ApiResponse.invalidRequest(
        "Number of ruleIDs should match number of rules of this type",
      );
    }

    const existingRuleIDs = rules.map((rule) => {
      return rule.ID;
    });

    const differenceBetweenRequestAndRules = _.difference(ruleIDs, existingRuleIDs);

    if (differenceBetweenRequestAndRules.length !== 0) {
      throw ApiResponse.invalidRequest(
        "ruleIDs array contains some IDs that are not available in this rule type",
      );
    }

    const differenceBetweenRulesAndRequest = _.difference(existingRuleIDs, ruleIDs);

    if (differenceBetweenRulesAndRequest.length !== 0) {
      throw ApiResponse.invalidRequest(
        "ruleIDs array doesn't contain some IDs that are available in this rule type",
      );
    }

    ctx.logger.verbose("Changing rules order of type: ", ruleType);

    await Rules.setRulesOrder({
      orgID,
      ruleIDs,
      ctx,
    });

    ctx.logger.verbose("New order has been established");

    return ApiResponse.noContent();
  }

  static async deleteRule(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const hardDelete = _.isEqual(_.get(request, "queryParams.hardDelete", "false"), "true");

    ctx.logger.verbose(`Getting rule ${ruleID}...`);
    const rule = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.verbose("Rule does not exist in the system.");
      throw ApiResponse.notFound("Rule does not exist");
    }

    if (hardDelete) await MappingRuleItems.hardDeleteRuleItems(ruleID, ctx);

    const successs = await Rules.delete({
      rule,
      ctx,
      hardDelete,
    });

    if (!successs) {
      // Retries up to thirty times. Throws an error if it's not successsful after that.
      // @ts-expect-error TS18048
      ctx.params.LambdaServiceRequest.decrementRetryCount(request);
      return await API.deleteRule(request, ctx);
    }

    return ApiResponse.noContent();
  }

  static async validateMappingRuleItems(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const ruleID = _.get(request, "pathParams.ruleID");
    if (!ruleID) return ApiResponse.parameterRequired("ruleID");

    ctx.logger.verbose(`Getting rule ${ruleID}...`);
    const rule = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.verbose("Rule does not exist in the system.");
      return ApiResponse.notFound();
    }

    if (rule.type !== RuleType.mappingConfiguration) {
      return ApiResponse.invalidRequest(`Incorrect rule type: ${rule.type}.`);
    }

    const validationResult = await MappingRuleItems.validateRuleItems(ruleID, ctx);
    await API.updateValidatedDateTime(ctx, orgID, rule);

    return ApiResponse.ok(validationResult);
  }

  static updateValidatedDateTime(ctx: IContext, orgID: string, rule: IPolicyRuleRecord) {
    return Rules.update({
      ctx,
      orgID,
      rule,
      updates: { validatedDateTime: Time.now() },
    });
  }

  static async restoreRule(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const ruleID = _.get(request, "pathParams.ruleID");
    const dryRun = Utils.asBool(_.get(request, "queryParams.dryRun", false));

    if (API.isNotAbleToUpdateRules(ctx)) {
      throw ApiResponse.forbidden("This user can't update rule!");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    ctx.logger.verbose(`Getting rule ${ruleID}...`);
    const rule = await Rules.getByID(orgID, ruleID, ctx);
    if (!rule) {
      ctx.logger.verbose("Rule does not exist in the system.");
      throw ApiResponse.notFound();
    }
    if (dryRun) {
      return ApiResponse.dryRunSuccessful();
    }

    const successs = await Rules.restore(rule, ctx);

    if (!successs) {
      // Retries up to thirty times. Throws an error if it's not successsful after that.
      // @ts-expect-error TS18048
      ctx.params.LambdaServiceRequest.decrementRetryCount(request);
      return await API.restoreRule(request, ctx);
    }

    return ApiResponse.noContent();
  }

  static isNotAbleToUpdateRules(ctx: IContext) {
    return (
      [RoleCode.travelArranger, RoleCode.TM].some((travelRole) => ctx.user.hasRole(travelRole)) &&
      !ctx.user.hasRole(RoleCode.travelArranger) &&
      !ctx.user.hasRole(RoleCode.TM) &&
      !ctx.callerHasAdminAccess()
    );
  }

  static async getTravelPolicyGroups(request: IRequest, ctx: IContext) {
    const travelPolicy = new MongoTravelPolicy(ctx);
    try {
      const policies = await travelPolicy.getAll();
      ctx.logger.verbose(
        `Received ${policies?.length || 0} travel policies for org: ${ctx.user.orgID}`,
      );
      return ApiResponse.ok(policies);
    } catch (err) {
      return API.ExceptionHandlerResponse(ctx, err);
    }
  }

  static async getTravelPolicyRuleGroup(request: IRequest, ctx: IContext) {
    const policyID = _.get(request, "pathParams.policyID");
    if (!policyID) {
      ctx.logger.warn("Missing required parameter 'policyID'.", policyID);
      throw ApiResponse.parameterRequired("policyID");
    }
    const travelPolicyGroup = new MongoTravelPolicyRuleGroup(ctx);
    try {
      const ruleGroups = await travelPolicyGroup.getByPolicyID(policyID);
      return ApiResponse.ok(ruleGroups);
    } catch (err) {
      return API.ExceptionHandlerResponse(ctx, err);
    }
  }

  // Stuff
  private static ExceptionHandlerResponse(ctx: IContext, err) {
    // is this an ApiResponse?
    if (err?.statusCode) {
      // return it directly
      throw err;
    }

    ctx.logger.error("Unexpected error.", { error: err });
    return ApiResponse.serverError();
  }

  static async getGuestTravelersIDs(rules: IPolicyRuleRecord[], ctx: IContext) {
    const approversIds = _.reduce(
      rules,
      (acc, rule) => [...acc, ...this.getRuleApproversIds(rule)],
      [] as string[],
    );
    const validApproversIds = _.compact(approversIds);

    if (_.isEmpty(validApproversIds)) {
      return [];
    }

    const approvers = await Users.getBatchUsers_private(ctx, {
      userIDs: _.uniq(validApproversIds),
      orgID: ctx.user.orgID,
      properties: ["roles"],
    });

    return _.reduce(
      approvers,
      (acc, approver) => {
        if (approver?.roles?.includes(RoleCode.guestTraveler)) {
          acc.push(approver.ID);
        }
        return acc;
      },
      [] as string[],
    );
  }

  static getRuleApproversIds(rule: IPolicyRuleRecord): string[] {
    const actions = _.get(rule, "evaluation.actions") || [];
    return _.reduce(
      actions,
      (acc, { approver, approvers }) => {
        let approversIds = null;
        if (approver) {
          // @ts-expect-error TS2322
          approversIds = [approver.ID];
        }
        if (approvers) {
          approversIds = approvers.map((app: any) => app.ID);
        }
        if (approversIds) {
          return [...acc, ...approversIds];
        }
        return acc;
      },
      [] as string[],
    );
  }
  // eslint-disable-next-line max-params, lines-between-class-members
  async onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    key: string,
    ctx: IContext,
  ) {
    const subscriptionName = `${entityType}-${eventType}`.toLocaleLowerCase();
    ctx.logger.verbose(`Handle ${subscriptionName} event with data`, data);
    try {
      switch (subscriptionName.toLowerCase()) {
        case "user-delete": {
          ctx.logger.verbose("Delete user message received.", data);
          await Rules.removeUserID(data, ctx);
          break;
        }
        case "user-update": {
          ctx.logger.verbose("Restore user message received.", data);
          await Rules.restoreUserID(data, ctx);
          const rules = await Rules.getByType({
            orgID: key,
            type: RuleType.mappingConfiguration,
            ctx,
          });
          await MappingRuleItems.updateSortValueInRuleItems({
            ctx,
            orgID: key,
            entityType,
            data,
            rules,
          });
          break;
        }
        case `${SourceOfFields.CostCenter}-update`:
        case `${SourceOfFields.GLCode}-UPSERT`:
        case `${SourceOfFields.ExpenseType}-update`: {
          ctx.logger.verbose("Update sortable value in rule items.", data);
          const rules = await Rules.getByType({
            orgID: key,
            type: RuleType.mappingConfiguration,
            ctx,
          });
          await MappingRuleItems.updateSortValueInRuleItems({
            ctx,
            orgID: key,
            entityType,
            data,
            rules,
          });
          break;
        }
        case `${SourceOfFields.ListItem}-update`: {
          const rules = await Rules.getByType({
            orgID: key,
            type: RuleType.mappingConfiguration,
            ctx,
          });

          for (const listItem of data) {
            await MappingRuleItems.updateSortValueInRuleItems({
              ctx,
              orgID: key,
              entityType,
              data: listItem,
              rules,
            });
          }

          const approvalRules =
            (await Rules.getByType({
              orgID: key,
              type: RuleType.customApprovalRouting,
              ctx,
            })) || [];

          for (const rule of approvalRules) {
            for (const listItem of data) {
              await Rules.updateValuesInCustomApprovalRules(rule, listItem, ctx);
            }
          }

          break;
        }
        default:
          ctx.logger.warn("Policies is not interested in this event", subscriptionName);
          break;
      }
    } catch (err) {
      // Eating the error so that SNS doesn't retry
      ctx.logger.error("An error occurred while Policies was responding to the SNS event.", {
        error: err,
      });
    }
    return ApiResponse.noContent();
  }
}
