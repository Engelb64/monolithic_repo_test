/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import type { SQSRecord } from "aws-lambda";
import _ from "lodash";
import moment from "moment";
import * as uuid from "uuid";

import { filterGetPropertyArray } from "@core/api";
import { type ICard } from "@core/cards-sdk";
import {
  BookingType,
  Card,
  DistanceModeType,
  Forms,
  isPossiblyTravel,
  Merchants,
  MILEAGE_MERCHANT_NAME,
  Organizations,
  ReimbursementStatus,
  removeIgnoredForExportExpenseFields,
  TravelDataUtils,
  TravelInsightsViewName,
  UNSUBMITTED_OOP_STATUSES,
  Users,
  type ExpenseStatusType,
  type IAddCommentEventData,
  type IApproverStatus,
  type IBatchEventData,
  type IBookingPatch,
  type IBookingRecord,
  type IExpense,
  type IMerchant,
  type ISendBackEventData,
  type ISplit,
} from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  Permissions,
  RoleCode,
  Time,
  UserReimbursementPolicies,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IUser,
  type Types,
} from "@core/common";
import { isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { Trace } from "@core/logger";
import { isRetryableMongoError } from "@core/mongo";
import { NotificationConverter } from "@core/processor-client";
import { PaymentType } from "@core/rule-builder";
import { EntityType, SemaphoreManager } from "@core/semaphore-manager";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../../package.json";
import BulkActionsAPI from "./../bulk-actions/api";
import { BusinessPurpose } from "./BusinessPurpose";
import { CostCenters } from "./CostCenters";
import { Emails } from "./Emails";
import { EventStore } from "./EventStore";
import { ExpenseForm, type IExpenseForm } from "./ExpenseForm";
import { ExpensePolicies, type IExpensePolicy } from "./ExpensePolicies";
import { Expenses, type GetExpenseUpdatesHandler } from "./Expenses";
import { ExpensesProjector } from "./ExpensesProjector";
import { ExpenseSQSProcessor } from "./ExpenseSQSProcessor";
import { ExpenseTypes } from "./ExpenseTypes";
import { Level2DataEnrichment } from "./Level2DataEnrichment";
import { PivotTypes } from "./PivotTypes";
import { Receipts } from "./Receipts";
import { ReimbursementEventHandler } from "./ReimbursementEventHandler";
import {
  DEFAULT_SIZE_LIMIT,
  DEFAULT_SORT_FIELD,
  getQueryFilterByRole,
  validateSortAndOffsetValues,
} from "./repository/helpers";
import { RepositoryProvider } from "./repository/RepositoryProvider";
import { TravelDataEnrichment } from "./TravelDataEnrichment";
import {
  NextExpensesRequestPage,
  RuleType,
  SearchExpensesViewName,
  SortOrderType,
  ViewName,
  type ExpenseTypeRequestParams,
  type GetExpensesPrivateParams,
  type NextExpenseIDsRequestParams,
  type PropsSpenderKPI,
  type SpendKPIViewType,
} from "./Types";
import { WebHooksTransactionHandler } from "./WebHooksTransactionHandler";

export class API extends LambdaApi {
  constructor(dependencies: Types.IDependencies) {
    super(packageJSON, dependencies);
    this.checkOrg = true;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", API.getExpenses.bind(this));
    this.on("GET", "/v3.0/private", API.getExpensesForExternalServices.bind(this));
    this.on("GET", "/v3.0/reimbursement/{orgID}", API.getReimbursementExpensesByOrgID.bind(this), {
      checkOrg: false,
    });
    this.on("GET", "/v3.0/me", API.getMyExpenses.bind(this));
    this.on("GET", "/v3.0/{expenseID}", API.getExpense.bind(this));
    this.on("GET", "/v3.0/{expenseID}/private", API.getExpense_private.bind(this));
    this.on("POST", "/v3.0/trips/private", API.getTripsRelatedExpenses.bind(this));

    this.on("DELETE", "/v3.0/fields", API.removeCustomField.bind(this));

    this.on("POST", "/v3.0", API.createExpense.bind(this));
    this.on("POST", "/v3.0/{expenseID}/comments", API.createExpenseComments.bind(this));
    this.on("PUT", "/v3.0/{expenseID}", API.updateExpense.bind(this));
    this.on("PUT", "/v3.0/{expenseID}/status", API.updateExpenseStatus.bind(this));
    this.on("PUT", "/v3.0/{expenseID}/approver", API.updateExpenseApprover.bind(this));
    this.on("PUT", "/v3.0/{expenseID}/sendback", API.sendExpenseBack.bind(this));
    this.on("PUT", "/v3.0/{expenseID}/unarchive", API.unarchive.bind(this));
    this.on("DELETE", "/v3.0/{expenseID}", API.deleteExpense.bind(this));
    this.on("PATCH", "/v3.0/{expenseID}/private", API.privatePatchExpense.bind(this));

    this.on("GET", "/v3.0/{expenseID}/splits/{splitID}", API.getSplit.bind(this));
    this.on("POST", "/v3.0/{expenseID}/splits", API.createSplit.bind(this));
    this.on("PUT", "/v3.0/{expenseID}/splits/{splitID}", API.updateSplit.bind(this));
    this.on("DELETE", "/v3.0/{expenseID}/splits/{splitID}", API.deleteSplit.bind(this));

    this.on("PUT", "/v3.0/snapshots", API.rebuildSnapshots.bind(this));

    // this endpoint is to remove every expense of a given org from elastic (for tests)
    this.on("DELETE", "/v3.0/cleanUp/{orgID}/private", API.cleanUpPrivate.bind(this));

    //Booking data
    this.on("POST", "/v3.0/{expenseID}/booking", API.bookingCreate.bind(this));
    this.on("PATCH", "/v3.0/{expenseID}/booking", API.updateBooking.bind(this));

    /**
     * Endpoint to get a list of expenses by View
     */
    this.on("GET", "/v3.0/view/{viewName}", API.getView.bind(this));
    /**
     * Bridge endpoint to ElasticSearch.
     *
     * @return ElasticSearch results.
     */
    this.on("POST", "/v3.0/search", API.searchExpenses.bind(this));
    this.on("GET", "/v3.0/spendby/{pivotType}", API.getSpendByPivotType.bind(this));
    this.on(
      "GET",
      "/v3.0/summaryby/{pivotType}/{itemID}",
      API.getSummaryByPivotTypeItem.bind(this),
    );
    this.on("GET", "/v3.0/spendkpi", API.getSpendKPI.bind(this));

    /* Private Elastic Search Endpoints */

    this.on("POST", "/v3.0/removestaleauths/private", API.removeStaleAuths_private.bind(this));
    this.on("GET", "/v3.0/search/{orgID}/private", API.searchExpenses_private.bind(this));

    /* Expense Form Endpoints */

    this.on("GET", "/v3.0/policies/forms", API.getPolicyFormsOld.bind(this));
    this.on("POST", "/v3.0/policies/forms", API.getPolicyForms.bind(this));

    /* Expense Policy Management Endpoints */

    this.on("GET", "/v3.0/policies", API.getPolicies.bind(this));
    this.on("GET", "/v3.0/policies/{policyID}", API.getPolicy.bind(this));
    this.on("POST", "/v3.0/policies", API.createPolicy.bind(this));
    this.on("PUT", "/v3.0/policies/{policyID}", API.updatePolicy.bind(this));
    this.on("DELETE", "/v3.0/policies/{policyID}", API.deletePolicy.bind(this));

    this.on("GET", "/v3.0/policies/mappings", API.getPolicyMappings.bind(this));
    this.on("GET", "/v3.0/policies/mappings/{mappingID}", API.getPolicyMapping.bind(this));
    this.on("POST", "/v3.0/policies/mappings", API.createPolicyMapping.bind(this));
    this.on("DELETE", "/v3.0/policies/mappings/{mappingID}", API.deletePolicyMapping.bind(this));

    this.on("POST", "/v3.0/{expenseID}/policyrun", API.executePolicy.bind(this));

    /* Expense Types Endpoints */

    this.on("GET", "/v3.0/expensetypes", API.getExpenseTypes.bind(this));
    this.on("GET", "/v3.0/expensetypes/recommend", API.getRecommendedExpenseTypes.bind(this));
    this.on("GET", "/v3.0/expensetypes/{expenseTypeID}", API.getExpenseType.bind(this));
    this.on("POST", "/v3.0/expensetypes", API.createExpenseType.bind(this));
    this.on("POST", "/v3.0/expensetypes/batch/get", API.getBatchOfExpenseTypes.bind(this));
    this.on("PUT", "/v3.0/expensetypes/{expenseTypeID}", API.updateExpenseType.bind(this));
    this.on("DELETE", "/v3.0/expensetypes/{expenseTypeID}", API.deleteExpenseType.bind(this));

    /* Picker Endpoints */

    this.on("GET", "/v3.0/attendees", API.getAttendees.bind(this));
    this.on("GET", "/v3.0/purposes", API.getPurposes.bind(this));
    // @ts-expect-error TS2345
    this.on("DELETE", "/v3.0/purposes", API.removePurpose.bind(this));
    this.on("GET", "/v3.0/statuscodes", API.getStatusCodes.bind(this));
    this.on("GET", "/v3.0/statuscodes/me", API.getMyStatusCodes.bind(this));
    this.on("POST", "/v3.0/nextexpenseids", API.getNextExpenseIDs.bind(this));
    this.on("POST", "/v3.0/bulkactions", API.createBulkActions.bind(this));
    this.on("GET", "/v3.0/bulkactions/{bulkActionsInfoID}", API.getBulkActionsByID.bind(this));
    this.on(
      "DELETE",
      "/v3.0/bulkactions/{bulkActionsInfoID}/execution/{bulkActionsExecutionID}",
      API.deleteBulkActionsByID.bind(this),
    );
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Processing the record:", { record });
    const messageId = _.get(record, "messageId", null);

    const eventSourceARN = _.get(record, "eventSourceARN", null);
    const messageID = messageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    // @ts-expect-error TS2322
    ctx.requestID = messageID;
    const message = ExpenseSQSProcessor.unpack(record, ctx);
    if (message?.orgID) {
      ctx.user.orgID = message.orgID;
      await this.createUserToggles(message.orgID, ctx);
    }
    switch (true) {
      // @ts-expect-error TS18047
      case eventSourceARN.includes("expenses-processor"):
        return await ExpenseSQSProcessor.start(message, ctx);
      default:
        ctx.logger.error("Unknown queue source", { record });
    }
    // This doesn't actually trigger anything useful, but it doesn't hurt to
    // be semantically correct.
    return ApiResponse.notFound();
  }

  private static handleElasticException(error) {
    const statusCode = error?.meta?.statusCode;
    if (statusCode === 400) {
      throw ApiResponse.invalidRequest("Malformed query");
    } else if (statusCode === 404) {
      // CV3-8818 treat this as an empty response
      return ApiResponse.ok([]);
    }
    throw error;
  }

  private static isApprover(user: IUser) {
    return AccessChecker.callerHasAccess(user, {
      roles: [RoleCode.EA, RoleCode.FM],
      permissions: [Permissions.expenses.edit],
    });
  }

  static async getExpenses(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting the requested expenses...");

    const { orgID } = ctx.user;

    const {
      approvalstatus: approvalStatus,
      costcenterid: costCenterID,
      offset,
      prioritizerole: prioritizeRole,
      sort,
      status,
      statusoop: statusOOP,
      transactionid: transactionID,
      userid: userID, // We DO NOT want to default to the calling user for this endpoint.
    } = request.queryParams ?? {};
    const suppressEvents = Utils.asBool(request.queryParams?.suppressevents);
    let filter = request.queryParams?.filter;
    const returnOnlyIDs: boolean = Utils.asBool(request.queryParams?.returnonlyids);
    const flattenFields = Utils.asBool(
      request.queryParams?.flattenfields || request.queryParams?.flattenFields,
    );
    const limit: number = request?.queryParams?.limit
      ? Number.parseInt(request.queryParams.limit)
      : DEFAULT_SIZE_LIMIT;
    if (limit && (limit == 0 || limit > 9999)) {
      throw ApiResponse.invalidLimit(9999);
    }

    const personal = Utils.asBool(request.queryParams?.personal);
    const withoutCheckRoles: boolean = Utils.asBool(request.queryParams?.withoutcheckroles);

    /** Non-public API property to remove excess data from API response that is not useful to ERP exports. */
    const forExport = Utils.asBool(request.queryParams?.forexport);

    if (filter) {
      // Validate dateTime filter values inside filter string
      try {
        // @ts-expect-error TS2322
        filter = Expenses.validateDateTimeFilter(filter, ctx);
      } catch (err) {
        // @ts-expect-error TS2345
        return ApiResponse.invalidRequest(err);
      }
    }

    const hasDirectExpenseAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.expenses.read, Permissions.expenses.edit],
    });

    if (!hasDirectExpenseAccess) {
      // @ts-expect-error TS2345
      if (!_.isEmpty(prioritizeRole) && !ctx.user.hasRole(prioritizeRole)) {
        throw ApiResponse.invalidRequest(`Unauthorized access for ${prioritizeRole}`);
      }

      if (prioritizeRole === RoleCode.insightsViewer) {
        // @ts-expect-error TS2345
        filter = getQueryFilterByRole(filter, ctx);
      }
    }

    ctx.logger.verbose("Getting Mongo instance...");

    let expenses: IExpense[] = [];

    const org = await Organizations.getOrganization(orgID, ctx, true);

    if (transactionID) {
      ctx.logger.verbose(`Getting expense for transaction ${transactionID}...`);
      expenses = await RepositoryProvider.getInstance(ctx).getByCorrelationID(orgID, transactionID);
      if (expenses.length === 0) throw ApiResponse.notFound();
    } else {
      ctx.logger.verbose("Getting expenses to approve or reject...");
      if (!validateSortAndOffsetValues(sort, offset))
        return ApiResponse.invalidRequest("Sort and offset values don't match types");

      expenses = await RepositoryProvider.getInstance(ctx).getExpensesByParams({
        limit,
        offset,
        orgID,
        personal,
        status,
        statusOOP,
        userID,
        costCenterID,
        prioritizeRole: prioritizeRole as RoleCode,
        approvalStatus,
        filter,
        returnOnlyIDs,
        sort,
        withoutCheckRoles,
        includeTransferStatus: !!org?.partnerFields?.dwolla,
      });
    }

    if (forExport) {
      removeIgnoredForExportExpenseFields(expenses);
    }

    let results = Expenses.groupExpenses(expenses);
    ctx.logger.verbose(`Total number of unsettled, personal settled expenses ${results.length}`);

    if (Expenses.bulkActionV2ToggleisEnabled(ctx)) {
      ctx.logger.verbose("Loading semaphores...");
      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      await semaphoreManager.loadSemaphores();
      results = Expenses.injectLockInfo(semaphoreManager, results);
    }

    if (returnOnlyIDs) {
      ctx.logger.verbose("Returning only expense ids...");
      return ApiResponse.ok(results);
    }

    results = await Expenses.injectNames(ctx, {
      orgID,
      expenses: results,
    });

    results = Expenses.mirrorMileageFields(results, ctx) as IExpense[];

    if (flattenFields) {
      await Expenses.flattenExpensesFields(expenses, ctx);
    }

    Expenses.injectBubbles(ctx, {
      org,
      expenses: results,
    });

    if (_.isEmpty(transactionID)) {
      const lastESExpensesResponse =
        RepositoryProvider.getInstance(ctx).getRawLastResponseExpenses();
      return ApiResponse.formatPagedCollection(
        // @ts-expect-error TS2345
        request.requestURI,
        false,
        results,
        lastESExpensesResponse.offset,
        DEFAULT_SIZE_LIMIT,
        lastESExpensesResponse.totalCount,
        lastESExpensesResponse.backOffset,
      );
    }

    return API.PagedResponse(ctx, {
      request,
      expenses: results,
      suppressEvents,
    });
  }

  static async getReimbursementExpensesByOrgID(request: Api.IRequest, ctx: IContext) {
    const orgID = request.pathParams?.orgID;
    if (!orgID) return ApiResponse.parameterRequired("orgID");
    const { status = ReimbursementStatus.unpaid, targetdatetime: targetDateTime = "" } =
      request.queryParams ?? {};

    const userID = request.queryParams?.userid ?? request.queryParams?.userID;

    const forReport: boolean = Utils.asBool(request.queryParams?.forReport);
    ctx.logger.info(`Getting the requested reimbursement expenses for ${orgID} org...`, {
      userID,
      status,
      targetDateTime,
    });

    const expenses = forReport
      ? await Expenses.getReimbursementExpensesByOrgIDForReport(ctx, orgID)
      : await Expenses.getReimbursementExpensesByOrgID(ctx, {
          orgID,
          userID,
          status: status.split(",").map((x) => x.trim()),
          targetDateTime,
        });

    return ApiResponse.ok({
      data: expenses,
    });
  }

  // We use this method to get expenses for reports, send reminders
  static async getExpensesForExternalServices(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting the requested expenses...");
    const { orgID } = ctx.user;
    const {
      filter,
      offset,
      sortfield: sortField = DEFAULT_SORT_FIELD,
      sortorder: sortOrder = SortOrderType.ASC,
      status,
      statusoop: statusOOP,
      view,
    } = request?.queryParams ?? {};
    const params: GetExpensesPrivateParams = {
      orgID,
      view: view as SearchExpensesViewName | TravelInsightsViewName,
      limit: request.queryParams?.limit
        ? Number.parseInt(request.queryParams.limit)
        : DEFAULT_SIZE_LIMIT,
      offset,
      sort: `${sortField}|${sortOrder}`,
      filter,
      isOOP: request.queryParams?.isoop ? Utils.asBool(request.queryParams.isoop) : undefined,
      statusOOP,
      status,
      includeTransferStatus: Utils.asBool(
        request.queryParams?.includetransferstatus || request.queryParams?.includeTransferStatus,
      ),
    };

    const results =
      await RepositoryProvider.getInstance(ctx).getExpensesForExternalServices(params);
    const csvExportViewList = [
      SearchExpensesViewName.Report,
      SearchExpensesViewName.InsightsReport,
      ...Object.values(TravelInsightsViewName),
    ];
    if (params.view && csvExportViewList.includes(params.view)) {
      await Expenses.injectNames(ctx, { orgID, expenses: results });
    }
    const lastResponse = RepositoryProvider.getInstance(ctx).getRawLastResponseExpenses();
    return ApiResponse.formatPagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      false,
      results,
      lastResponse.offset,
      params.limit,
      lastResponse.totalCount,
      lastResponse.backOffset,
    );
  }

  static async getView(request: Api.IRequest, ctx: IContext) {
    try {
      const { orgID } = ctx.user;

      const { viewName } = (request.pathParams as { viewName: ViewName }) ?? {};
      if (_.isEmpty(viewName)) return ApiResponse.parameterRequired("viewName");

      const errors = Validators.SchemaValidator.validate(
        viewName,
        ctx.params!.OpenAPI.parameters.viewName.items,
      );
      if (errors.length !== 0) return ApiResponse.invalidRequest(errors[0].message);

      // See COR-4024
      if (!(ctx.user.hasRole(RoleCode.FM) || ctx.user.hasRole(RoleCode.CR))) {
        if (viewName.startsWith("fm-")) {
          throw ApiResponse.forbidden("This view requires FM permissions");
        } else if (!ctx.user.hasRole(RoleCode.insightsViewer)) {
          throw ApiResponse.forbidden("This view requires the insightsViewer permissions");
        }
      }

      const limit = request.queryParams?.limit
        ? Number.parseInt(request.queryParams.limit)
        : DEFAULT_SIZE_LIMIT;
      const { filter, offset, sort = "postedDateTime|desc", status } = request.queryParams ?? {};
      const flattenFields = Utils.asBool(
        request.queryParams?.flattenfields || request.queryParams?.flattenFields,
      );

      if (!validateSortAndOffsetValues(sort, offset)) {
        return ApiResponse.invalidRequest("Sort and offset values don't match types");
      }
      const returnOnlyIDs: boolean = Utils.asBool(request.queryParams?.returnonlyids);
      await LambdaApi.applyUserContext(request, ctx);

      const org = await Organizations.getOrganization(
        orgID,
        ctx,
        viewName !== ViewName.InsightsAll,
      );
      const expenses: IExpense[] = await RepositoryProvider.getInstance(ctx).getExpenseHubExpenses({
        view: viewName,
        offset,
        limit,
        returnOnlyIDs,
        sort,
        status,
        orgID,
        filter: filter && getQueryFilterByRole(filter, ctx),
        includeTransferStatus: !!org?.partnerFields?.dwolla,
        orgDwollaCustomerInfo: org?.partnerFields?.dwolla,
      });

      // Convert expenses to results
      // Group unsettled first, sorted by transaction date.

      let results = Expenses.groupExpenses(expenses);
      if (Expenses.bulkActionV2ToggleisEnabled(ctx)) {
        ctx.logger.verbose("Loading semaphores...");
        const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
        await semaphoreManager.loadSemaphores();
        results = Expenses.injectLockInfo(semaphoreManager, results);
      }

      if (returnOnlyIDs) {
        return ApiResponse.ok(results);
      }

      results = await Expenses.injectNames(ctx, { orgID, expenses: results });

      results = Expenses.mirrorMileageFields(results, ctx) as IExpense[];
      if (flattenFields) {
        await Expenses.flattenExpensesFields(results, ctx);
      }

      Expenses.injectBubbles(ctx, { org, expenses: results });
      const lastResponse = RepositoryProvider.getInstance(ctx).getRawLastResponseExpenses();
      return ApiResponse.formatPagedCollection(
        // @ts-expect-error TS2345
        request.requestURI,
        false,
        results,
        lastResponse.offset,
        DEFAULT_SIZE_LIMIT,
        lastResponse.totalCount,
        lastResponse.backOffset,
      );
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      throw error;
    }
  }

  /**
   * @deprecated
   */
  static searchExpenses() {
    return ApiResponse.notImplemented();
  }

  static async getTripsRelatedExpenses(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    if (!orgID) {
      throw new Error("No orgID specified on the calling user's profile.");
    }

    const body = request.requestBody;

    if (!body?.tripsIds) {
      return ApiResponse.invalidRequest("No trips ids are specified");
    }
    if (!!body?.tripsIds && !_.isArray(body.tripsIds)) {
      return ApiResponse.invalidRequest("Trips ids should be an array");
    }

    const expenses = await RepositoryProvider.getInstance(ctx).getExpensesByTripsIds(
      orgID,
      body.tripsIds,
    );

    return ApiResponse.ok(expenses);
  }

  static async getSpendByPivotType(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    try {
      const pivotType = _.get(request, "pathParams.pivotType");
      if (_.isEmpty(pivotType)) throw ApiResponse.parameterRequired("pivotType");

      const errors = Validators.SchemaValidator.validate(
        pivotType,
        // @ts-expect-error TS18048
        ctx.params.OpenAPI.parameters.pivotType.items,
      );
      // @ts-expect-error TS18048
      if (errors.length !== 0 && !pivotType.startsWith("customFields.")) {
        throw ApiResponse.invalidRequest(errors[0].message);
      }

      const filter = _.get(request, "queryParams.filter");
      const drillDownPath = _.get(request, "queryParams.drilldownpath");
      const response = await RepositoryProvider.getInstance(ctx).getSpendByPivotType(
        // @ts-expect-error TS2345
        filter,
        pivotType,
        orgID,
      );
      await PivotTypes.injectNames(ctx, { orgID, pivotType: pivotType!, spendData: response });

      if (_.isArray(response) && !_.isNil(drillDownPath)) {
        // https://centerid.atlassian.net/browse/CV3-9852 - transform response for AppSync
        response.forEach((item) => {
          item.key = item.ID;
          item.ID = `${drillDownPath}:${item.ID}`;
          item.avatarURI = pivotType === "employee" ? item.avatarBackgroundColor : item.avatarURI;
        });
      }

      ctx.logger.verbose(`received ${response.length} item(s)`, { items: _.take(response, 5) });
      return ApiResponse.ok(response);
    } catch (error) {
      return API.handleElasticException(error);
    }
  }

  static async getSummaryByPivotTypeItem(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    try {
      const pivotType = _.get(request, "pathParams.pivotType")!;
      const errors = Validators.SchemaValidator.validate(
        pivotType,
        // @ts-expect-error TS18048
        ctx.params.OpenAPI.parameters.pivotType.items,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

      if (_.isEmpty(pivotType)) {
        throw ApiResponse.parameterRequired("pivotType");
      }

      const itemID = _.get(request, "pathParams.itemID")!;
      if (_.isEmpty(itemID)) {
        throw ApiResponse.parameterRequired("itemID");
      }

      const filter = _.get(request, "queryParams.filter")!;
      const responseBody = await RepositoryProvider.getInstance(ctx).getSummaryByPivotTypeItem({
        filter,
        pivotType,
        itemID,
        orgID,
      });

      ctx.logger.verbose("Returning search results.");
      return ApiResponse.ok(responseBody);
    } catch (error) {
      return API.handleElasticException(error);
    }
  }

  static async getSpendKPI(request: Api.IRequest, ctx: IContext) {
    try {
      const {
        approvalstatus: approvalStatus,
        filter,
        prioritizerole: prioritizeRole,
      } = request.queryParams ?? {};
      const viewID = (request.queryParams?.viewid ||
        request.queryParams?.viewID) as SpendKPIViewType;

      // all status to include
      const statusSet = new Set<string>();
      // statuses to include in expense aggregate
      const statusFilters = filterGetPropertyArray(filter, "status");
      if (statusFilters) {
        for (const statusFilter of statusFilters) {
          if (statusFilter?.value) {
            for (const value of statusFilter.value.split(",")) {
              if (value) {
                statusSet.add(value);
              }
            }
          }
        }
      }
      // oop statuses to include in expense aggregate
      const statusOOPFilters = filterGetPropertyArray(filter, "statusOop");
      if (statusOOPFilters) {
        for (const statusFilter of statusOOPFilters || []) {
          if (statusFilter?.value) {
            for (const value of statusFilter.value.split(",")) {
              if (value) {
                statusSet.add(value);
              }
            }
          }
        }
      }
      // build should for the above status filters
      const uniqueStatuses = [...statusSet];
      const hasAdminAccess = AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM],
        permissions: [Permissions.expenses.read, Permissions.expenses.edit],
      });
      const isEA =
        (prioritizeRole === RoleCode.EA && (ctx.user.hasRole(RoleCode.EA) || hasAdminAccess)) ||
        (ctx.user.hasRole(RoleCode.EA) && hasAdminAccess === false);

      const org = await Organizations.getOrganization(ctx.user.orgID, ctx, true);

      const props: PropsSpenderKPI = {
        isEA,
        viewID,
        filter,
        prioritizeRole,
        approvalStatus,
        uniqueStatuses,
        statusOOPFilters,
        includeTransferStatus: !!org?.partnerFields?.dwolla,
      };
      const result = await RepositoryProvider.getInstance(ctx).getSpenderKPI(props);

      if (!result) {
        throw ApiResponse.serverError("no data");
      }

      if (!result?.responseBody) {
        throw ApiResponse.fromStatusCode(result.statusCode);
      }

      ctx.logger.verbose("Returning search results.");
      return ApiResponse.ok(result.responseBody);
    } catch (error) {
      return API.handleElasticException(error);
    }
  }

  static async createExpense(request: Api.IRequest, ctx: IContext) {
    const flattenFields = _.isEqual(
      _.get(request, "queryParams.flattenfields") || _.get(request, "queryParams.flattenFields"),
      "true",
    );

    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    await LambdaApi.applyUserContext(request, ctx);
    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    let body = request.requestBody;

    // Check isOOP expense
    // @ts-expect-error TS18048
    if (!ctx.params.IsUnitTest && !ctx.params.IsIntegrationTest) {
      const isOOP = _.get(body, "isOOP", true);
      if (!isOOP) {
        throw ApiResponse.invalidRequest("Allowed only OOP expenses");
      }
      _.set(body, "isOOP", isOOP);
    }

    if (
      body.dateTime && // @ts-expect-error TS2531
      Time.normalizeDate(body.dateTime) > Time.normalizeDate(Time.now())
    ) {
      throw ApiResponse.invalidRequest(`Date is in the future: ${body.dateTime}`);
    }

    if (body.isOOP) {
      // Supply default values for amount and dateTime if they were not supplied
      if (body.isMileage) {
        const merchantsArray = _.get(
          await Merchants.getMerchantByName(ctx, MILEAGE_MERCHANT_NAME),
          "items",
        );

        let foundMerchant: Pick<IMerchant, "ID" | "friendlyName" | "logoUri">;
        if (merchantsArray && merchantsArray.length !== 0) {
          foundMerchant = merchantsArray[0]!;
        } else {
          ctx.logger.warn("Can't find merchant with name Mileage!");
          foundMerchant = { friendlyName: MILEAGE_MERCHANT_NAME, ID: "unknown" };
        }

        body.amount = 0;
        body.isMileage = true;
        body.paymentType = PaymentType.Mileage;
        body.merchantID = foundMerchant.ID;
        body.merchantName = foundMerchant.friendlyName;
        body.merchantRawName = foundMerchant.friendlyName;
        body.logoUri = foundMerchant.logoUri;
        delete body.merchantCategoryCode;

        if (
          ctx.user.hasToggle("web.ui.mileage.gmaps") ||
          ctx.user.hasToggle("android.mileage.gmaps") ||
          ctx.user.hasToggle("ios.mileage.gmaps")
        ) {
          ctx.logger.verbose("Set distanceMode value...");
          body.fields = {
            mileage: {
              distanceMode: DistanceModeType.Calculated,
            },
          };
        }
      } else {
        const amount = body.fields?.forex?.originatingCurrency?.amountRaw ?? body.amount ?? 0;
        body.amount = amount;
        _.set(body, "fields.forex.originatingCurrency.amountRaw", amount);

        body.isMileage = false;
        body.paymentType = PaymentType.Reimbursable;
      }
      body.dateTime =
        moment.utc(body.dateTime).toISOString() || moment.utc(new Date()).toISOString();
      body.postedDateTime = body.dateTime;
      body.isTransactionSettled = true;

      // OOP Expenses shouldn't have splits. If the client sends us splits then just remove them.
      if ("splits" in body) {
        delete body.splits;
      }

      // If there is no merchantName, then add a dummy one for validation only
      if (!body.merchantName) {
        body = _.cloneDeep(body);
        body.merchantName = "nomine mercator";
      }
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PostExpenseRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    //Request must include either expenseTypeID or merchantCategoryCode.
    if (!(body.expenseTypeID || body.merchantCategoryCode || body.isOOP))
      throw ApiResponse.invalidRequest("You must provide expenseTypeID or merchantCategoryCode.");

    // for expenses created without an i2c event we need to self-populate the merchantRawName
    if (!request.requestBody.merchantRawName && request.requestBody.merchantName) {
      request.requestBody.merchantRawName = request.requestBody.merchantName;
    }
    if (request.requestBody.hasReceipts) {
      delete request.requestBody.hasReceipts;
    }
    const travelerID = _.get(request, "requestBody.fields.travel.travelerID");
    if (travelerID) {
      await Expenses.validateTraveler(travelerID, ctx);
    }
    const [initialExpense, policyForm, org] = await Expenses.createNewExpenseObject(ctx, {
      user: ctx.user,
      body: request.requestBody,
    });
    let expense = initialExpense;

    await Expenses.writeCreateEvent(expense, ctx);

    ctx.logger.verbose("Expense created.", { expense });

    Expenses.removeForexFields(expense, ctx);
    Expenses.removeTravelRelatedFields(expense, ctx);

    if (flattenFields) {
      await Expenses.flattenExpensesFields([expense], ctx);
    }

    await Expenses.injectReimbursementStatus([expense], ctx);
    Expenses.injectBubbles(ctx, {
      org,
      expenses: [expense],
    });

    expense = await Expenses.injectTravelerFullName(expense, ctx);
    expense = await Expenses.injectAvatarBackground(expense, ctx);

    return ApiResponse.ok({
      ...expense,
      policyForm,
    });
  }

  /*
		Supported query params:
			orgid (string) (CR only)
			personal (bool) (Any)
			status (enum) (Any)
	*/
  static async getMyExpenses(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting expenses for the calling user...");

    const { filter, offset, sort = "dateTime|desc", status } = request.queryParams ?? {};
    const isPersonal = Utils.asBool(request.queryParams?.personal);
    const expensesFor =
      request.queryParams?.expensesfor || request.queryParams?.expensesFor || null;
    const returnOnlyIDs: boolean = Utils.asBool(request.queryParams?.returnonlyids);
    const flattenFields = Utils.asBool(
      request.queryParams?.flattenfields || request.queryParams?.flattenFields,
    );

    let expensesForUsers: string[] = [];

    if (expensesFor && typeof expensesFor === "string") {
      const allowedDelegates = [
        ctx.user.ID,
        ...(ctx.user?.delegateOf?.map((item) => item.ID) || []),
      ];
      const parseQueryDelegates = expensesFor.split(",");
      expensesForUsers =
        _.uniq([
          ...(parseQueryDelegates || []).filter((item) => allowedDelegates?.includes(item)),
        ]) || [];
    }

    await LambdaApi.applyUserContext(request, ctx);

    // on getMyExpenses we don't want to apply costcenter constraints
    // users should be able to see all of their own expenses
    if (ctx.user.constraints?.expenses) {
      ctx.user.constraints.expenses.read = "unconstrained";
    }

    const { orgID, ID } = ctx.user;

    const limit: number = request.queryParams?.limit
      ? Number.parseInt(request.queryParams.limit)
      : DEFAULT_SIZE_LIMIT;
    const org = await Organizations.getOrganization(orgID, ctx, true);
    if (!validateSortAndOffsetValues(sort, offset))
      return ApiResponse.invalidRequest("Sort and offset values don't match types");

    let expenses: IExpense[] =
      (await RepositoryProvider.getInstance(ctx).getMyExpenses({
        orgID,
        userID: ID,
        limit,
        offset,
        status,
        isPersonal,
        expensesFor: expensesForUsers,
        returnOnlyIDs,
        includeTransferStatus: !!org?.partnerFields?.dwolla,
        sort,
        filter,
      })) || [];

    if (returnOnlyIDs) {
      return ApiResponse.ok(expenses);
    }

    expenses = await Expenses.injectNames(ctx, { orgID, expenses });
    expenses = Expenses.mirrorMileageFields(expenses, ctx) as IExpense[];

    if (flattenFields) {
      await Expenses.flattenExpensesFields(expenses, ctx);
    }

    Expenses.injectBubbles(ctx, {
      org,
      expenses,
    });

    const lastResponse = RepositoryProvider.getInstance(ctx).getRawLastResponseExpenses();
    return ApiResponse.formatPagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      false,
      expenses,
      lastResponse.offset,
      DEFAULT_SIZE_LIMIT,
      lastResponse.totalCount,
      lastResponse.backOffset,
    );
  }

  /**
   * updateExpenseInternal
   * @param request
   * @param ctx
   * @param getUpdatesFunc
   * @param immediate specify false for eventual consistency
   * @returns
   */
  static async updateExpenseInternal(
    ctx: IContext,
    {
      request,
      getUpdatesFunc,
      immediate = true,
    }: {
      getUpdatesFunc: GetExpenseUpdatesHandler;
      request: Api.IRequest;
      immediate?: boolean;
    },
  ) {
    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);
    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;

    //Make sure the expense exists.
    const expenseID = _.get(request, "pathParams.expenseID")!;
    let splitID = _.get(request, "pathParams.splitID");
    if (!splitID || splitID === "null" || splitID === "undefined") {
      ctx.logger.verbose(
        `No split ID provided in the path. Provided ${splitID}. Looking inside request body`,
      );
      splitID = body.ID || null;
    }
    if (splitID === expenseID) {
      ctx.logger.verbose(
        `Split ID is equal to expense ID ${expenseID}. Operating on parent expense`,
      );
      splitID = undefined;
    }
    const includePolicyForm = _.isEqual(
      _.get(request, "queryParams.includepolicyform", "false"),
      "true",
    );
    const suppressEvents = _.isEqual(_.get(request, "queryParams.suppressevents", "false"), "true");
    const layoutV2 = _.isEqual(_.get(request, "queryParams.layoutv2", "false"), "true");
    const flattenFields = _.isEqual(
      _.get(request, "queryParams.flattenfields") || _.get(request, "queryParams.flattenFields"),
      "true",
    );
    try {
      const { orgID, ID } = ctx.user;
      if (!orgID) throw new Error("No orgID specified on the calling user's profile.");
      const expense = await Expenses.getByID(ctx, {
        orgID,
        expenseID,
        skipInjection: false,
      });

      if (!expense) throw ApiResponse.notFound("Invalid expense ID.");

      if (!Expenses.isPermittedByConstrains(ctx, expense)) throw ApiResponse.forbidden();

      if (body?.purpose) {
        // try to create purpose for the owner of the expense
        // otherwise create it for the current logged user
        if (typeof body.purpose === "string") {
          body.purpose = body.purpose
            .trim()
            .replace(/(?<!\s)\n(?!\s)/g, " ")
            .replace(/(?<=\s)\n|\n(?=\s)|(?<=\s)\n(?=\s)/g, "");
        }
        const userIDForPurpose = expense.userID || ID;
        await BusinessPurpose.upsert(ctx, userIDForPurpose, body.purpose);
      }

      // TODO: Remove this when all mobile users are switched to the version with mileage support CV3-16809
      if (
        ctx.client?.userAgent?.isNative &&
        !ctx.user.hasToggle(`${ctx.client.userAgent.os?.name.toLowerCase()}.mileage.gmaps`) &&
        expense.isMileage &&
        expense.fields?.mileage?.distanceMode === DistanceModeType.Calculated &&
        (_.has(body?.fields?.mileage, "distance") ||
          _.has(body?.customFields, "distance") ||
          _.has(body, "hasReceipts") ||
          _.has(body, "receiptAffidavit"))
      ) {
        const errorMessage =
          ctx.client.userAgent.os?.name.toLowerCase() === "android"
            ? "This new feature is not yet available on Android and will be added in a future release."
            : "This field was created with a new version of the app. Upgrade to the latest version to edit this field.";
        throw ApiResponse.upgradeRequired(errorMessage);
      }

      let booking = expense?.fields?.travel?.booking;
      if (
        expense?.isOOP &&
        !_.isEmpty(booking) &&
        _.isUndefined(expense?.fields?.travel?.isBooking)
      ) {
        // @ts-expect-error TS18048
        expense.fields.travel.isBooking =
          expense?.fields?.travel?.booking?.type !== BookingType.none;
      }

      if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

      const prioritizeRole = _.get(request, "queryParams.prioritizerole", null) as RoleCode;
      const updatedExpense = await Expenses.update(ctx, {
        updateExpenseInput: {
          expense,
          includePolicyForm,
          splitID,
          suppressEvents,
          body,
          layoutV2,
          flattenFields,
        },
        getUpdatesFunc,
        immediate,
        prioritizeRole,
      });

      booking = updatedExpense?.body?.fields?.travel?.booking;
      if (updatedExpense?.body?.isOOP) {
        if (_.isEmpty(booking)) {
          if (
            (updatedExpense?.body?.merchant?.categoryCode || updatedExpense?.body?.merchant?.ID) &&
            (updatedExpense?.body?.fields?.forex?.originatingCurrency?.amountRaw ||
              updatedExpense?.body?.amount) &&
            updatedExpense?.body?.dateTime &&
            ctx.user.hasToggle("forms.travel.bookingMatching")
          ) {
            const data = {
              expenseID,
              mcc: updatedExpense?.body?.merchant?.categoryCode,
              amount:
                updatedExpense?.body?.fields?.forex?.billingCurrency?.amountRaw?.toString() ||
                updatedExpense?.body?.amount?.toString(),
              transactionDateTime: updatedExpense?.body?.dateTime,
              merchantID: updatedExpense?.body?.merchant?.ID,
              merchantName: updatedExpense?.body?.merchant?.name,
              logoUri: updatedExpense?.body?.merchant?.logoUri,
            } as IBookingRecord;

            const expenseBooking = await TravelDataUtils.createBooking(ctx, data, true).catch(
              (err) => {
                if (err?.body?.includes("Booking cannot be created automatically, invalid type")) {
                  ctx.logger.warn(`Booking for expense ${expenseID} was not created`, {
                    error: err,
                  });
                } else {
                  ctx.logger.error(`Booking for expense ${expenseID} was not created`, {
                    error: err,
                  });
                  throw new Error(err);
                }
              },
            );

            if (expenseBooking?.ID) {
              const response =
                await TravelDataEnrichment.getInstance().updateExpenseAfterCreateBooking(ctx, {
                  expense: { ...updatedExpense?.body, orgID },
                  expenseBooking,
                  expenseID,
                });

              if (response?.fields) {
                updatedExpense.body.fields = {
                  ...response?.fields,
                };
              }
            }
          }
        } else {
          const bodyRequest: IBookingPatch = {
            op: "add",
            path: "/transaction/",
            value: null,
          };

          if (
            body?.["fields.forex.originatingCurrency.amountRaw"] ||
            body?.amount ||
            body?.["fields.forex.originatingCurrency.name"]
          ) {
            bodyRequest.path += "amount";
            bodyRequest.value =
              updatedExpense?.body?.fields?.forex?.billingCurrency?.amountRaw || body?.amount;
          }
          if (body?.dateTime) {
            bodyRequest.path += "createdDateTime";
            bodyRequest.value = updatedExpense?.body?.dateTime;
          }
          if (body?.merchantID && updatedExpense?.body?.fields?.travel?.isBooking) {
            bodyRequest.path += "merchantID";
            bodyRequest.value = updatedExpense?.body?.merchant?.ID;
          }

          if (bodyRequest.value) {
            // @ts-expect-error TS18048
            updatedExpense.body.fields.travel.booking = await TravelDataUtils.updateBooking(ctx, {
              bookingID: booking?.ID,
              body: [bodyRequest],
            }).catch((err) => {
              throw err;
            });
          }
        }
      }

      if (updatedExpense?.body?.fields?.travel?.booking) {
        updatedExpense.body.hasTravelRelatedMerchant = isPossiblyTravel(
          updatedExpense?.body?.merchant?.categoryCode ?? "",
        );
      }

      updatedExpense.body = await Expenses.injectTravelerFullName(updatedExpense.body, ctx);

      return updatedExpense;
    } catch (error) {
      ctx.logger.error("Error on update expense: ", { error });
      // @ts-expect-error TS18046
      if (error.isApiResponse) throw error;
      if (isRetryableError(error) || isRetryableMongoError(error)) {
        ctx.params?.LambdaServiceRequest?.decrementRetryCount?.(request); // FIXME: not in the test suite LambdaServiceRequest
        return await API.updateExpenseInternal(ctx, {
          request,
          getUpdatesFunc,
          immediate,
        });
      }
      throw error;
    }
  }

  /**
   * private endpoint to be used from Open API - patch expense - called by PATCH /v3.0/{expenseID}/private
   * @param request
   * @param ctx
   * @returns
   */
  static async privatePatchExpense(request: Api.IRequest, ctx: IContext) {
    const immediate = false; // eventually consistent for perf reasons (this is part of user interaction)
    return await API.updateExpenseInternal(ctx, {
      request,
      getUpdatesFunc: async ({ expense, body }) => {
        // Support both JSON Patch format (array of operations) and direct object format
        // If body is an array, treat it as JSON Patch operations
        // If body is an object, treat it as a direct update request
        let data;
        if (Array.isArray(body)) {
          // this is a temporary solution, we'll have to implement proper patch at some point
          // we're translating json patch operations list to our usual update request body
          // to be able to use `updateExpenseInternal` method
          data = Expenses.convertPatchToUpdate(body);
        } else if (typeof body === "object" && body !== null) {
          // Direct object format - use it as-is
          data = body;
        } else {
          throw ApiResponse.invalidRequest(
            "Request body must be either a JSON Patch array or an update object",
          );
        }
        ctx.logger.verbose("Got expense update data", { body, data });
        return await Expenses.getUpdates(ctx, expense, data);
      },
      immediate,
    });
  }

  /**
   * updateExpense - called by PUT /v3.0/{expenseID}
   * @param request
   * @param ctx
   * @returnsx
   */
  static async updateExpense(request: Api.IRequest, ctx: IContext) {
    const immediate = false; // eventually consistent for perf reasons (this is part of user interaction)
    return await API.updateExpenseInternal(ctx, {
      request,
      getUpdatesFunc: async ({ expense, body }) => {
        return await Expenses.getUpdates(ctx, expense, body);
      },
      immediate,
    });
  }

  static async updateBooking(request: Api.IRequest, ctx: IContext) {
    const expenseID: string = _.get(request, "pathParams.expenseID")!;
    const bookingID: string | null = _.get(request, "queryParams.bookingid", null);

    if (!expenseID) {
      throw ApiResponse.invalidParameter("No expenseID specified.");
    }

    const { orgID, ID: userID, firstName: userFirstName, lastName: userLastName } = ctx.user;
    if (!orgID) {
      throw new Error("No orgID specified on the calling user's profile.");
    }

    const expense = await Expenses.getByID(ctx, {
      orgID,
      expenseID,
      skipInjection: false,
      injectBubble: true,
    });
    if (!expense) {
      throw new Error("Expense does not exist");
    }

    if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

    const booking = expense?.fields?.travel?.booking;
    if (!booking?.ID && !bookingID) {
      throw new Error("Expense does not have related booking");
    }

    const bookingIDToUpdate = bookingID || booking?.ID;

    const updatedBooking = await TravelDataUtils.updateBooking(ctx, {
      // @ts-expect-error TS2345
      bookingID: bookingIDToUpdate,
      body: request.requestBody,
      queryParams: { withevent: false },
    });

    const clonedExpense = structuredClone(expense);
    const event: Partial<IExpense> = {
      ID: clonedExpense.ID,
      userID,
      userFullName: `${userFirstName} ${userLastName}`,
      userFirstName,
      userLastName,
    };

    _.set(clonedExpense, "fields.travel.booking", updatedBooking);
    _.set(event, "fields.travel.booking", updatedBooking);

    const operation = request.requestBody.find((op) => op.path === "/type");

    if (
      !!operation &&
      operation?.value === BookingType.none &&
      updatedBooking.type === BookingType.none
    ) {
      _.set(clonedExpense, "fields.travel.isBooking", false);
      _.set(event, "fields.travel.isBooking", false);
    }

    delete clonedExpense.notReadyToSubmitReason;

    const form = await Forms.evaluateForm(ctx, {
      expenseBody: clonedExpense,
      skipValues: false,
      sections: true,
    });

    clonedExpense.notReadyToSubmitReason = form.notReadyToSubmitReasons
      ? form.notReadyToSubmitReasons.filter(Boolean).join(", ")
      : null;

    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID,
      eventType: "update",
      data: event,
      snapshot: clonedExpense,
    });

    //Create tmcpolicies event
    const hasPolicyToggle = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "tmc.policyViolation.spotnana",
      ctx,
    );

    if (hasPolicyToggle) {
      await EventStore.writeEvent(ctx, {
        orgID,
        entityType: "tmc",
        eventType: "policies",
        data: updatedBooking,
      });
    }

    return ApiResponse.ok({
      ID: clonedExpense.ID,
      booking: updatedBooking,
      form,
      bubbles: expense?.bubbles,
    });
  }

  static async updateExpenseApprover(request: Api.IRequest, ctx: IContext) {
    await Expenses.applyLegacyExpenseConstraints(ctx);

    const { orgID } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    const expenseID = _.get(request, "pathParams.expenseID")!;
    const costCenterID = _.get(request, "requestBody.costCenterID");
    const userID = _.get(request, "requestBody.userID");

    //We only allow cost center or user to be set. Not both.
    if (costCenterID && userID)
      throw ApiResponse.invalidRequest("Provide only one of costCenterID or userID, not both.");

    ctx.logger.verbose("Verifying expense exists...");
    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) throw ApiResponse.notFound("Expense not found.");

        if (!Expenses.isPermittedByConstrains(ctx, expense)) {
          throw ApiResponse.forbidden();
        }

        ctx.logger.verbose("Verifying status of expense...");
        if (!expense.isTransactionSettled)
          throw ApiResponse.invalidRequest(
            "The transaction for the expense must be settled first.",
          );

        let costCenter = null;
        if (costCenterID) {
          ctx.logger.verbose("Ensuring specified cost center exists and has approvers...");
          // @ts-expect-error TS2322
          costCenter = (await CostCenters.getByID(orgID, costCenterID, ctx)) as ICostCenter;
          if (!costCenter) throw ApiResponse.notFound("Invalid cost center");

          //TODO: Do we want the following check? Or can we assign the expense to the cost center
          //and then assign approvers, who will then see it?
          //
          // const approvers = _.get(costCenter, "approvers", []);
          // if (approvers.length === 0)
          // 	return done(ApiResponse.invalidRequest("Cost center does not have any approvers assigned to it."));
        }

        let approver: IUser | undefined;
        if (userID) {
          ctx.logger.verbose("Ensuring specified user exists and is an approver...");
          approver = await Users.getByID_private(userID, ctx);
          if (!approver) throw ApiResponse.notFound("User not found.");

          if (!_.includes(approver.roles, "EA"))
            throw ApiResponse.invalidRequest("User does not have the approver role.");
        }

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        await Expenses.writeSetApproverEvent(ctx, {
          orgID,
          expense,
          approver: approver!,
          costCenter: costCenter!,
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
    return ApiResponse.noContent();
  }

  static async getExpense(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);

    const { orgID, ID } = ctx.user;
    const expenseID = _.get(request, "pathParams.expenseID")!;
    const suppressEvents = _.isEqual(_.get(request, "queryParams.suppressevents", "false"), "true");
    const flattenFields = _.isEqual(
      _.get(request, "queryParams.flattenfields") || _.get(request, "queryParams.flattenFields"),
      "true",
    );

    if (!uuid.validate(expenseID)) {
      throw ApiResponse.notFound("cannot find expenseID with invalid uuid");
    }

    let expense: IExpense | null = null;
    await Utils.retry(
      async () => {
        ctx.logger.verbose(`Getting expense ${expenseID}...`);
        expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
          skipInjection: false,
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );

    if (!expense) {
      ctx.logger.verbose("Expense does not exist in the system.");
      throw ApiResponse.notFound();
    }

    // Note: get Expense is the most important operation in our system.
    // It is not the best idea to perform any long running external calls or to update expense here.
    // There might be a better asynchronous way to enrich expense with level 2 foreign currency data
    expense = Expenses.calculateAdditionalForeignExchange(expense, ctx);

    expense = Expenses.removePrivateProperties(expense, suppressEvents);
    Expenses.removeTravelRelatedFields(expense, ctx);

    const org = await Organizations.getOrganization(orgID, ctx, true);

    if (flattenFields) {
      await Expenses.flattenExpensesFields([expense], ctx);
    }

    await Expenses.injectReimbursementStatus([expense], ctx);
    Expenses.injectBubbles(ctx, {
      org,
      expenses: [expense],
    });

    expense = await Expenses.injectTravelerFullName(expense, ctx);
    expense = await Expenses.injectAvatarBackground(expense, ctx);

    if (ID === expense.userID) {
      ctx.logger.verbose("Expense exists and the user is the spender.");
      return ApiResponse.ok(expense);
    }

    //Create an array of cost center IDs to make subsequent lookups faster.
    const costCenterIDs = [];
    const hasDirectAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.expenses.read, Permissions.expenses.edit],
    });
    const hasEAAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.EA],
    });
    if (hasEAAccess) {
      const costCenters = await CostCenters.getForApprover(orgID, ID, ctx);
      costCenters.forEach((costCenter) => {
        // @ts-expect-error TS2345
        costCenterIDs.push(costCenter.ID);
      });
    }

    ctx.logger.verbose("Expense exists. Checking if user has permission to view it...");
    if (
      !Expenses.canApproveOrReject(ctx, {
        costCenterIDs,
        expense,
        user: ctx.user,
      }) &&
      !hasDirectAccess
    ) {
      ctx.logger.verbose("Expense exists but the user doesn't have permission to view it.");
      throw ApiResponse.notFound();
    }

    if (Expenses.bulkActionV2ToggleisEnabled(ctx)) {
      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      await semaphoreManager.loadSemaphores();
      const semaphore = semaphoreManager.findSemaphore(expense.ID);

      expense.lockInfo = {
        isLocked: semaphore ? true : false,
        // @ts-expect-error TS2322
        originatorId: semaphore ? semaphore.lockedByUserId : null,
      };
    }

    ctx.logger.verbose("Expense exists and the user has permission to view it.");

    return ApiResponse.ok(expense);
  }

  static async getExpense_private(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);

    //TODO: Do we really want cross org requests even for private endpoint?
    const orgID = _.get(request, "queryParams.orgid", ctx.user.orgID);
    const expenseID = _.get(request, "pathParams.expenseID")!;
    const skipInjection: boolean = _.isEqual(
      _.get(request, "queryParams.skipinjection", "false"),
      "true",
    );

    ctx.logger.verbose(`Getting expense ${expenseID}...`);
    let expense = await Expenses.getByID(ctx, {
      orgID,
      expenseID,
      skipInjection,
    });
    if (!expense) {
      ctx.logger.verbose("Expense does not exist in the system.");
      throw ApiResponse.notFound();
    }
    expense = Expenses.calculateAdditionalForeignExchange(expense, ctx);
    return ApiResponse.ok(expense);
  }

  static async deleteExpense(request: any, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);

    const unsubmittedStatusCodes = new Set(UNSUBMITTED_OOP_STATUSES);
    const hasAdminAccess = ctx.callerHasAdminAccess();
    const { orgID, ID, loginID } = ctx.user;
    const expenseID = _.get(request, "pathParams.expenseID") as string | undefined;
    if (!expenseID) {
      throw ApiResponse.invalidParameter("expenseID");
    }

    ctx.logger.verbose(`Getting expense ${expenseID}...`);
    return await Utils.retry(
      async (): Promise<IApiResponse> => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) throw ApiResponse.notFound();

        if (!Expenses.isPermittedByConstrains(ctx, expense)) {
          throw ApiResponse.forbidden();
        }

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        const ownUnsubmittedExpense =
          expense.userID === ID && expense.isOOP && unsubmittedStatusCodes.has(expense.status);
        if (hasAdminAccess || ownUnsubmittedExpense) {
          await Expenses.writeDeleteEvent({
            ctx,
            expense,
            note: `deleteExpense by user ${ID}, requestID ${ctx.requestID}`,
          });

          ctx.logger.verbose(`User "${loginID}" deleted expense ${expenseID}.`, {
            user: ctx.user,
          });
          return ApiResponse.noContent();
        } else {
          ctx.logger.verbose(`User "${loginID}" lacks permission to delete expense ${expenseID}.`, {
            user: ctx.user,
          });
          throw ApiResponse.forbidden();
        }
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }

  static async cleanUpPrivate(request: Api.IRequest, ctx: IContext) {
    const orgID = request?.pathParams?.orgID;
    if (!orgID) {
      return ApiResponse.invalidRequest("no orgID in pathParams");
    }
    if (_.isEmpty(ctx.user?.loginID)) {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }
    const note =
      request?.queryParams?.note ??
      `userAgent: ${ctx.client?.userAgent ? JSON.stringify(ctx.client.userAgent) : "unknown"}`;
    const expenseIDs = request?.queryParams?.expenseIDs?.split(",");
    return Expenses.cleanUp(ctx, { orgID, note, expenseIDs });
  }

  static async getSplit(request: Api.IRequest, ctx: IContext) {
    const response: IApiResponse = await API.getExpense(request, ctx);

    const splitID = _.get(request, "pathParams.splitID");
    const split = (response.body as any).splits?.find((s) => s.ID === splitID);

    if (!split) {
      ctx.logger.verbose("Expense does not contain split with provided ID.");
      throw ApiResponse.notFound();
    }

    return ApiResponse.ok(split);
  }

  static async createSplit(request: Api.IRequest, ctx: IContext) {
    return await API.updateExpenseInternal(ctx, {
      request,
      getUpdatesFunc: async ({ expense, body: split }) => {
        if (expense.parent) {
          throw ApiResponse.invalidRequest("A split cannot be split further.");
        }

        if (!expense.isTransactionSettled) {
          throw ApiResponse.invalidRequest("A pending expense cannot be split.");
        }

        const errors = Validators.SchemaValidator.validate(
          split,
          ctx.params?.OpenAPI.definitions.PutSplitRequest,
        );
        if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);
        const splitExpense = await Expenses.getSplitUpdates(ctx, expense, split);
        const updates: any = {
          splits: [...(expense.splits || []), splitExpense],
        };
        expense.splits = updates.splits;

        Expenses.extendUpdatesBasedOnSplits(expense, updates);

        return updates;
      },
    });
  }

  static async updateSplit(request: Api.IRequest, ctx: IContext) {
    return await API.updateExpenseInternal(ctx, {
      request,
      immediate: false,
      getUpdatesFunc: async ({ expense, splitID, body: split }) => {
        // validate update data
        const errors = Validators.SchemaValidator.validate(
          split,
          ctx.params?.OpenAPI.definitions.PutSplitRequest,
        );

        if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);
        if (!splitID) return await Expenses.getUpdates(ctx, expense, split);
        if (expense.parent) throw ApiResponse.invalidRequest("A split cannot be split further.");

        if (!expense.isTransactionSettled) {
          throw ApiResponse.invalidRequest("A pending expense cannot be split.");
        }

        split.ID = splitID;
        const splitExpense = await Expenses.getSplitUpdates(ctx, expense, split);
        const updates: any = {
          splits: (expense.splits || []).map((s) => (s.ID === splitID ? splitExpense : s)),
        };

        expense.splits = updates.splits;

        Expenses.extendUpdatesBasedOnSplits(expense, updates);

        return updates;
      },
    });
  }

  static async deleteSplit(request: Api.IRequest, ctx: IContext) {
    return await API.updateExpenseInternal(ctx, {
      request,
      getUpdatesFunc: ({ expense, splitID }) => {
        if (expense.parent) {
          throw ApiResponse.invalidRequest("A split cannot be split further.");
        }

        if (!expense.isTransactionSettled) {
          throw ApiResponse.invalidRequest("A pending expense cannot be split.");
        }

        const updates: any = {
          splits: (expense.splits || []).filter((split) => split.ID !== splitID),
        };

        if (updates.splits.length === (expense.splits || []).length) {
          throw ApiResponse.noContent();
        }

        expense.splits = updates.splits;

        Expenses.extendUpdatesBasedOnSplits(expense, updates);

        return updates;
      },
    });
  }

  static async createExpenseComments(request: Api.IRequest, ctx: IContext) {
    let delegate: IUser;
    // Store the User record of the delegate, if comment is done on behalf of the delegateOf
    if (request.queryParams && _.get(request, "queryParams.delegateof")) {
      delegate = _.cloneDeep(ctx.user);
    }

    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);

    const { orgID, ID, firstName, lastName } = ctx.user;

    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PostComment,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].stack);

    //Get the required values.
    const expenseID = _.get(request, "pathParams.expenseID")!;
    const comment = _.get(request, "requestBody.comment") as string;

    if (_.isNil(comment) || comment.trim().length === 0)
      throw ApiResponse.parameterRequired("comment");

    //Make sure we have a valid expense ID.
    ctx.logger.verbose("Validating the expense ID...");
    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) throw ApiResponse.notFound();

        //Make sure the user has permission to add a comment to this expense.
        if (ID === expense.userID) {
          ctx.logger.verbose("User is the spender who incurred the expense..");
        } else {
          const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);
          if (
            Expenses.canApproveOrReject(ctx, {
              costCenterIDs,
              expense,
              user: ctx.user,
            })
          ) {
            ctx.logger.verbose("User is an approver for the expense.");
          } else {
            ctx.logger.verbose("User does not have permission to update this expense.");
            throw ApiResponse.forbidden();
          }
        }

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        //Write the event to the database.
        const event = {
          ID: expenseID,
          comment,
          userID: ID,
          userFullName: `${firstName} ${lastName}`,
        };

        //Overwrite event.userFullName if delegate exists to the database, and if context
        if (!_.isEmpty(delegate)) {
          event.userFullName = `${delegate.firstName} ${delegate.lastName} (delegate of ${firstName} ${lastName})`;
        }

        ctx.logger.verbose("Adding comment to expense...");
        await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
          orgID,
          eventType: "addComment",
          data: event,
          snapshot: expense,
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );

    return ApiResponse.noContent();
  }

  static async updateExpenseStatus(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);

    const { orgID, ID, delegateOf, firstName, lastName } = ctx.user;
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    let shouldIncludeSplits = false;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PutExpenseStatusRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    //Get the required values.
    const expenseID = _.get(request, "pathParams.expenseID")!;
    let status = _.get(request, "requestBody.status");

    //Make sure we have a valid expense ID.
    ctx.logger.verbose("Validating the expense ID...");
    return await Utils.retry(
      async () => {
        let expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) {
          throw ApiResponse.invalidRequest("Invalid expense ID.");
        }

        const oldExpense = _.cloneDeep(expense);
        await Expenses.injectReimbursementStatus([expense], ctx);
        const reimbursementField = _.cloneDeep(expense.fields?.reimbursement);
        if (reimbursementField) {
          // @ts-expect-error TS18048
          expense.fields.reimbursement = _.cloneDeep(oldExpense.fields.reimbursement);
        }

        const eventsData: { eventData: any; eventType: string; timeStamp?: string }[] = [];

        //Make sure the sure can update the status as requested.
        ctx.logger.verbose(`Validating status ${status}...`);
        let eventType: string | null = null;
        let form: IExpenseForm | undefined = undefined;
        // @ts-expect-error TS2322
        let isOrgDirectPolicy: boolean = undefined;
        // @ts-expect-error TS2322
        const getIsDirectPolicy: () => Promise<boolean> = async () => {
          const isReimbursable = !!expense?.fields?.reimbursement?.isReimbursable;
          const hasToggle = ctx.user.hasToggle("expenses.reimbursement.direct");
          let result = false;
          if (expense?.isOOP && isReimbursable && hasToggle) {
            const expenseUser =
              ID === expense.userID ? ctx.user : await Users.getByID_private(expense.userID, ctx);

            if (expenseUser?.reimbursementPolicy !== UserReimbursementPolicies.Indirect) {
              const org = await Organizations.getOrganization(orgID, ctx);
              result = !!org.partnerFields?.dwolla?.isDirectReimbursable;
            }
            return result;
          }
        };
        if (status === "submitted") {
          const updates: Partial<IExpense> = { status };
          // CV3-17914 apply visibility rules and update expense before updating expense status
          if (expense.hasSplits) {
            if (expense.amount === 0) {
              throw ApiResponse.invalidRequest(
                "You can not submit split expense with amount equal 0",
              );
            }
            updates.splits = [] as ISplit[];
            for (const split of expense.splits) {
              const splitExpense = await Expenses.getSplitUpdates(ctx, expense, { ID: split.ID });
              updates.splits.push(splitExpense);
            }
          }
          if (expense.fields?.forex && expense.hasSplits) {
            Expenses.distributeForexOffsetAmountInSplits(ctx, {
              expense,
              updatedExpense: updates,
              splitID: null,
            });
          }

          // do not write event and snapshot to store immediately
          const [evaluatedExpense, evaluatedForm, eventData] = await Expenses.updateBasedOnForm(
            ctx,
            {
              orgID,
              expense,
              updates,
              storeChanges: false,
            },
          );
          expense = evaluatedExpense!;
          form = evaluatedForm!;

          // FIR-909: Block mileage expenses with $0 amount (calculation not completed yet).
          if (expense.isMileage && expense.amount === 0) {
            if (eventData) {
              await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
                orgID,
                eventType: "update",
                data: eventData,
                snapshot: expense,
                oldExpense,
              });
            }
            throw ApiResponse.invalidRequest(
              "Mileage expense cannot be submitted with $0 amount. Please ensure the distance calculation has completed before submitting.",
            );
          }

          // store the 'update' event and updated snapshot in memory to handle them later
          // it's needed in order to not invoke other services (e.g. policies service) to start handle events until we finish this request
          if (eventData) {
            eventsData.push({ eventType: "update", eventData, timeStamp: Time.now() });
          }

          const result: any = await ExpensePolicies.isReadyToSubmit(ctx, {
            expense,
            form,
            orgID,
          });

          if (result !== true) {
            if (eventData) {
              await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
                orgID,
                eventType: "update",
                data: eventData,
                snapshot: expense,
                oldExpense,
              });
            }
            throw ApiResponse.invalidRequest(result);
          }

          eventType = "submit";
          isOrgDirectPolicy = await getIsDirectPolicy();

          if (_.isEmpty(expense.splits) === false && expense.isTransactionSettled === true) {
            const splitsCheckResult = Expenses.checkSplitsIn(expense);
            if (splitsCheckResult !== null) {
              throw ApiResponse.invalidRequest(splitsCheckResult);
            }

            shouldIncludeSplits = true;
          }
        }

        if (status === "unsubmitted") {
          const isAllowed: boolean = API.isApprover(ctx.user); //FM || EA
          const isDelegateForExpenseUser = _(delegateOf).some((d) => d.ID == expense?.userID);
          if (isAllowed && expense.userID !== ID && !isDelegateForExpenseUser) {
            const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);
            if (
              Expenses.canApproveOrReject(ctx, {
                costCenterIDs,
                expense,
                user: ctx.user,
              })
            ) {
              throw ApiResponse.invalidRequest(
                "Caller should use 'PUT expenses/v3.0/{expenseID}/sendback' api to send back the expense.",
              );
            }
          }

          eventType = "update";

          // Make sure we clear timestamps for reject/approve events
          delete expense.rejectedDateTime;
          delete expense.approvedDateTime;

          if (expense.splits && expense.splits.length !== 0) {
            shouldIncludeSplits = true;
          }

          form = await Expenses.getForm(ctx, {
            orgID,
            expense,
          });
          const unsubmittedExpense = _.cloneDeep(expense);
          unsubmittedExpense.status = "unsubmitted";
          if (
            (await ExpensePolicies.isReadyToSubmit(ctx, {
              expense: unsubmittedExpense,
              form,
              orgID,
            })) === true &&
            Expenses.checkSplitsIn(unsubmittedExpense) === null
          ) {
            status = "readyToSubmit";
          }
          if (expense.status === "submitted" && expense.approvers?.length) {
            expense.approvers.forEach((approver) => {
              approver.status = "conditional";
            });
            delete expense.currentApprover;
          }
        }

        if (status === "approved") {
          if (!API.isApprover(ctx.user)) {
            ctx.logger.verbose("User is not an approver and cannot aprove an expense.");
            throw ApiResponse.forbidden();
          }

          //Make sure the calling user is allowed to approve or reject this expense.
          const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);
          if (
            !Expenses.canApproveOrReject(ctx, {
              costCenterIDs,
              expense,
              user: ctx.user,
            })
          ) {
            ctx.logger.verbose(
              "User is not designated as an approver for this expense and cannot approve it.",
            );
            throw ApiResponse.forbidden();
          }

          if (!expense.isTransactionSettled)
            throw ApiResponse.invalidRequest("A pending settlement expense cannot be approved.");

          eventType = "approve";

          // If the expense is marked for direct payment, verify the policy is still valid
          if (expense.fields?.reimbursement?.isOrgDirectPolicy === true) {
            isOrgDirectPolicy = await getIsDirectPolicy();
          }

          // Clear any timestamp related to past activity
          delete expense.rejectedDateTime;

          if (expense.splits && expense.splits.length !== 0) {
            shouldIncludeSplits = true;
          }
        }

        if (status === "rejected") {
          if (!API.isApprover(ctx.user)) {
            ctx.logger.verbose("User is not an approver and cannot reject an expense.");
            throw ApiResponse.forbidden();
          }

          //Make sure the calling user is allowed to approve or reject this expense.
          const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);
          if (
            !Expenses.canApproveOrReject(ctx, {
              costCenterIDs,
              expense,
              user: ctx.user,
            })
          ) {
            ctx.logger.verbose(
              "User is not designated as an approver for this expense and cannnot reject it.",
            );
            throw ApiResponse.forbidden();
          }

          if (expense.status === "unsubmitted")
            throw ApiResponse.invalidRequest("An unsubmitted expense cannot be rejected.");

          if (reimbursementField) {
            switch (reimbursementField.status) {
              case ReimbursementStatus.paidDirect:
              case ReimbursementStatus.paidIndirect:
                throw ApiResponse.invalidRequest(
                  "An expense that has been paid cannot be rejected",
                );
              case ReimbursementStatus.pendingPayment:
                throw ApiResponse.invalidRequest(
                  "An expense that is pending payment cannot be rejected",
                );
              default:
                // @ts-expect-error TS18048
                delete expense.fields.reimbursement.scheduledPaymentDateTime;
                break;
            }
          }
          eventType = "reject";

          // Clear any timestamp related to past activity
          delete expense.approvedDateTime;
        }

        if (status === "readyToPost") {
          if (expense.status !== "approved" && expense.status !== "rejected")
            throw ApiResponse.invalidRequest(
              "Expense status must be 'approved' or 'rejected' before changing status to 'readyToPost'.",
            );

          // log some stats to aid with metrics
          try {
            // validate receipt matching on expense lock
            await Receipts.reportReceiptMatchingStatus(ctx, expense);

            // validate expense recommendation on expense lock
            Expenses.reportExpenseRecommenderStatus(ctx, expense);
          } catch (e) {
            ctx.logger.warn("Receipt Matching Reporter/Expense Recommender logging Error", {
              error: e,
            });
          }

          eventType = "lock";
          expense.lockedDateTime = Time.now();
        }

        const userID = ID;
        const userFullName = `${firstName} ${lastName}`;

        const prioritizeRole = _.get(request, "queryParams.prioritizerole");
        const hasFMRole = AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.expenses.edit],
        });

        if (
          (prioritizeRole?.toUpperCase() === RoleCode.FM && !hasFMRole) ||
          (!_.isEmpty(prioritizeRole) && !ctx.user.hasRole(prioritizeRole as RoleCode))
        ) {
          throw ApiResponse.invalidRequest(`Unauthorized access for ${prioritizeRole}`);
        }

        const prioritizeFMRole = prioritizeRole === "FM";
        const prioritizeRoleExist = !_.isEmpty(prioritizeRole);
        const hasApprovers = expense.approvers && !!expense.approvers.length;

        // If the user is an FM or the partialAprovals toggle is not set, or there are no approvers in the approvers array then status change is definitive and is applied directly to the Expense
        const isDefinitive: boolean =
          ((!prioritizeRoleExist || prioritizeFMRole) && hasFMRole) ||
          !hasApprovers ||
          ctx.user.hasRole(RoleCode.CR);

        // If the status change is not a status in the approval flow then it is also applied directly to the Expense
        const isApprovalStatus: boolean = status === "approved";
        if (isDefinitive || !isApprovalStatus) {
          ctx.logger.verbose(`Expense status will be set to ${status}.`);

          //Write the event to the database.
          const eventData: Partial<IExpense> = {
            ID: expenseID,
            status,
            userID: ID,
            userFullName,
          };
          if (isOrgDirectPolicy !== undefined) {
            _.set(eventData, "fields.reimbursement.isOrgDirectPolicy", isOrgDirectPolicy);
            // @ts-expect-error TS18048
            expense.fields.reimbursement.isOrgDirectPolicy = isOrgDirectPolicy;
          }

          if (shouldIncludeSplits) {
            eventData.splits = expense.splits;
          }

          const pendingApprovers = (expense.approvers || []).filter((approver) =>
            ["pending", "conditional"].includes(approver.status),
          );
          if (isApprovalStatus && pendingApprovers.length) {
            pendingApprovers.forEach(
              (approver) => (approver.status = approver.userID == userID ? "approved" : "skipped"),
            );
            eventData.approvers = expense.approvers;
          }

          const isRejectedStatus: boolean = status === "rejected";
          if (isRejectedStatus && pendingApprovers.length) {
            pendingApprovers.forEach(
              (approver) => (approver.status = approver.userID == userID ? "rejected" : "skipped"),
            );
            eventData.approvers = expense.approvers;
          }
          // approvedBy contains info about FM who approved the expense and there is a prioritize FM role
          // rejectedBy contains info about FM who rejected the expense
          if (hasFMRole && prioritizeRole !== "EA") {
            ctx.logger.verbose(
              `${ID} ${isApprovalStatus ? "approved" : "denied"} expense from Expense Hub`,
            );
            if (isApprovalStatus) {
              eventData.approvedBy = {
                userID: ID,
                fullName: userFullName,
              };
              // @ts-expect-error TS2322
              eventData.rejectedBy = null;
            }
            if (isRejectedStatus) {
              eventData.rejectedBy = {
                userID: ID,
                fullName: userFullName,
              };
              // @ts-expect-error TS2322
              eventData.approvedBy = null;
            }
          }
          // @ts-expect-error TS2322
          eventsData.push({ eventType, eventData });
        } else {
          // If the status change is not definitive and it is a status in the approval flow then the status change is set in the approvers array
          const approvers: IApproverStatus[] = expense.approvers || [];
          const approver = approvers.find((a) => a.userID == userID);

          const userRequests = approvers.map((a) => {
            const r = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/{userID}", ctx);
            r.pathParams = { userID: a.userID };
            return r.send();
          });

          const users = await Promise.all(userRequests);
          const userIDsToSkipApproval = users.reduce((userIDs, user) => {
            if (user.archived) userIDs.push(user.ID);
            return userIDs;
          }, []);

          approvers.forEach((a) => {
            if (userIDsToSkipApproval.includes(a.userID)) {
              ctx.logger.verbose(
                `Expense approver status for ${a.userID} changed from ${a.status} to skipped.`,
              );
              a.status = "skipped";
              a.dateTime = Time.now();
            }
          });

          if (approver) {
            ctx.logger.verbose(
              `Expense approver status for ${userID} changed from ${approver.status} to ${status}.`,
            );
            approver.status = status;
            approver.dateTime = Time.now();
          }

          eventType = "update";
          const eventData: Partial<IExpense> = {
            ID: expenseID,
            approvers,
          };

          const pendingApprovers = (expense.approvers || []).filter((a) =>
            ["pending", "conditional"].includes(a.status),
          );

          // If it was a last approval in a chain, approve an expense
          if (isApprovalStatus && !pendingApprovers.length) {
            eventData.status = status;
            eventData.approvedDateTime = Time.now();
          }
          eventsData.push({ eventType, eventData });
        }

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        const newExpense = await Expenses.clearUnusedFields(ctx, {
          orgID,
          expense,
          form,
        });
        ctx.logger.verbose("New object after check custom fields", { newExpense });

        // "cleanup" is not a real state used to clear hidden custom fields. Don't generate events, don't update status on expense
        let updatedSnapshot = newExpense;
        if (status === "cleanup") {
          const [snapshot] = await RepositoryProvider.getInstance(ctx).writeEventsAndSnapshots({
            events: [],
            snapshots: [newExpense],
            oldExpenses: [oldExpense],
            skipRetry: true,
          });
          updatedSnapshot = snapshot!;
        } else {
          // create batch event which includes all events generated before
          if (!_.isEmpty(eventsData)) {
            // @ts-expect-error TS18048
            const eventStore = ctx.params.eventStoreClient;
            const events = eventsData.map(({ eventType: type, eventData, timeStamp }) =>
              eventStore.createEvent(type, orgID, eventData, timeStamp),
            );
            const [snapshot] = await RepositoryProvider.getInstance(ctx).writeEventsAndSnapshots({
              events,
              snapshots: [newExpense],
              oldExpenses: [oldExpense],
              skipRetry: true,
            });
            updatedSnapshot = snapshot!;
          }
        }

        return newExpense.approvers
          ? ApiResponse.ok({
              ID: newExpense.ID,
              approvers: updatedSnapshot.approvers,
              status: updatedSnapshot.status,
            })
          : ApiResponse.ok({
              ID: newExpense.ID,
              status: updatedSnapshot.status,
            });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }

  static async sendExpenseBack(request: Api.IRequest, ctx: IContext) {
    const orgID = _.get(ctx, "user.orgID");
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    let shouldIncludeSplits = false;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.SendBackRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    //Get the required values.
    const expenseID = _.get(request, "pathParams.expenseID")!;
    const comment = (_.get(body, "comment") as string) || "";

    await LambdaApi.applyUserContext(request, ctx);
    await Expenses.applyLegacyExpenseConstraints(ctx);

    //Make sure we have a valid expense ID.
    ctx.logger.verbose("Validating the expense ID...");
    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) {
          throw ApiResponse.invalidRequest("Invalid expense ID.");
        }

        if (!Expenses.isPermittedByConstrains(ctx, expense)) {
          throw ApiResponse.forbidden();
        }

        const oldExpense = _.cloneDeep(expense);

        await Expenses.injectReimbursementStatus([expense], ctx);
        const reimbursementField = _.cloneDeep(expense.fields?.reimbursement);
        if (reimbursementField) {
          // @ts-expect-error TS18048
          expense.fields.reimbursement = _.cloneDeep(oldExpense.fields.reimbursement);
        }

        const isAllowed: boolean = API.isApprover(ctx.user);
        if (
          !isAllowed &&
          (expense.userID == ctx.user.ID ||
            _(ctx.user.delegateOf).some((d) => d.ID == expense.userID))
        ) {
          if (expense.isTransactionSettled) {
            throw ApiResponse.invalidRequest(
              "A spender cannot take back an expense after it has settled.",
            );
          }
        } else {
          if (!isAllowed) {
            ctx.logger.warn("User is not an approver and cannot send an expense back.");
            throw ApiResponse.forbidden();
          }

          //Make sure the calling user is allowed to approve or reject this expense.
          const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ctx.user.ID, ctx);
          if (
            !Expenses.canApproveOrReject(ctx, {
              costCenterIDs,
              expense,
              user: ctx.user,
            })
          ) {
            ctx.logger.verbose(
              "User is not designated as an approver for this expense and cannot send it back.",
            );
            throw ApiResponse.forbidden();
          }
        }

        if (expense.status === "readyToPost")
          throw ApiResponse.invalidRequest(
            "A readyToPost expense cannot be sent back to the spender.",
          );

        if (expense.status === "unsubmitted")
          throw ApiResponse.invalidRequest("An unsubmitted expense cannot be unsubmit again.");

        if (reimbursementField) {
          switch (reimbursementField.status) {
            case "Paid - Direct":
            case "Paid - Indirect":
              throw ApiResponse.invalidRequest(
                "A paid expense cannot be sent back to the spender.",
              );
            case "Pending Payment":
              throw ApiResponse.invalidRequest(
                "A pending payment expense cannot be sent back to the spender.",
              );
            default:
              // @ts-expect-error TS18048
              delete expense.fields.reimbursement.scheduledPaymentDateTime;
              break;
          }
        }

        // Make sure we clear timestamps for reject/approve events
        delete expense.rejectedDateTime;
        delete expense.approvedDateTime;
        delete expense.submittedDateTime;
        delete expense.approvedBy;

        // @ts-expect-error TS2322
        expense.rejectedBy = null;

        if (expense.splits && expense.splits.length !== 0) {
          shouldIncludeSplits = true;
        }

        let sendBackEventData: ISendBackEventData;

        const addCommentEventData: IAddCommentEventData = {
          ID: expenseID,
          comment,
          userID: ctx.user.ID,
          userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
        } as IAddCommentEventData;

        const eventData: IBatchEventData = {
          batch: {
            addComment: addCommentEventData,
          },
          ID: expense.ID,
        } as {
          ID: string;
          batch: {
            addComment: IAddCommentEventData;
            sendBack?: ISendBackEventData;
            update?: ISendBackEventData;
          };
        };

        let status: ExpenseStatusType = "unsubmitted";

        const form = await Expenses.getForm(ctx, {
          orgID,
          expense,
        });
        const unsubmittedExpense = _.cloneDeep(expense);
        unsubmittedExpense.status = "unsubmitted";
        if (
          (await ExpensePolicies.isReadyToSubmit(ctx, {
            expense: unsubmittedExpense,
            form,
            orgID,
          })) === true &&
          Expenses.checkSplitsIn(unsubmittedExpense) === null
        ) {
          status = "readyToSubmit";
        }

        const userID = ctx.user.ID;
        const userFullName = `${ctx.user.firstName} ${ctx.user.lastName}`;

        // If the user is an FM or the partialAprovals toggle is not set, or there are no approvers in the approvers array then status change is definitive and is applied directly to the Expense
        const isDefinitive: boolean =
          ctx.callerHasAdminAccess() || !expense.approvers || expense.approvers.length == 0;

        // If the status change is not a status in the approval flow then it is also applied directly to the Expense
        // FIXME: status should never be "approved"
        const isApprovalStatus: boolean = (status as string) == "approved";

        // FIXME: isApprovalStatus seems to always be false
        if (isDefinitive || !isApprovalStatus) {
          ctx.logger.verbose(`Expense status will be set to ${status}.`);

          //Write the event to the database.
          sendBackEventData = {
            ID: expenseID,
            status,
            userID: ctx.user.ID,
            userFullName,
            message: comment,
            type: "manager",
          };

          if (shouldIncludeSplits) {
            sendBackEventData.splits = expense.splits;
          }

          const pendingApprovers = (expense.approvers || []).filter((approver) =>
            ["pending", "conditional"].includes(approver.status),
          );
          if (isApprovalStatus && pendingApprovers.length) {
            pendingApprovers.forEach((approver) => (approver.status = "skipped"));
            sendBackEventData.approvers = expense.approvers;
          }

          eventData.batch.sendBack = sendBackEventData;
        } else {
          // If the status change is not definitive and it is a status in the approval flow then the status change is set in the approvers array
          const approvers: IApproverStatus[] = expense.approvers || [];
          const approver: any = approvers.find((a) => a.userID == userID);
          if (approver) {
            ctx.logger.verbose(
              `Expense approver status for ${userID} changed from ${approver.status} to ${status}.`,
            );
            approver.status = status;
            approver.dateTime = new Date().toISOString();
          }

          sendBackEventData = {
            ID: expenseID,
            approvers,
            message: comment,
            type: "approver",
          } as ISendBackEventData;

          eventData.batch.sendBack = sendBackEventData;
        }

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        const newExpense = await Expenses.clearUnusedFields(ctx, {
          orgID,
          expense,
          form,
        });
        ctx.logger.verbose("New object after check custom fields", { newExpense });

        ctx.logger.verbose("Writing sendBack and addComment batch events.", { eventData });

        await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
          orgID,
          eventType: "batch",
          data: eventData,
          snapshot: newExpense,
          oldExpense,
        });
        await Emails.sendBackExpenseMail(ctx, expense, comment);
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );

    return ApiResponse.noContent();
  }

  static async unarchive(request: Api.IRequest, ctx: IContext) {
    const orgID = _.get(ctx, "user.orgID");
    if (!orgID) throw new Error("No orgID specified on the calling user's profile.");

    if (!ctx.callerHasAdminAccess()) {
      ctx.logger.verbose(
        "Expense can only be unarchived by a user with the the CR or expenses Admin role.",
      );
      throw ApiResponse.forbidden();
    }

    const expenseID = _.get(request, "pathParams.expenseID")!;

    await LambdaApi.applyUserContext(request, ctx);

    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) {
          throw ApiResponse.invalidRequest("Invalid expense ID.");
        }
        const oldExpense = _.cloneDeep(expense);

        if (expense.status !== "readyToPost")
          throw ApiResponse.invalidRequest(
            "Expense status must be 'readyToPost' before unarchiving.",
          );

        if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

        delete expense.lockedDateTime;

        const userFullName = `${ctx.user.firstName} ${ctx.user.lastName}`;

        const status = expense.rejectedDateTime ? "rejected" : "approved";
        const eventType = "unarchive";

        const eventData: Partial<IExpense> = {
          ID: expenseID,
          status,
          userID: ctx.user.ID,
          userFullName,
        };

        const newExpense = await Expenses.clearUnusedFields(ctx, {
          orgID,
          expense,
        });

        await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
          orgID,
          eventType,
          data: eventData,
          snapshot: newExpense,
          oldExpense,
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );

    return ApiResponse.noContent();
  }

  static async rebuildSnapshots(request: Api.IRequest, ctx: IContext) {
    if (!ctx.callerHasAdminAccess()) {
      ctx.logger.verbose(
        "Snapshots can only be rebuilt by a user with the the CR or expenses Admin role.",
      );
      throw ApiResponse.forbidden();
    }

    ctx.logger.verbose("Rebuilding all expense snapshots for the organization...");
    await Expenses.takeAllSnapshots(ctx.user.orgID, ctx);
    return ApiResponse.noContent();
  }

  static async removeStaleAuths_private(request: Api.IRequest, ctx: IContext) {
    // synthesize a user to allow us to write a delete event
    if (!ctx.user) {
      ctx.user = {
        ID: "event-triggered-service",
        toggles: [],
        roles: [RoleCode.CR],
      } as unknown as IUser;
    }
    if (["event-triggered-service", "synthetic-user-id"].includes(ctx.user.ID)) {
      ctx.user.hasToggle = (toggleName) => _.includes(ctx.user.toggles, toggleName);
    }

    const counts = await Expenses.removeStaleAuthorizedExpenses(
      [
        {
          daysOld: 2,
          amount: 100,
        },
        {
          daysOld: 9,
        },
      ],
      ctx,
    );
    return ApiResponse.ok(counts);
  }

  static async searchExpenses_private(request: Api.IRequest, ctx: IContext) {
    const orgID = _.get(request, "pathParams.orgID");
    if (!orgID) throw ApiResponse.invalidRequest("Org ID is required");

    const limit = Number(_.get(request, "queryParams.limit", DEFAULT_SIZE_LIMIT));
    if (!_.isFinite(limit)) {
      throw ApiResponse.invalidParameter("limit");
    }

    const dateRange = _.get(request, "queryParams.daterange");
    const status = _.get(request, "queryParams.status");
    const transactionID = _.get(request, "queryParams.transactionid");
    const expenseIDsOnly: boolean = Utils.asBool(
      _.get(request, "queryParams.expenseidsonly", "false"),
    );
    const filter: string = _.get(request, "queryParams.filter") || "";

    if (ctx.user.loginID === "jobs-service@centerid.com") {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }

    try {
      const expenses = await RepositoryProvider.getInstance(ctx).searchExpenses({
        orgID,
        limit,
        expenseIDsOnly,
        // @ts-expect-error TS2322
        dateRange,
        // @ts-expect-error TS2322
        status,
        // @ts-expect-error TS2322
        transactionID,
        filter,
      });
      return ApiResponse.ok(expenses);
    } catch (error) {
      return API.handleElasticException(error);
    }
  }

  static async getPolicyFormsOld(request: Api.IRequest, ctx: IContext) {
    let amount: any = null;
    const dateTime = _.get(request, "queryParams.datetime");
    const costCenterID = _.get(request, "queryParams.costcenterid");
    const expenseTypeID = _.get(request, "queryParams.expensetypeid");
    if (expenseTypeID) {
      amount = _.get(request, "queryParams.amount");
      if (!amount && amount !== 0)
        throw ApiResponse.invalidRequest(
          "You must provide a value for amount if you specify provide expensetypeid.",
        );
      if (!Number.isInteger(Number.parseFloat(amount)))
        throw ApiResponse.invalidRequest("Amount must be an integer.");
    }
    const isPersonal = _.get(request, "queryParams.personal");
    const hasReceipts = _.get(request, "queryParams.hasreceipts", false);
    const receiptAffidavit = _.get(request, "queryParams.receiptaffidavit", false);
    const receiptAffidavitNotes = _.get(request, "queryParams.receiptaffidavitnotes");
    const expenseID = _.get(request, "queryParams.expenseid")!;
    let hasSplits = _.get(request, "queryParams.splits", false);
    let isASplit = _.get(request, "queryParams.isasplit", false);
    const isMileage = _.isEqual(_.get(request, "queryParams.ismileage", "false"), "true");
    const distance = _.get(request, "queryParams.customfieldsdistance");

    let checkExpense: any;
    if (expenseID) {
      checkExpense = await Expenses.getByID(ctx, {
        orgID: ctx.user.orgID,
        expenseID,
      });
    }

    if (_.isEmpty(checkExpense)) {
      // Creating a fake expense with real provided params only to get a form
      // @ts-expect-error TS2367
      hasSplits = hasSplits === "true" || hasSplits === true;
      // @ts-expect-error TS2367
      isASplit = isASplit === "true" || isASplit === true;

      checkExpense = {
        amount,
        dateTime,
        costCenterID,
        expenseTypeID,
        // @ts-expect-error TS2367
        isPersonal: isPersonal === "true" || isPersonal === true,
        hasReceipts,
        receiptAffidavit: {
          receiptAffidavitAvailable: receiptAffidavit,
          receiptAffidavitNotes,
        },
        isASplit,
        hasSplits,
        isMileage,
        fields: {
          mileage: {
            distance,
          },
        },
        splits: hasSplits ? ["", ""] : [],
      };
    }

    const forms = await ExpensePolicies.getForms(ctx, checkExpense);

    // @ts-expect-error TS2345
    ExpenseForm.validatePolicyDefinedFieldType(checkExpense, forms[0]);
    // @ts-expect-error TS2345
    return ApiResponse.pagedCollection(request.requestURI, forms, 25, ctx);
  }

  static async getPolicyForms(request: Api.IRequest, ctx: IContext) {
    const expense = request.requestBody;
    ctx.logger.verbose("Getting policy form...", { queryParams: request.queryParams });
    const prioritizeRole = _.get(request, "queryParams.prioritizerole", null) as RoleCode;

    if (_.isEmpty(expense)) {
      throw ApiResponse.invalidRequest("Body should be valid expense.");
    }

    if (expense.expenseTypeID) {
      if (!expense.amount && expense.amount !== 0) {
        throw ApiResponse.invalidRequest(
          "You must provide a value for amount if expenseTypeID is in the request body.",
        );
      }
      if (!Number.isInteger(Number.parseFloat(expense.amount))) {
        throw ApiResponse.invalidRequest("Amount must be an integer.");
      }
    }

    await LambdaApi.applyUserContext(request, ctx);
    const forms = await ExpensePolicies.getForms(ctx, expense, prioritizeRole!);

    // @ts-expect-error TS2345
    ExpenseForm.validatePolicyDefinedFieldType(expense, forms[0]);
    // @ts-expect-error TS2345
    return ApiResponse.pagedCollection(request.requestURI, forms, 25, ctx);
  }

  static async createPolicy(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PostExpensePolicyRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].stack);

    const policy = _.cloneDeep(body);

    ctx.logger.verbose("Validating policy data...");
    const policyValidationResult = await ExpensePolicies.validatePolicyData(orgID, body, ctx);
    if (!_.isEmpty(policyValidationResult))
      throw ApiResponse.invalidRequest(
        `Invalid policy data in the request body. ${policyValidationResult}`,
      );

    ctx.logger.verbose("Saving policy to the database...");
    const policyID = await ExpensePolicies.createPolicy(orgID, policy, ctx);
    return ApiResponse.ok({ ID: policyID });
  }

  static async getPolicies(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    let policies: IExpensePolicy[] = [];
    // @ts-expect-error TS2769
    if (Object.keys(request.queryParams).filter((key) => key !== "orgid").length === 0) {
      ctx.logger.verbose("Retrieving all policies from database...");
      policies = (await ExpensePolicies.getAll(orgID, ctx)) as IExpensePolicy[];
    } else {
      const amount = _.get(request, "queryParams.amount");
      const dateTime = _.get(request, "queryParams.datetime");
      const expenseTypeID = _.get(request, "queryParams.expensetypeid");
      if (expenseTypeID) {
        // @ts-expect-error TS2367
        if (!amount && amount !== 0)
          throw ApiResponse.invalidRequest(
            "You must provide a value for amount if you specify provide expensetypeid.",
          );
        if (!Number.isInteger(Number.parseFloat(amount)))
          throw ApiResponse.invalidRequest("Amount must be an integer.");
      }
      const isPersonal = _.get(request, "queryParams.personal", false);
      const hasSplits = _.get(request, "queryParams.splits", false);
      const isASplit = _.get(request, "queryParams.isasplit", false);
      const receiptAffidavit = _.get(request, "queryParams.receiptaffidavit", false);
      const expenseID = _.get(request, "queryParams.expenseid");
      const receiptAffidavitNotes = _.get(request, "queryParams.receiptaffidavitnotes");

      ctx.logger.verbose("Looking for policy that matches the specified criteria...");

      const checkExpense = expenseID
        ? await Expenses.getByID(ctx, {
            orgID,
            expenseID,
          })
        : ({
            amount,
            dateTime,
            expenseTypeID,
            isPersonal,
            receiptAffidavit: {
              receiptAffidavitAvailable: receiptAffidavit,
              receiptAffidavitNotes,
            },
            parent: isASplit ? {} : undefined,
            splits: hasSplits ? ["", ""] : [],
          } as unknown as IExpense);
      if (!checkExpense) {
        throw ApiResponse.notFound();
      }

      const cache = {};
      policies = await ExpensePolicies.get(ctx, {
        orgID,
        expense: checkExpense,
        cache,
      });
    }

    if (policies.length === 0) {
      return ApiResponse.notFound("Policies were not found");
    }

    return ApiResponse.ok(policies);
  }

  static async getPolicy(request: any, ctx: IContext) {
    const { orgID } = ctx.user;
    const policyID = _.get(request, "pathParams.policyID");

    ctx.logger.verbose("Retrieving policy from database...");
    const policy = await ExpensePolicies.getByID(policyID, ctx);
    if (!policy) throw ApiResponse.notFound();

    // Make sure caller is in the same org or has CR role
    if (orgID != policy.orgID)
      throw ApiResponse.forbidden("Calling user must belong to the same org as policy.");
    return ApiResponse.ok(policy);
  }

  static async updatePolicy(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const policyID = _.get(request, "pathParams.policyID")!;

    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PutExpensePolicyRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].stack);

    ctx.logger.verbose(`Validating policy ID ${policyID}...`);
    const policy = await ExpensePolicies.getByID(policyID, ctx);
    if (!policy) throw ApiResponse.notFound();

    // Make sure caller is in the same org or has CR role
    if (orgID != policy.orgID)
      throw ApiResponse.forbidden("Calling user must belong to the same org as policy.");

    //TODO: If the policy is active, then prevent the update.
    if (policy.isActive)
      throw ApiResponse.invalidRequest("You cannot update a policy that is already active.");

    ctx.logger.verbose("Validating policy data...");
    const policyValidationResult = await ExpensePolicies.validatePolicyData(orgID, body, ctx);
    if (!_.isEmpty(policyValidationResult))
      throw ApiResponse.invalidRequest(
        `Invalid policy data in the request body. ${policyValidationResult}`,
      );

    ctx.logger.verbose("Writing policy document to the database...");
    await ExpensePolicies.updatePolicy(ctx, {
      orgID,
      policyID,
      policy: body,
    });

    return ApiResponse.noContent();
  }

  static async deletePolicy(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const policyID = _.get(request, "pathParams.policyID");

    ctx.logger.verbose("Validating the policy ID...");
    // @ts-expect-error TS2345
    const policy = await ExpensePolicies.getByID(policyID, ctx);
    if (!policy) return ApiResponse.noContent(); //Deleting a non-existent policy is a no-op.

    // Make sure caller is in the same org or has CR role
    if (orgID != policy.orgID)
      throw ApiResponse.forbidden("Calling user must belong to the same org as policy.");

    //if (policy.orgID !== orgID) return done(ApiResponse.forbidden());
    if (policy.isActive) throw ApiResponse.invalidRequest("You cannot delete an active policy.");

    // @ts-expect-error TS2345
    await ExpensePolicies.deletePolicy(policyID, ctx);
    return ApiResponse.noContent();
  }

  static async createPolicyMapping(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.PostExpensePolicyMappingRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].stack);

    const policyID = _.get(request, "requestBody.policyID");
    const expenseTypeID = _.get(request, "requestBody.expenseTypeID");
    const costCenterID = _.get(request, "requestBody.costCenterID");
    const groupID = _.get(request, "requestBody.groupID");
    const isPersonal = _.get(request, "requestBody.isPersonal", false);

    //Deep validate the inputs.
    ctx.logger.verbose(`Validating ${policyID} is a valid policy ID...`);
    const policy = await ExpensePolicies.getByID(policyID, ctx);
    if (!policy) throw ApiResponse.notFound();
    ctx.logger.verbose(`Policy is ${policy.name}`);

    //TODO: If the policy is active, then prevent the update.
    if (policy.isActive)
      throw ApiResponse.invalidRequest("You cannot update a policy that is already active.");

    if (expenseTypeID) {
      ctx.logger.verbose(`Validating ${body.expenseTypeID} is a valid expense type ID...`);
      const expenseType = await ExpenseTypes.getByID(orgID, body.expenseTypeID, ctx);
      if (!expenseType) throw ApiResponse.invalidRequest("Invalid expense type.");
      ctx.logger.verbose(`Expense type is ${expenseType.name}`);
    }

    if (costCenterID) {
      ctx.logger.verbose(`Validating ${body.costCenterID} is a valid cost center ID...`);
      const costCenter = await CostCenters.getByID(orgID, body.costCenterID, ctx);
      if (!costCenter) throw ApiResponse.invalidRequest("Invalid cost center.");
      ctx.logger.verbose(`Cost center is ${costCenter.name}`);
    }

    if (groupID) {
      ctx.logger.verbose(`Validating ${body.groupID} is a valid user group ID...`);

      //NOTE: To be completed once we have a user groups service.
    }

    ctx.logger.verbose("Checking if identical policy mapping already exists...");
    const allMappings = ExpensePolicies.getPolicyMappings(orgID, ctx);
    const match = _.find(allMappings, (mapping: any) => {
      let isSame = true;

      if (mapping.orgID !== orgID) isSame = false;
      if (mapping.policyID !== policyID) isSame = false;
      if (mapping.isPersonal !== isPersonal) isSame = false;
      if (mapping.expenseTypeID && mapping.expenseTypeID !== expenseTypeID) isSame = false;
      if (mapping.costCenterID && mapping.costCenterID !== costCenterID) isSame = false;
      if (mapping.groupID && mapping.groupID !== groupID) isSame = false;

      return isSame;
    });
    if (match) throw ApiResponse.invalidRequest("Mapping already exists.");

    const mapping = {
      ID: Utils.newID(),
      costCenterID,
      effectiveDateTime: Time.now(),
      expenseTypeID,
      groupID,
      isPersonal,
      orgID,
      policyID: policy.ID,
      policyName: policy.name,
    };

    await ExpensePolicies.mapPolicy(mapping, ctx);
    return ApiResponse.ok({ ID: mapping.ID });
  }

  static async getPolicyMappings(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    ctx.logger.verbose("Getting all policy mappings for the organization...");
    const mappings = await ExpensePolicies.getPolicyMappings(orgID, ctx);
    return ApiResponse.ok(mappings);
  }

  static async getPolicyMapping(request: Api.IRequest, ctx: IContext) {
    const mappingID = _.get(request, "pathParams.mappingID");
    // @ts-expect-error TS2345
    const map = await ExpensePolicies.getPolicyMapping(mappingID, ctx);
    if (map) {
      return ApiResponse.ok(map);
    } else {
      throw ApiResponse.notFound();
    }
  }

  static async deletePolicyMapping(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const mappingID = _.get(request, "pathParams.mappingID");

    // @ts-expect-error TS2345
    const mapping = await ExpensePolicies.getPolicyMapping(mappingID, ctx);
    if (!mapping) return ApiResponse.noContent();

    //If the mappingID is for a mapping in another org then reject the request.
    if (mapping.orgID !== orgID) {
      ctx.logger.verbose("Caller attempted to delete a policy mapping for another organization.");
      throw ApiResponse.forbidden();
    }

    // @ts-expect-error TS2345
    await ExpensePolicies.deletePolicyMap(mappingID, ctx);
    return ApiResponse.noContent();
  }

  static async executePolicy(request: Api.IRequest, ctx: IContext) {
    const { orgID, loginID } = ctx.user;

    const expenseID = _.get(request, "pathParams.expenseID")!;
    const needToClearCache = Utils.asBool(_.get(request, "queryParams.clearcache", "false"));

    // getting list of rule types to execute from query, e.g. "approval,mapping,flags"
    const ruleTypesToExecuteAsString = _.get(request, "queryParams.ruletypes");
    let ruleTypesToExecute: RuleType[];
    try {
      if (_.isString(ruleTypesToExecuteAsString) && !_.isEmpty(ruleTypesToExecuteAsString)) {
        const parsedRuleTypes = ruleTypesToExecuteAsString.split(",") as RuleType[];
        const availableTypes = Object.values(RuleType);
        // if at least one from specified types is invalid
        if (parsedRuleTypes.some((ruleType) => !availableTypes.includes(ruleType))) {
          // break handling the response
          return ApiResponse.invalidParameter("ruleTypes");
        }
        ruleTypesToExecute = parsedRuleTypes;
      }
    } catch {
      // break handling the response
      return ApiResponse.invalidParameter("ruleTypes");
    }

    if (loginID === "jobs-service@centerid.com") {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }

    // @ts-expect-error TS18048
    ctx.params.IsPolicyRun = true;

    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
          skipInjection: true,
        });

        if (!expense) {
          ctx.logger.verbose(`Could not find and an expense with ID ${expenseID} in org ${orgID}`);
          throw ApiResponse.notFound();
        }

        await ExpensePolicies.executePolicyRules(ctx, {
          orgID,
          expense,
          ruleTypesToExecute,
          needToClearCache: needToClearCache || false,
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );

    return ApiResponse.noContent();
  }

  /**
   * TODO: verify that this endpoint is NOT used anywhere and delete it.
   *       - https://github.com/touchstone-id/groot/blob/main/pkg/go/cloud/expense/batchgettype.go
   * @deprecated Expense Types are managed by forms service
   */
  static async getBatchOfExpenseTypes(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    ctx.logger.verbose(`getBatchOfExpenseTypes for orgID: ${orgID}`, { ctx });

    const paginatedResponse = _.isEqual(_.get(request, "queryParams.paginated", "false"), "true");
    const includingDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "false"), "true");
    const visibilityRuleIDs = _.get(request, "queryParams.ruleids");
    const showHidden = _.isEqual(_.get(request, "queryParams.showhidden", "true"), "true");
    const onlyCount = _.isEqual(_.get(request, "queryParams.count", "false"), "true");

    const expenseTypeIDs = request.requestBody;
    if (!expenseTypeIDs || expenseTypeIDs.length === 0) {
      return ApiResponse.invalidRequest(
        "The request body is missing an array of expense type IDs.",
      );
    }

    const params: ExpenseTypeRequestParams = {
      showDeleted: includingDeleted,
      visibilityRuleIDs,
      showHidden,
      includeGLCodes: true,
      sortByName: true,
    };

    const expenseTypes: any = await ExpenseTypes.getBatch(ctx, {
      orgID,
      expenseTypeIDs,
      params,
    });
    ctx.logger.verbose(`${expenseTypes.length} expense type(s) found.`);

    if (onlyCount) {
      return ApiResponse.ok({ count: expenseTypes.length });
    }

    if (paginatedResponse) {
      // @ts-expect-error TS2345
      return ApiResponse.pagedCollection(request.requestURI, expenseTypes, 25, ctx);
    }

    return ApiResponse.ok(expenseTypes);
  }

  /** @deprecated Expense types are managed by forms service */
  static async getExpenseTypes(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    ctx.logger.verbose(`getExpenseTypes for orgID: ${orgID}`, { ctx });

    const paginatedResponse = _.isEqual(_.get(request, "queryParams.paginated", "false"), "true");
    const includingDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "false"), "true");
    const visibilityRuleIDs = _.get(request, "queryParams.ruleids");
    const showHidden = _.isEqual(_.get(request, "queryParams.showhidden", "true"), "true");
    const onlyCount = _.isEqual(_.get(request, "queryParams.count", "false"), "true");
    const params: ExpenseTypeRequestParams = {
      showDeleted: includingDeleted,
      visibilityRuleIDs,
      showHidden,
      includeGLCodes: true,
      sortByName: true,
    };

    const expenseTypes: any = await ExpenseTypes.get(orgID, params, ctx);
    ctx.logger.verbose(`${expenseTypes.length} expense type(s) found.`);

    if (onlyCount) {
      return ApiResponse.ok({ count: expenseTypes.length });
    }

    if (paginatedResponse) {
      // @ts-expect-error TS2345
      return ApiResponse.pagedCollection(request.requestURI, expenseTypes, 25, ctx);
    }

    return ApiResponse.ok(expenseTypes);
  }

  static async getRecommendedExpenseTypes(request: Api.IRequest, ctx: IContext) {
    const mcc = _.get(request, "queryParams.mcc");
    const merchantName = _.get(request, "queryParams.merchantname");

    if (!(mcc || merchantName)) {
      throw ApiResponse.invalidRequest("Missing mcc or merchantname query parameter.");
    }

    const expenseTypes = await RepositoryProvider.getInstance(ctx).getExpenseTypeRecommender(
      mcc,
      merchantName,
    );

    return ApiResponse.ok(expenseTypes);
  }

  /** @deprecated Expense types are managed by forms service */
  static async getExpenseType(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const expenseType = await ExpenseTypes.getByID(orgID, request.pathParams!.expenseTypeID, ctx);
    if (expenseType) {
      return ApiResponse.ok(expenseType);
    } else {
      throw ApiResponse.notFound();
    }
  }

  static async createExpenseType(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    return await ExpenseTypes.saveExpenseTypesToES(ctx, body);
  }

  static async deleteExpenseType(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Removing expense type with ID", {
      expenseTypeID: request.pathParams?.expenseTypeID,
    });
    // @ts-expect-error TS18048
    return await ExpenseTypes.markETAsDeletedInES(ctx, request.pathParams.expenseTypeID);
  }

  static async updateExpenseType(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    // @ts-expect-error TS18048
    const { expenseTypeID } = request.pathParams;
    return await ExpenseTypes.updateExpenseTypesInES(ctx, body, expenseTypeID);
  }

  static async getAttendees(request: Api.IRequest, ctx: IContext) {
    //Get all expenses and count them by status.
    ctx.logger.verbose(`Getting all expenses for user ${ctx.user.ID}...`);
    // TODO: temporary query parameter to test
    const response = await RepositoryProvider.getInstance(ctx).getAttendees(
      ctx.user.orgID,
      ctx.user.ID,
    );
    return ApiResponse.ok(response);
  }

  static async getPurposes(request: Api.IRequest, ctx: IContext) {
    const returnObjects = _.isEqual(_.get(request, "queryParams.returnobjects", "false"), "true");
    const userID = _.get(request, "queryParams.userid", ctx.user.ID);

    const response = await BusinessPurpose.getItems(ctx, returnObjects, userID);

    return ApiResponse.ok(response);
  }

  static async removePurpose(request: Api.IRequest, ctx: IContext) {
    const userID = _.get(request, "queryParams.userid")!;
    const fieldID = _.get(request, "queryParams.fieldid")!;
    const listItemID = _.get(request, "queryParams.listitemid")!;

    try {
      const response = await BusinessPurpose.remove(ctx, { fieldID, listItemID, userID });
      return ApiResponse.ok(response);
    } catch (error) {
      if (
        // @ts-expect-error TS2339
        !_.isEmpty(error?.message) &&
        // @ts-expect-error TS18046
        _.isString(error.message) &&
        // @ts-expect-error TS18046
        error.message.includes("not found")
      ) {
        // @ts-expect-error TS18046
        throw ApiResponse.notFound(error.message);
      }
    }
  }

  static async getStatusCodes(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const response = (await RepositoryProvider.getInstance(ctx).getStatusCodes(orgID)) || [];

    return ApiResponse.ok(response);
  }

  static async getMyStatusCodes(request: Api.IRequest, ctx: IContext) {
    const { orgID, ID } = ctx.user;
    const response = (await RepositoryProvider.getInstance(ctx).getMyStatusCodes(orgID, ID)) || [];
    return ApiResponse.ok(response);
  }

  async createUserToggles(orgID, ctx: IContext): Promise<void> {
    ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    ctx.user.hasToggle = (toggleName: string): boolean => {
      return _.includes(ctx.user.toggles, toggleName);
    };
  }

  async onReceiveEventBusEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    let expense: IExpense | null = null;
    let expenses;

    try {
      ctx.logger.verbose(
        `${event.entityType}.${event.eventType} event received for org ID: ${event.key}`,
        { data: event.data },
      );

      // Plugging orgID and toggles into context
      const orgID = event.key;
      ctx.user.orgID = orgID;
      await this.createUserToggles(orgID, ctx);

      if (event.entityType === Expenses.EXPENSE_ENTITYTYPE) {
        const expenseID = event.data.ID;

        // When adding a new case in this switch statement, there are other potential changes that are required:
        // 1) add the case to the switch statement in ExpenseProjector.ts: project
        //      This will project the event in the snapshot.
        // 2) add SNS topic creation and permissions to cloudformation.json
        //      This will create the topic and subscribe to it so that SNS notifications are received.
        switch (event.eventType) {
          // @ts-expect-error TS7029
          case "create":
            // if 'isCreatedEvent' = true we should use index API to create expense in elasticsearch
            // @ts-expect-error TS18048
            ctx.params.isCreatedEvent = true;
          // fall through...
          case "addComment":
          case "addFlag":
          case "adjustAmount":
          case "batch":
          case "approve":
          case "lock":
          case "post":
          case "reject":
          case "removeFlag":
          case "sendBack":
          case "unarchive":
          case "setApprover":
          case "settle":
          case "submit":
          case "update": {
            // If immediate or tryAgain is true then the new snapshot is created for the event, we just need to get it.
            // Otherwise we need to take a new shapshot to run policy on.
            let lastEventTimeStamp: string;

            let source: string;
            await Utils.retry(
              async () => {
                await Utils.retry(
                  async () => {
                    expense = await RepositoryProvider.getInstance(ctx).get(expenseID);

                    // If lastEventTimeStamp is set then this is the second attempt to run Policy Rules
                    // If lastEventTimeStamp is not equal to expense.lastEventTimeStamp then another
                    // event triggered that change, so it too is attempting to run Policy Rules. Let's
                    // terminate here and let the other event's Policy Rules run do it for us.
                    if (
                      !expense ||
                      (lastEventTimeStamp && lastEventTimeStamp != expense.lastEventTimeStamp)
                    ) {
                      return;
                    }

                    // If the event is not immediate then take a snapshot.
                    // After a successful snapshot we will mark the event as immediate so we do not re-snapshot if we
                    // have to rerun the Policy Rules.
                    if (!Expenses.isEventImmediate(event)) {
                      const noopEvent: IDBEventItem = {
                        key: event.key,
                        timeStamp: event.timeStamp,
                        eventType: "noop",
                        data: {
                          ID: event.data.ID,
                        },
                      };
                      expenses = await ExpensesProjector.project([expense], [event], ctx);

                      const [e] = await RepositoryProvider.getInstance(ctx).writeEventsAndSnapshots(
                        {
                          events: [noopEvent],
                          snapshots: expenses,
                          skipRetry: true,
                        },
                      );
                      expense = e!;
                      event.immediate = Expenses.EXPENSE_ENTITYTYPE;
                    }
                  },
                  (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
                );

                // if this was a retryable error from executePolicyRules process, it should start again
                if (
                  !expense ||
                  (lastEventTimeStamp &&
                    lastEventTimeStamp != expense.lastEventTimeStamp &&
                    source !== "policyRun")
                ) {
                  return;
                }
                lastEventTimeStamp = expense.lastEventTimeStamp!;

                if (expense) {
                  //Once the expense is updated, run it through the workflow engine.
                  await ExpensePolicies.executePolicyRules(ctx, {
                    orgID,
                    expense,
                    ruleTypesToExecute: null,
                    skipRetry: true,
                  });
                }
              },
              (ex) => {
                source = "policyRun";
                return isRetryableError(ex) || isRetryableMongoError(ex);
              },
            );

            if (event.eventType === "sendBack" && event.data.splits) {
              for (const split of event.data.splits) {
                await Expenses.deleteSnapshot({ ctx, expenseID: split.ID, note: "sendBack" });
              }
            }

            break;
          }
          case "delete": {
            if (!Expenses.isEventImmediate(event)) {
              await Expenses.deleteSnapshot({ ctx, expenseID, note: "eventBus event: delete" });
            }
            break;
          }
          case "level2datamatched": {
            await Level2DataEnrichment.getInstance().onLevel2DataEvent(ctx, event);
            break;
          }
          default: {
            ctx.logger.warn(`Unhandled event bus event: ${event.entityType}.${event.eventType}`);
            break;
          }
        }
      } else if (event.entityType === "listitem" && event.eventType === "update") {
        const hasErpSyncUpdates = await ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: orgID ?? ctx.user.orgID },
          },
          "allow-sync-erp-updates-to-expenses",
        );

        if (hasErpSyncUpdates) {
          for (const listItem of event.data) {
            if (listItem.prevName && listItem.name !== listItem.prevName) {
              try {
                await RepositoryProvider.getInstance(ctx).updateCustomFieldValue(
                  {
                    ID: listItem.ID,
                    name: listItem.name,
                  },
                  orgID,
                );
              } catch (error) {
                ctx.logger.error(
                  `Error update expenses for list item ID = ${listItem.ID} ${event.entityType}.${event.eventType} for org ID: ${event.key}`,
                  { error },
                );
              }
            }
          }
        }
      } else if (event.entityType === "receipt") {
        const numberOfRetries = 3;
        await Receipts.processEvent(event, numberOfRetries, ctx);
      } else if (event.entityType === "booking") {
        await TravelDataEnrichment.getInstance().onBookingEvent(ctx, event);
      } else if (event.entityType === "reimbursement") {
        await ReimbursementEventHandler.getInstance().onStatusEvent(ctx, event);
      } else if (event.entityType === "user") {
        const userID: string | undefined = event.data?.ID;
        const firstName: string | undefined = event.data?.firstName;
        const lastName: string | undefined = event?.data?.lastName;

        if (!userID || (!firstName && !lastName)) {
          return;
        }

        ctx.logger.verbose(
          `Update user eventbus event ${event.entityType}.${event.eventType} for org ID: ${event.key}`,
          { data: event.data },
        );

        try {
          const user: IUser = await Users.getUserByID(ctx, userID);
          const fullName = `${firstName || user?.firstName} ${lastName || user?.lastName}`;
          await RepositoryProvider.getInstance(ctx).updateUserName({
            userID,
            orgID: event.key,
            firstName: firstName || user?.firstName,
            lastName: lastName || user?.lastName,
            fullName,
          });
        } catch (error) {
          ctx.logger.error(
            `Error update user eventbus event ${event.entityType}.${event.eventType} for org ID: ${event.key}`,
            { error },
          );
        }
      } else {
        ctx.logger.warn(
          `Received unexpected eventbus event ${event.entityType}.${event.eventType} for org ID: ${event.key}`,
          { eventData: event.data },
        );
      }
    } catch (err) {
      ctx.logger.error(`onReceiveEventBusEvent error: ${err as string}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      // @ts-expect-error TS18046
      if (err.stack.includes("MongoNetworkTimeoutError")) {
        // @ts-expect-error TS2454
        ctx.logger.error(`MongoNetworkTimeoutError for expenses expenseId = ${expense?.ID}`, {
          expenses,
        });
      }
      throw err;
    }
  }

  async invokeEventBusEvent(event: any, ctx: IContext): Promise<void> {
    const isRedirected = await Utils.redirectEvent(ctx, event);
    if (isRedirected) {
      // @ts-expect-error TS2322
      return null;
    }

    //Parse the message from the payload.
    const sns = event.Records[0].Sns;
    const messageID = sns.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;

    const message = _.isString(sns.Message) ? JSON.parse(sns.Message) : sns.Message;

    //
    //NOTE:
    //If the message has an entityType and eventType property, then we know it's an event bus event and
    //we should route it to the onEventBusEvent handler.
    //
    //If it's not an event bus event, then it's a normal SNS message from the card processor.
    //
    if (message.entityType && message.eventType) {
      ctx.logger.verbose("Event bus event received. Determining if we need to act on it.", {
        message,
      });
      await this.onReceiveEventBusEvent(message, ctx);
      return;
    }

    const topicArn = sns.TopicArn?.split(":")[5];
    if (!topicArn?.startsWith(`card-transaction-${ctx.env}`)) {
      throw new Error("unable to process i2cNotification - use card-transaction instead");
    }

    const transactionNotification = NotificationConverter.webhookToI2C(message, ctx);
    const transactionHandler = WebHooksTransactionHandler.getInstance();

    // Clone the notification and mask the password.
    const eventWithMaskedPassword = _.cloneDeep(transactionNotification);
    if (eventWithMaskedPassword && _.get(eventWithMaskedPassword, "Header.Password")) {
      _.set(eventWithMaskedPassword, "Header.Password", "********");
    }
    ctx.logger.verbose("Webhooks notification received. Determining if we need to act on it.", {
      eventWithMaskedPassword: eventWithMaskedPassword ?? "<NULL>",
    });

    if (transactionHandler.canIgnore(transactionNotification, ctx)) {
      return;
    }
    // Checked in canIgnore but typescript doesn't know this. Saves a lot of checks below.
    if (!transactionNotification) {
      return;
    }

    ctx.logger.verbose("Determining if this is intended for a user in this environment...");

    // @ts-expect-error TS18048
    const cardReferenceId = transactionNotification.Card.CardReferenceID;
    let card: ICard | undefined = undefined;
    try {
      ctx.logger.verbose(`Checking if card ${cardReferenceId} exists in this environment...`);

      // Specifically allowed to run without an org context
      ctx.user.orgID = "*";
      card = await Card.getByReferenceID(ctx, cardReferenceId);
      if (!card) {
        ctx.logger.verbose(
          // @ts-expect-error TS18048
          `ignoring user with non-recognized card ${transactionNotification.Card.CardReferenceID} (msg probably intended for another environment)`,
        );
        return;
      }

      ctx.user.orgID = card.orgID;
      const user = await Users.getByID_private(card.cardholderID, ctx);
      if (!user) {
        throw new Error(`User ${card.cardholderID} does not exist in this environment.`);
      }

      ctx.user = user;
      ctx.logger.verbose(
        `User exists and transaction is from a card in this environment. Login is ${ctx.user.loginID}.`,
      );
    } catch (err) {
      if (card && (err as IApiResponse).statusCode === 404) {
        ctx.logger.error(
          `The cardHolder "${card.cardholderID}" does not exist in this environment, but the card "${card.cardReferenceID}" does.`,
        );
        return;
      } else {
        ctx.logger.error("Unexpected error.", { error: err });
        Trace.exception(err, {
          extra: {
            orgID: card?.orgID ?? ctx.user.orgID,
            cardholderID: card?.cardholderID,
            cardReferenceID: card?.cardReferenceID,
          },
        });
        // Owerriding invokeEventBusEvent comes with responsibility (to only throw strings)
        throw JSON.stringify(err);
      }
    }

    await transactionHandler.handle(transactionNotification!, card, ctx);
  }

  static setQueryParamsToRequest = (
    request: Api.IRequest,
    params: Record<string, any>,
  ): Api.IRequest => {
    Object.entries(params).forEach(([key, value]) => {
      if (!_.isEmpty(value)) {
        _.set(request, ["queryParams", key.toLowerCase()], value);
      }
    });

    return request;
  };

  static async applyUserContext(request: Api.IRequest, ctx: IContext): Promise<IContext> {
    const delegateOfID = _.get(request, "queryParams.delegateof");

    if (delegateOfID) {
      if (ctx.user.ID === delegateOfID) {
        ctx.logger.verbose(`Context already switched to ${ctx.user.ID}`);
        return ctx;
      }

      if (!ctx.user.hasRole("expenseDelegate"))
        throw ApiResponse.forbidden("User does not have the expense delegate role.");

      // @ts-expect-error TS18048
      if (!ctx.user.delegateOf.some((x) => x.ID === delegateOfID))
        throw ApiResponse.forbidden("Current user is not a delegate of the specified user.");

      const delegateOf = await Users.getByID_private(delegateOfID, ctx);
      if (!delegateOf) throw ApiResponse.notFound("User not found.");

      if (!delegateOf.hasRole("SP")) throw ApiResponse.invalidRequest("User is not a spender.");

      ctx.logger.verbose(`Switching context from ${ctx.user.ID} to ${delegateOf.ID}`);
      ctx.user = delegateOf;
    }
    return ctx;
  }

  static PagedResponse(
    ctx: IContext,
    {
      request,
      expenses,
      suppressEvents = false,
    }: {
      expenses: IExpense[];
      request: Api.IRequest;
      suppressEvents?: boolean;
    },
  ) {
    // @ts-expect-error TS2345
    const pagedCollection: any = ApiResponse.pagedCollection(request.requestURI, expenses, 25, ctx);

    const results = [];

    _.forEach(pagedCollection.body.items, (expense: IExpense) => {
      const expenseForAPIResponse = Expenses.removePrivateProperties(expense, suppressEvents);
      // @ts-expect-error TS2345
      results.push(expenseForAPIResponse);
    });

    pagedCollection.body.items = results;
    return pagedCollection;
  }

  static async removeCustomField(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Remove custom field");

    const { orgID } = ctx.user;
    if (!orgID)
      throw ApiResponse.invalidRequest("No orgID specified on the calling user's profile.");

    if (!ctx.user.hasRole("CR")) {
      throw ApiResponse.forbidden(
        `Caller are not CR. Remove custom field for the orgID ${orgID} was not allowed`,
      );
    }

    const fieldProperty = _.get(request, "requestBody.fieldProperty", "");

    if (!fieldProperty) {
      ctx.logger.warn("Missing required parameter 'property'.", { fieldProperty });
      throw ApiResponse.parameterRequired("fieldProperty");
    }

    if (!fieldProperty.startsWith("customFields."))
      throw ApiResponse.invalidParameter("fieldProperty");

    const expenses = await RepositoryProvider.getInstance(ctx).getLastWeekExpensesByOrg(orgID);

    if (expenses.length) {
      const property = fieldProperty.replace("customFields.", "");
      for (const expense of expenses) {
        if (expense.customFields && property in expense.customFields) {
          await Expenses.removeCustomField(ctx, {
            expenseID: expense.ID,
            property,
            orgID,
          });
        }
      }
    }

    return ApiResponse.noContent();
  }

  static async getNextExpenseIDs(request: Api.IRequest, ctx: IContext) {
    const body: NextExpenseIDsRequestParams = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.GetNextExpenseIDsRequest,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const { orgID } = ctx.user;

    if (_.isEmpty(body.expenseID)) {
      ctx.logger.warn("Missing required parameter expenseID");
      throw ApiResponse.parameterRequired("expenseID");
    }

    const { pageName, searchParams, expenseID, limit } = body;

    const sort =
      pageName !== NextExpensesRequestPage.MyExpenses && !searchParams.sort
        ? "postedDateTime|desc"
        : (searchParams.sort ?? searchParams.sort);

    const offset = await RepositoryProvider.getInstance(ctx).getExpenseOffsetByID(
      expenseID,
      orgID,
      sort!,
    );
    // if there is no generated offset for current expense
    // possible it means that there is no expense at all
    // so there are no next expenses as well
    if (_.isEmpty(offset)) {
      return ApiResponse.ok([]);
    }

    _.set(request, "queryParams.offset", offset);
    _.set(request, "queryParams.limit", limit);
    _.set(request, "queryParams.returnonlyids", "true");
    _.unset(request, "requestBody");

    switch (pageName) {
      case NextExpensesRequestPage.ExpenseHub: {
        const { viewName, ...restParams } = searchParams;
        // add path param for getView middleware
        _.set(request, "pathParams.viewName", viewName);
        return await API.getView(API.setQueryParamsToRequest(request, restParams), ctx);
      }
      case NextExpensesRequestPage.MyApprovals: {
        return await API.getExpenses(API.setQueryParamsToRequest(request, searchParams), ctx);
      }
      case NextExpensesRequestPage.MyExpenses: {
        return await API.getMyExpenses(API.setQueryParamsToRequest(request, searchParams), ctx);
      }
    }
  }

  static async bookingCreate(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const { orgID } = ctx.user;
    if (!orgID) {
      return ApiResponse.invalidRequest("orgID was not defined");
    }

    const expenseID = _.get(request, "pathParams.expenseID");
    if (!expenseID) {
      return ApiResponse.invalidRequest("expenseID was not defined");
    }

    const expense = await Expenses.getByID(ctx, {
      orgID,
      expenseID,
      skipInjection: true,
    }).catch((err) => {
      ctx.logger.error(`expense ${expenseID} not found`, { err });
      return;
    });

    if (!expense) {
      return ApiResponse.notFound(`expense with expenseID ${expenseID} was not found`);
    }
    const spenderUserID = _.get(expense, "userID");

    if (Expenses.bulkActionV2ToggleisEnabled(ctx)) await Expenses.checkLock(expenseID, ctx);

    const bookingResponse = await TravelDataUtils.getBookings(ctx, {
      expenseID,
      spenderid: spenderUserID,
    });
    const booking = bookingResponse?.items[0];

    if (
      !_.isEmpty(booking) &&
      !(_.isEqual(booking?.type, BookingType.none) || _.isEqual(booking?.type, BookingType.misc))
    ) {
      throw ApiResponse.invalidRequest(`Booking for expense ${expenseID} already exists`);
    }

    let expenseBooking;

    if (
      !_.isEmpty(booking) &&
      (_.isEqual(booking?.type, BookingType.none) || _.isEqual(booking?.type, BookingType.misc))
    ) {
      const body: IBookingPatch[] = [
        {
          op: expense?.merchant?.ID ? "add" : "replace",
          path: expense?.merchant?.ID ? "/transaction/merchantID" : "/type",
          value: expense?.merchant?.ID || BookingType.none,
        },
      ];

      expenseBooking = await TravelDataUtils.updateBooking(ctx, {
        bookingID: booking?.ID,
        body,
        queryParams: {
          withevent: false,
        },
      }).catch((err) => {
        ctx.logger.error(`Booking for expense ${expenseID} was not updated`, { error: err });
        throw new Error(err);
      });
    } else {
      const body: any = {
        expenseID,
        spenderUserID,
      };

      if (expense?.merchant?.categoryCode) body.mcc = expense?.merchant?.categoryCode;
      if (expense?.fields?.forex?.originatingCurrency?.amountRaw || expense?.amount) {
        body.amount =
          expense?.fields?.forex?.originatingCurrency?.amountRaw?.toString() ||
          expense?.amount?.toString();
      }
      if (expense?.dateTime) body.transactionDateTime = expense?.dateTime;

      expenseBooking = await TravelDataUtils.createBooking(ctx, body).catch((err) => {
        ctx.logger.error(`Booking for expense ${expenseID} was not created`, { error: err });
        throw new Error(err);
      });
    }

    //UpdateExpense
    const response = await TravelDataEnrichment.getInstance().updateExpenseAfterCreateBooking(ctx, {
      expense,
      expenseBooking,
      expenseID,
    });

    return ApiResponse.ok(response);
  }

  static async createBulkActions(request: Api.IRequest, ctx: IContext) {
    return await BulkActionsAPI.createBulkActions(request, ctx);
  }

  static async getBulkActionsByID(request: Api.IRequest, ctx: IContext) {
    return await BulkActionsAPI.getBulkActionsByID(request, ctx);
  }

  static async deleteBulkActionsByID(request: Api.IRequest, ctx: IContext) {
    return await BulkActionsAPI.deleteBulkActionsByID(request, ctx);
  }
}
