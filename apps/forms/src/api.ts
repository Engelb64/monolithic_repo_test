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

import { performFilterAndSort } from "@core/api";
import { Expenses, Organizations, Policies, type ISearchListItemParams } from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IContext,
  type IPaginatedResponse,
} from "@core/common";
import { isRetryableError } from "@core/dynamodb";
import { ConditionOperator } from "@core/rule-builder";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { Actions } from "./Actions";
import { CIDElasticClient, DEFAULT_SIZE_LIMIT } from "./Elastic";
import { FormsEvaluation } from "./engine/FormsEvaluation";
import { Fields } from "./Fields";
import { Forms, type IEvaluatedForm, type IFormRecord } from "./Forms";
import { ImportProvider } from "./importCSV";
import { Utils as ImportCSVUtils } from "./importCSV/Utils";
import { ExportVisibilityRules } from "./importVisibilityRules";
import { Messages } from "./Messages";
import { Sections } from "./Sections";
import { CanBeUsedOnType, FormFieldItemType, standardItemsOrgID, Status } from "./Snapshots";
import { SNSHandler } from "./SNSHandler";
import { SNSPublisher } from "./SNSPublisher";
import { standardActions } from "./standard-items/standardActions";
import { standardFields } from "./standard-items/standardFields";
import { StandardItemsSync } from "./standardItemsSync";
import {
  FieldUIType,
  type IActionRecord,
  type IFieldEvaluation,
  type IFieldRecord,
  type IFormField,
  type ISectionRecord,
} from "./Types";
import { findExistingRule, StandardItems } from "./utils";

type IRequest = Api.IRequest;

const DELAY = 1000;
const JOBS_SERVICE_LOGIN_ID = "jobs-service@centerid.com";
const MAX_RESPONSE_SIZE = 6291556;
const MAX_RESPONSE_SIZE_80_PERC = Math.floor(MAX_RESPONSE_SIZE * 0.8);

enum OperationName {
  add = "add",
  replace = "replace",
}

type IGLCode = {
  ID: string;
  code: string;
  isDelete: boolean;
  name: string;
};

// TODO: Need to remove after migrate gl codes to elastic search
class GeneralLedger {
  static async getGLCodes(ctx: IContext): Promise<IGLCode[]> {
    ctx.logger.verbose("Getting GL codes");
    const request = Utils.getLambdaServiceRequest("generalledger", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { limit: "1000" }; // CV3-5253 we need them all
    const response: IPaginatedResponse<IGLCode> = await request.send();
    if (response) {
      if (response.pagination.next) {
        ctx.logger.warn(
          "Org with more than 1000 GL codes will not see fully populated ExpenseTypes",
        );
      }
      return response.items;
    } else {
      // @ts-expect-error TS2322
      return null;
    }
  }

  static async getGLCodeBy(glCodeID: string, orgID: string, ctx: IContext): Promise<string> {
    ctx.logger.verbose("Getting GL code by ID:", { glCodeID });
    const request = Utils.getLambdaServiceRequest(
      "generalledger",
      3,
      0,
      "GET",
      "/v3.0/{glAccountID}",
      ctx,
    );
    request.pathParams = { glAccountID: glCodeID };
    const glAccount: { code: string; name: string } = await request.send();

    // @ts-expect-error TS2322
    return glAccount && !_.isEmpty(glAccount) ? glAccount.code : null;
  }
}

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);
    this.checkOrg = true;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0/fields", API.getFields.bind(this));
    this.on("GET", "/v3.0/fields/{fieldID}", API.getFieldByID.bind(this));
    this.on("POST", "/v3.0/fields", API.createField.bind(this));
    this.on("PUT", "/v3.0/fields/{fieldID}", API.updateField.bind(this));
    this.on("DELETE", "/v3.0/fields/{fieldID}", API.deleteField.bind(this));

    //Custom fields
    this.on("DELETE", "/v3.0/customfields/{fieldID}", API.hardDeleteCustomField.bind(this));

    // Visibility rules
    this.on(
      "POST",
      "/v3.0/fields/{fieldID}/visibilityRules",
      API.addOrReplaceFieldVisibilityRule.bind(this),
    );
    this.on(
      "PUT",
      "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}",
      API.updateFieldVisibilityRule.bind(this),
    );
    this.on(
      "DELETE",
      "/v3.0/fields/{fieldID}/visibilityRules",
      API.clearVisibilityRulesForListItems.bind(this),
    );
    this.on(
      "DELETE",
      "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}",
      API.deleteFieldVisibilityRule.bind(this),
    );

    // List items
    this.on("GET", "/v3.0/fields/{fieldID}/values", API.getListItemsByFieldID.bind(this));
    this.on("POST", "/v3.0/fields/{fieldID}/values/list", API.getListItemsListByFieldID.bind(this));
    this.on("GET", "/v3.0/fields/{fieldID}/values/{listItemID}", API.getListItemByID.bind(this));
    this.on("PUT", "/v3.0/fields/{fieldID}/values/{listItemID}", API.updateListItem.bind(this));
    this.on(
      "DELETE",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      API.deleteListItemByID.bind(this),
    );
    this.on("POST", "/v3.0/fields/{fieldID}/values", API.addListItems.bind(this));
    this.on("POST", "/v3.0/fields/{fieldID}/values/private", API.addListItemsPrivate.bind(this));
    this.on("PUT", "/v3.0/fields/{fieldID}/values/status", API.updateListItemsStatus.bind(this));
    this.on("PUT", "/v3.0/fields/{fieldID}/values", API.editListItems.bind(this));
    this.on("GET", "/v3.0/values/{listItemID}", API.getListItemByItemID.bind(this));
    this.on("GET", "/v3.0/values", API.getListItemsByProperty.bind(this));
    this.on("POST", "/v3.0/values/search", API.searchListItems.bind(this));
    this.on("GET", "/v3.0/fields/{fieldID}/values/uploaduri", API.getListItemsFileURI.bind(this));
    this.on("GET", "/v3.0/fields/values/verifyfile", API.verifyListItemsFileURI.bind(this));
    this.on("PUT", "/v3.0/fields/{fieldID}/values/importlistitems", API.importListItems.bind(this));
    this.on("GET", "/v3.0/fields/{fieldID}/values/export", API.exportListItems.bind(this));
    // get

    this.on("GET", "/v3.0", API.getForms.bind(this));
    this.on("GET", "/v3.0/{formID}", API.getFormByID.bind(this));
    this.on("POST", "/v3.0", API.createForm.bind(this));
    this.on("PUT", "/v3.0/{formID}", API.updateForm.bind(this));
    this.on("DELETE", "/v3.0/{formID}", API.deleteForm.bind(this));

    this.on("PUT", "/v3.0/{formID}/status", API.activateDraftForm.bind(this));
    this.on("PUT", "/v3.0/{formID}/order", API.updateOrderFields.bind(this));

    this.on("POST", "/v3.0/{formID}/fields", API.addFormField.bind(this));
    this.on("POST", "/v3.0/{formID}/fieldsBulk", API.bulkAddFormFields.bind(this));
    this.on("PUT", "/v3.0/{formID}/fields/{fieldID}", API.updateFormField.bind(this));
    this.on("DELETE", "/v3.0/{formID}/fields/{fieldID}", API.deleteFormField.bind(this));
    // evaluation
    this.on("POST", "/v3.0/expense/evaluation", API.evaluateForm.bind(this));

    //TODO: will be replace with /v3.0/values/search
    this.on("POST", "/v3.0/ruleitems/evaluation", API.evaluateRuleItems.bind(this));

    // field rules
    this.on("POST", "/v3.0/{formID}/fields/{fieldID}/rules", API.addFormFieldRule.bind(this));
    this.on(
      "PUT",
      "/v3.0/{formID}/fields/{fieldID}/rules/{ruleID}",
      API.updateFormFieldRule.bind(this),
    );
    this.on(
      "DELETE",
      "/v3.0/{formID}/fields/{fieldID}/rules/{ruleID}",
      API.deleteFormFieldRule.bind(this),
    );
    this.on(
      "PUT",
      "/v3.0/{formID}/fields/{fieldID}/rules/order",
      API.updateFieldRulesOrder.bind(this),
    );

    this.on(
      "PATCH",
      "/v3.0/{formID}/fields/{fieldID}/decorations",
      API.updateFieldDecorations.bind(this),
    );

    // export forms
    this.on("GET", "/v3.0/exportforms", API.getExportForms.bind(this));
    this.on("GET", "/v3.0/exportforms/{formID}", API.getFormByID.bind(this));

    // sections
    this.on("GET", "/v3.0/sections", API.getSections.bind(this));
    this.on("PUT", "/v3.0/sections/{sectionID}", API.updateSection.bind(this));
    this.on("DELETE", "/v3.0/sections/{sectionID}", API.deleteSection.bind(this));
    this.on(
      "PUT",
      "/v3.0/sections/{sectionID}/fields/{fieldID}",
      API.updateSectionField.bind(this),
    );

    // action
    this.on("POST", "/v3.0/actions/{actionID}", API.runAction.bind(this));
    this.on("GET", "/v3.0/actions/{actionID}", API.getActionByID.bind(this));
    this.on("PUT", "/v3.0/actions/{actionID}", API.updateAction.bind(this));
    this.on("POST", "/v3.0/actions", API.createAction.bind(this));
    this.on("GET", "/v3.0/actions", API.getActions.bind(this));

    // standard items sync
    this.on(
      "POST",
      "/v3.0/sync-standard-sections-forms",
      StandardItemsSync.getAndSyncStandardSectionsForms.bind(this),
    );

    //private endpoints
    this.on("GET", "/v3.0/standard-fields/private", API.getStandardFields.bind(this));
    this.on("GET", "/v3.0/standard-actions/private", API.getStandardActions.bind(this));
    this.on("POST", "/v3.0/utils/standard-items/private", API.syncStandardItems.bind(this));
  }

  // eslint-disable-next-line max-params
  protected onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    orgID: string,
    ctx: IContext,
  ): Promise<ApiResponse | void> {
    return SNSHandler.handle(data, `${entityType}:${eventType}`, ctx);
  }

  //region Fields Endpoints
  static async getFields(request: IRequest, ctx: IContext) {
    const showDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "true"), "true");
    const insertListItems = _.isEqual(
      _.get(request, "queryParams.insertlistitems", "false"),
      "true",
    );
    const sort = _.get(request, "queryParams.sort", "name[asc]");
    const filter = _.get(request, "queryParams.filter");
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const returnUpdatedVisibilityRuleFields = _.isEqual(
      _.get(request, "queryParams.returnupdatedvisibilityrulefields", "false"),
      "true",
    );
    const insertBusinessPurposeItemsForUserID = _.get(
      request,
      "queryParams.insertbusinesspurposeitemsforuserid",
    ) as string | undefined;
    const paginatedResponse = _.isEqual(_.get(request, "queryParams.paginated", "false"), "true");
    let { orgID } = ctx.user;
    if (ctx.user.hasRole(RoleCode.CR)) {
      orgID = _.get(request, "queryParams.orgid") || orgID;
    }

    let fields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted,
      insertListItems,
      showCenterManagedFields,
      insertVisibilityRules:
        returnUpdatedVisibilityRuleFields || insertBusinessPurposeItemsForUserID ? true : false,
    });

    if (returnUpdatedVisibilityRuleFields) {
      for (const field of fields) {
        const visibilityRuleFields = new Set<string>(field.visibilityRuleFields || []);
        field.visibilityRules?.forEach((fieldEval) => {
          fieldEval?.conditions?.forEach(({ property }) => {
            if (property) visibilityRuleFields.add(property);
          });
        });
        field.visibilityRuleFields = [...visibilityRuleFields];
      }
    }
    if (insertBusinessPurposeItemsForUserID && _.isString(insertBusinessPurposeItemsForUserID)) {
      for (const field of fields) {
        // Only process fields that have visibility rules
        if (!field?.visibilityRules || field.visibilityRules.length === 0) {
          continue;
        }

        const userRulesIDs = field.visibilityRules
          .filter(
            (rule) =>
              rule.conditions &&
              Array.isArray(rule.conditions) &&
              rule.conditions.length > 0 &&
              rule.conditions[0]?.property === "userID" &&
              rule.conditions[0].value === insertBusinessPurposeItemsForUserID &&
              rule.conditions[0].operator === ConditionOperator.EQ,
          )
          .map((rule) => rule.ID);

        if (userRulesIDs.length > 0) {
          const response = await Fields.getListItemsByField({
            orgID,
            field,
            limit: 1000,
            offset: "",
            contains: "",
            showdeleted: false,
            showHidden: false,
            visibilityRuleIDs: userRulesIDs,
            ctx,
          });

          field.values = response.items;
        }
      }
    }

    for (const field of fields) {
      // List of visibility rules can be too large to send over network
      delete field.visibilityRules;
    }

    fields = performFilterAndSort({ filterValue: filter, sortValue: sort, items: fields, ctx });

    if (paginatedResponse) {
      return ApiResponse.pagedCollection(
        // @ts-expect-error TS2345
        request.requestURI,
        Fields.convertRecordsToAnApiObject(fields),
        25,
        ctx,
      );
    }

    return ApiResponse.ok(Fields.convertRecordsToAnApiObject(fields));
  }

  static async addListItems(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldAddListItemsValues,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    const hasDuplicates = Fields.hasDuplicatesInList(body.values);

    if (hasDuplicates) {
      throw ApiResponse.invalidRequest("List items duplicated.");
    }

    const glAccountIDs = body.values.filter((item) => _.has(item, "glCodeID"));
    if (glAccountIDs.length) {
      // TODO: need to update after migration GL accounts to ES
      ctx.logger.verbose("Validate gl account IDs");
      let glCodes = null;
      try {
        // @ts-expect-error TS2322
        glCodes = await GeneralLedger.getGLCodes(ctx);
      } catch (err) {
        ctx.logger.error("Error on getting GL codes", { error: err });
      }

      // @ts-expect-error TS2339
      if (glCodes === null || glCodes.length === 0) {
        throw ApiResponse.notFound(
          `Could not find GL ${
            glAccountIDs.length > 1 ? "accounts" : "account"
          } with ID ${glAccountIDs.join(", ")}.`,
        );
      }

      // @ts-expect-error TS2339
      ctx.logger.verbose(`Were found ${glCodes.length} gl accounts`);
      const glCodesMap = _.keyBy(glCodes, "ID");
      const notFoundGLAccounts = glAccountIDs.filter((accID) => glCodesMap[accID]);
      if (notFoundGLAccounts.length) {
        throw ApiResponse.notFound(
          `Could not find GL ${
            notFoundGLAccounts.length > 1 ? "accounts" : "account"
          } with ID ${notFoundGLAccounts.join(", ")}.`,
        );
      }
    }

    const result = await Fields.addListItemsTo({ field, values: body.values, orgID, ctx });

    ctx.logger.verbose(`Added ${body.values.length} to Field with ID: ${fieldID}`);

    return ApiResponse.ok(result);
  }

  static async addListItemsPrivate(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldAddListItemsValues,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    const glAccountIDs = body.values.filter((item) => _.has(item, "glCodeID"));
    if (glAccountIDs.length) {
      // TODO: need to update after migration GL accounts to ES
      ctx.logger.verbose("Validate gl account IDs");
      let glCodes = null;
      try {
        // @ts-expect-error TS2322
        glCodes = await GeneralLedger.getGLCodes(ctx);
      } catch (err) {
        ctx.logger.error("Error on getting GL codes", { error: err });
      }

      // @ts-expect-error TS2339
      if (glCodes === null || glCodes.length === 0) {
        throw ApiResponse.notFound(
          `Could not find GL ${
            glAccountIDs.length > 1 ? "accounts" : "account"
          } with ID ${glAccountIDs.join(", ")}.`,
        );
      }

      // @ts-expect-error TS2339
      ctx.logger.verbose(`Were found ${glCodes.length} gl accounts`);
      const glCodesMap = _.keyBy(glCodes, "ID");
      const notFoundGLAccounts = glAccountIDs.filter((accID) => glCodesMap[accID]);
      if (notFoundGLAccounts.length) {
        throw ApiResponse.notFound(
          `Could not find GL ${
            notFoundGLAccounts.length > 1 ? "accounts" : "account"
          } with ID ${notFoundGLAccounts.join(", ")}.`,
        );
      }
    }

    const result = await Fields.addListItemsTo({ field, values: body.values, orgID, ctx });

    return result?.appliedChanges?.length
      ? ApiResponse.ok(result.appliedChanges)
      : ApiResponse.invalidRequest(
          _.get(result, ["notAppliedChanges", 0, "reason"], "Something went wrong"),
        );
  }

  static async updateListItemsStatus(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.UpdateListItemsValuesStatus,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    if (!body.listItemIDs.length) throw ApiResponse.parameterRequired("listItemIDs");

    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    await Fields.updateListItemsStatus({
      fieldID,
      listItemIDs: body.listItemIDs,
      isDeleted: body.isDeleted,
      ctx,
    });

    return ApiResponse.noContent();
  }

  static async editListItems(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.UpdateListItemsProperties,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    const { listItems } = body;
    if (!listItems.length) throw ApiResponse.parameterRequired("listItems");

    // check duplicates in incoming list items
    const uniqueListItems = _.uniqBy(
      listItems.map((item) => ({ ...item, name: item.name?.toLowerCase() })),
      "name",
    );
    if (uniqueListItems.length !== listItems.length) {
      throw ApiResponse.invalidRequest("List items duplicated.");
    }

    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    const result = await Fields.changeListItemsName({ orgID, field, listItems, ctx });
    const publishData = result.appliedChanges.map((item, index) => ({
      ...result.appliedChanges[index],
      ...result.updatedListItems?.[index],
      fieldProperty: field.property,
    }));

    await SNSPublisher.publishUpdatedListItem(publishData, ctx);

    return ApiResponse.ok(result);
  }

  static async getListItemsByFieldID(request: IRequest, ctx: IContext) {
    const queryParams = request.queryParams ?? {};
    let { offset } = queryParams;
    if (offset) {
      const offsetSegments = offset?.split("|");
      if (offsetSegments?.length < 2) {
        return ApiResponse.invalidRequest("Offset must contains at least 2 segments");
      }

      if (_.isString(offset)) {
        offset = decodeURIComponent(offset);
      }
    }

    const limit = Number(queryParams.limit ?? DEFAULT_SIZE_LIMIT);
    const { contains, onlycount, showdeleted, showhidden, ruleids, orgid } = queryParams;
    const orgID = orgid ?? ctx.user.orgID;
    const visibilityRuleIDs = _.isString(ruleids) ? ruleids.split(",") : ruleids;

    // queryParams passed by a lambda to lambda invoke can have boolean values,
    // so make sure it's a string before comparing
    const showDeleted = String(showdeleted ?? true) === "true";
    const showHidden = String(showhidden ?? false) === "true";
    const onlyCount = String(onlycount ?? false) === "true";

    const pathParams = request.pathParams ?? {};
    const { fieldID } = pathParams;
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.warn("Field does not exist in the system.");
      return ApiResponse.notFound();
    }

    if (onlyCount) {
      const response = await Fields.getListItemsCount(ctx, orgID, fieldID);
      return ApiResponse.ok(response);
    }

    // Intentionally not checking for the field existence here
    const response = await Fields.getListItemsByField({
      orgID,
      field,
      limit,
      // @ts-expect-error TS2345
      offset,
      // @ts-expect-error TS2345
      contains,
      showdeleted: showDeleted,
      showHidden,
      // @ts-expect-error TS2345
      visibilityRuleIDs,
      ctx,
    });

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

  static async getListItemsListByFieldID(request: IRequest, ctx: IContext) {
    const body = request.requestBody;
    const limit = Number(_.get(body, "limit", DEFAULT_SIZE_LIMIT));
    const includeVisibilityRules = Utils.asBool(body.includevisibilityrules);
    let offset: string = _.get(body, "offset");
    if (offset) {
      const offsetSegments = offset?.split("|");
      if (offsetSegments?.length < 2) {
        return ApiResponse.invalidRequest("Offset must contains at least 2 segments");
      }
    }
    const contains = _.get(body, "contains");
    const showdeleted = _.isEqual(_.get(body, "showdeleted", false), true);
    let visibilityRuleIDs = _.get(body, "ruleids", null);
    const showHidden = _.isEqual(_.get(body, "showhidden", false), true);
    const onlyCount: boolean = _.isEqual(_.get(body, "onlycount", false), true);
    if (_.isString(offset)) {
      offset = decodeURIComponent(offset);
    }
    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");
    if (_.isString(visibilityRuleIDs)) {
      visibilityRuleIDs = visibilityRuleIDs.split(",");
    }
    // FIR-1168: When showHidden (FM view), do not filter by rules; empty ruleids must not apply filter
    if (showHidden && (_.isEmpty(visibilityRuleIDs) || _.isNil(visibilityRuleIDs))) {
      visibilityRuleIDs = null;
    }
    let externalIDs: string[] = body?.externalids;
    if (_.isString(externalIDs)) {
      externalIDs = externalIDs.split(",");
    }

    const field = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertListItems: false,
    });

    if (!field) {
      ctx.logger.warn("Field does not exist in the system.");
      return ApiResponse.notFound();
    }

    if (onlyCount) {
      const response = await Fields.getListItemsCount(ctx, orgID, fieldID);
      return ApiResponse.ok(response);
    }

    // Intentionally not checking for the field existence here
    const response = await Fields.getListItemsByField({
      orgID,
      field,
      limit,
      offset,
      contains,
      showdeleted,
      showHidden,
      visibilityRuleIDs,
      ctx,
      externalIDs,
    });

    let visibilityRules = [];
    if (response.items.length && includeVisibilityRules) {
      const uniqueItems = new Set<string>();
      response.items.forEach((item) => {
        item.ruleIDs?.forEach((e) => uniqueItems.add(e));
      });
      ctx.logger.verbose("getting QueryListItemsByRuleIDs", {
        visibilityRuleIDs: `${JSON.stringify(visibilityRuleIDs)})`,
        fieldIDs: [field.ID],
        uniqueItems: [...uniqueItems],
      });
      const rules = await CIDElasticClient.getInstance(ctx).QueryVisibilityRulesByRuleIDs({
        fieldIDs: [field.ID],
        ruleIDs: [...uniqueItems],
        orgID,
      });
      ctx.logger.verbose(`List items for ${field.ID} in org ${orgID} property: ${field.property}`, {
        rules,
      });
      visibilityRules = rules;
    }
    const resp = ApiResponse.formatPagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      false,
      response.items,
      response.offset,
      limit,
      response.totalCount,
      response.backOffset,
    );
    if (includeVisibilityRules && visibilityRules.length) {
      resp.body.visibilityRules = includeVisibilityRules ? visibilityRules : [];
    }
    return resp;
  }

  static async getListItemsByProperty(request: IRequest, ctx: IContext) {
    ctx.logger.verbose(`getListItemsByProperty for orgID: ${ctx.user.orgID}`, { ctx });

    const showDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "false"), "true");
    const property = _.get(request, "queryParams.property", "");
    const limit = Number(_.get(request, "queryParams.limit", 1000));

    // @ts-expect-error TS2322
    const offset: string = _.get(request, "queryParams.offset");
    if (offset) {
      const offsetSegments = offset?.split("|");
      if (offsetSegments?.length < 2) {
        return ApiResponse.invalidRequest("Offset must contains at least 2 segments");
      }
    }
    let visibilityRuleIDs = _.get(request, "queryParams.ruleids", null);
    const showHidden = _.isEqual(_.get(request, "queryParams.showhidden", "false"), "true");
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    if (property === "") {
      return ApiResponse.parameterRequired("property");
    }

    if (_.isString(visibilityRuleIDs)) {
      // @ts-expect-error TS2322
      visibilityRuleIDs = visibilityRuleIDs.split(",");
    }

    const fields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted,
      insertListItems: false,
      showCenterManagedFields,
      insertVisibilityRules: !showHidden, // don't want visibility rules when hidden values are included
    });
    const field = fields.find((inField) => inField.property === property);
    if (!field) {
      ctx.logger.warn("Field does not exist in the system.");
      return ApiResponse.notFound();
    }
    const { orgID } = ctx.user;
    ctx.logger.verbose(`calling getListItemsByField for orgID: ${orgID}`, {
      orgID,
      field,
      limit,
      offset,
      showDeleted,
      showHidden,
      visibilityRuleIDs,
    });
    const listItems = await Fields.getListItemsByField({
      orgID,
      field,
      limit,
      offset,

      // @ts-expect-error TS2345
      contains: null,
      showdeleted: showDeleted,
      showHidden,
      // @ts-expect-error TS2345
      visibilityRuleIDs,
      ctx,
    });

    return ApiResponse.formatPagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      false,
      listItems.items,
      listItems.offset,
      limit,
      listItems.totalCount,
      listItems.backOffset,
    );
  }

  static async searchListItems(request: IRequest, ctx: IContext) {
    const errors = Validators.SchemaValidator.validate(
      request.requestBody,

      ctx.params?.OpenAPI.definitions.SearchListItems,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const showDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "false"), "true");
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const ignoreCase = _.isEqual(_.get(request, "queryParams.ignorecase", "false"), "true");
    const orgID = _.get(request, "queryParams.orgid", ctx.user.orgID);

    if (ctx.user.loginID === JOBS_SERVICE_LOGIN_ID) {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }

    const searchParams: ISearchListItemParams[] = request.requestBody;
    if (!searchParams?.length) throw ApiResponse.invalidRequest("Request body shouldn't be empty");

    const fields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields,
      insertVisibilityRules: false,
    });
    if (!fields.length) {
      return ApiResponse.ok([]);
    }
    const mapFieldsByProperty = _.keyBy(fields, "property");
    const mapFieldsByID = _.keyBy(fields, "ID");
    const validatedSearchParams = [];
    searchParams.forEach((param) => {
      if (
        // @ts-expect-error TS2538
        mapFieldsByProperty[param.property] &&
        ([FieldUIType.list, FieldUIType.listSearch].includes(
          // @ts-expect-error TS2538
          mapFieldsByProperty[param.property].uiType,
        ) ||
          param.property === "glCode")
      ) {
        // @ts-expect-error TS2345
        validatedSearchParams.push({
          ...param,

          // @ts-expect-error TS2538
          fieldID: mapFieldsByProperty[param.property].ID,
        });
      }
    });

    if (!validatedSearchParams.length) {
      return ApiResponse.ok([]);
    }

    const listItems = await Fields.searchListItems({
      orgID,
      searchParams: validatedSearchParams,
      showDeleted,
      ctx,
      ignoreCase,
    });
    if (!listItems.length) {
      return ApiResponse.ok([]);
    }

    const response = listItems.map(
      ({ ID, name, fieldID, glCodeID, archived, isDeleted, externalID }) => {
        const item: any = {
          externalID,
          fieldID,

          // @ts-expect-error TS2532
          fieldProperty: mapFieldsByID[fieldID].property,
          ID,
          name,
          archived: _.isNil(archived) ? isDeleted : archived,
          isDeleted,
        };
        if (glCodeID) {
          item.glCodeID = glCodeID;
        }
        return item;
      },
    );
    return ApiResponse.ok(response);
  }

  static async getListItemsFileURI(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2322
    const contentType: string = _.get(request, "queryParams.contenttype");
    if (!contentType) throw ApiResponse.parameterRequired("contenttype");

    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound("Field does not exist in the system");
    }

    if (field.importStartedDateTime) {
      ctx.logger.verbose("The previous import is incomplete. Try again in a few minutes.");
      throw ApiResponse.forbidden("The previous import is incomplete. Try again in a few minutes.");
    }

    const fileName = `${Utils.newID()}.csv`;
    const result = await Fields.getListItemsFileURI(ctx, fileName, contentType);
    ctx.logger.verbose("List items file URI and FileName for S3: ", { result });
    return ApiResponse.ok(result);
  }

  static async verifyListItemsFileURI(request: IRequest, ctx: IContext) {
    const { emailAddress, loginID, orgID, ID: userID } = ctx.user;
    if (loginID === JOBS_SERVICE_LOGIN_ID) {
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    }

    // @ts-expect-error TS2322
    const fileName: string = _.get(request, "queryParams.filename");

    // @ts-expect-error TS2322
    const bucket: string = _.get(request, "queryParams.bucket", null);
    const expenseTypesImport: boolean = _.isEqual(
      _.get(request, "queryParams.expensetypesimport", "false"),
      "true",
    );
    if (!fileName) throw ApiResponse.parameterRequired("filename");

    // flag is used for import list items
    let importListItemsWithVisibilityRules = false;

    if (!expenseTypesImport) {
      const parseData = await ImportCSVUtils.getParseData({
        ctx,
        key: fileName,
        externalBucket: bucket,
        toRow: 1,
      });
      importListItemsWithVisibilityRules = parseData[0]?.length > 1;
    }

    const isListItemDescriptionEnabled = !!(await ctx.params?.featureFlags?.getFlagValue(
      { organization: { key: orgID }, user: { key: userID, email: emailAddress } },
      "release-list-item-description",
    ));

    await (expenseTypesImport || importListItemsWithVisibilityRules || isListItemDescriptionEnabled
      ? new ImportProvider(expenseTypesImport).verifyFile({
          ctx,
          fileName,
          externalBucket: bucket,
          isListItemDescriptionEnabled,
        })
      : Fields.updateListItemFileData(ctx, fileName, bucket));
    return ApiResponse.ok({ importListItemsWithVisibilityRules });
  }

  static async importListItems(request: IRequest, ctx: IContext) {
    let field: IFieldRecord;
    try {
      const { orgID, emailAddress, loginID, ID: userID } = ctx.user;
      if (loginID === JOBS_SERVICE_LOGIN_ID) {
        ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
      }

      const body = request.requestBody;

      const errors = Validators.SchemaValidator.validate(
        body,
        // @ts-expect-error TS18048
        ctx.params.OpenAPI.definitions.ImportListItems,
      );
      if (errors.length !== 0)
        throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

      const fieldID = _.get(request, "pathParams.fieldID");
      if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

      field = await Fields.getByID({
        orgID,
        fieldID,
        ctx,
        insertListItems: true,
        insertVisibilityRules: true,
      });
      if (!field) {
        ctx.logger.verbose("Field does not exist in the system.");
        throw ApiResponse.notFound("Field does not exist in the system");
      }

      if (field.importStartedDateTime) {
        ctx.logger.verbose("The previous import is incomplete. Try again in a few minutes.");
        throw ApiResponse.forbidden(
          "The previous import is incomplete. Try again in a few minutes.",
        );
      }

      const isDeactivate = body.deactivateExistingItems;
      const isDeactivateRules = body.deactivateVisibilityRules ?? isDeactivate;
      const { fileName } = body;
      const { bucket } = body;
      const { expenseTypesImport } = body;
      const importListItemsWithVisibilityRules = !!body.importListItemsWithVisibilityRules;

      const featureFlags = ctx.params?.featureFlags;
      if (!featureFlags) {
        throw ApiResponse.serverError("Feature flags not available");
      }

      const orgFlags = await featureFlags.getAllFlags({
        organization: { key: orgID },
        user: { key: userID, email: emailAddress },
      });
      const isListItemDescriptionEnabled = orgFlags["release-list-item-description"];

      if (field.orgID === standardItemsOrgID) {
        field = await Fields.createFieldForCurrentOrg(ctx, orgID, field);
        ctx.logger.verbose(`Created new field ${field.ID} for org ${orgID}`);
      }

      await Fields.update({
        orgID,
        field: _.omit(field, ["visibilityRules"]),
        updates: { importStartedDateTime: Time.now() },
        eventType: "update",
        ctx,
      });

      const isFieldAnERPDimension = !!field.connectorDimension;
      const shouldExtractExternalIDFromValue =
        orgFlags["configure-netsuite-append-list-item-with-id"] && isFieldAnERPDimension;

      if (
        expenseTypesImport ||
        importListItemsWithVisibilityRules ||
        isListItemDescriptionEnabled
      ) {
        const result = await new ImportProvider(expenseTypesImport).importItems({
          ctx,
          orgID,
          field,
          fileName,
          isDeactivate,
          includesVisibilityRules: importListItemsWithVisibilityRules,
          externalBucket: bucket,
          isDeactivateRules,
          isListItemDescriptionEnabled,
          shouldExtractExternalIDFromValue,
        });

        if (result.downloadURI) {
          throw ApiResponse.invalidRequest(
            {
              message: `Not all ${
                expenseTypesImport ? "expense types" : "list items"
              } were imported. Download the error file for details`,
              downloadURI: result.downloadURI,
            },
            true,
          );
        }

        return ApiResponse.ok({
          totalCount: result.totalCount,
          deactivateItemsCount: result.deactivateItemsCount,
        });
      }

      const result = await Fields.importListItems({
        ctx,
        orgID,
        fieldID,
        fileName,
        isDeactivate,
        externalBucket: bucket,
        shouldExtractExternalIDFromValue,
      });

      return ApiResponse.ok({
        totalCount: result.totalCount,
        deactivateItemsCount: result.deactivateItemsCount,
      });
    } finally {
      // @ts-expect-error TS2454
      if (field) {
        await Fields.update({
          orgID: ctx.user.orgID,
          field: _.omit(field, ["visibilityRules"]),
          updates: { importStartedDateTime: null, importedDateTime: Time.now() },
          eventType: "update",
          ctx,
        });
      }
    }
  }

  static async exportListItems(request: IRequest, ctx: IContext) {
    const { emailAddress, orgID, ID: userID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    const expenseTypesExport: boolean = _.isEqual(
      _.get(request, "queryParams.expensetypesexport", "false"),
      "true",
    );
    const includeVisibilityRules: boolean = _.isEqual(
      _.get(request, "queryParams.includevisibilityrules", "false"),
      "true",
    );

    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");
    const field = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertVisibilityRules: includeVisibilityRules,
    });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound("Field does not exist in the system");
    }

    const isListItemDescriptionEnabled = !!(await ctx.params?.featureFlags?.getFlagValue(
      { organization: { key: orgID }, user: { key: userID, email: emailAddress } },
      "release-list-item-description",
    ));

    if (expenseTypesExport || includeVisibilityRules || isListItemDescriptionEnabled) {
      const exportResult: { headers: string[]; result: string[][] } = await new ImportProvider(
        expenseTypesExport,
      ).exportItems({
        ctx,
        orgID,
        fieldID,
        includesVisibilityRules: includeVisibilityRules,
        isListItemDescriptionEnabled,
      });

      let { result } = exportResult;
      const { headers } = exportResult;
      if (includeVisibilityRules) {
        result = await ExportVisibilityRules.exportVisibilityRules({
          ctx,
          items: result,
          field,
          headers,
        });
      }

      result = result.map((row) => row.map((item = "") => Fields.formatForExport(item.toString())));

      return ApiResponse.ok(result.join("\n"));
    }

    const result = await Fields.exportListItems({
      ctx,
      orgID,
      fieldID,
      isListItemDescriptionEnabled,
    });
    if (result) return ApiResponse.ok(result);
    return ApiResponse.noContent();
  }

  static async getListItemByID(request: IRequest, ctx: IContext) {
    const showdeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "true"), "true");

    const ID = _.get(request, "pathParams.listItemID");
    if (!ID) throw ApiResponse.parameterRequired("listItemID");

    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    // Intentionally not checking for the field existence here
    const response = await Fields.getListItemByID({
      orgID: ctx.user.orgID,
      fieldID,
      ID,
      showdeleted,
      ctx,
    });

    if (response) return ApiResponse.ok(response);
    return ApiResponse.noContent();
  }

  static async updateListItem(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    let prevName = null;

    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const listItemID = _.get(request, "pathParams.listItemID");
    if (!listItemID) throw ApiResponse.parameterRequired("listItemID");
    body.ID = listItemID;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.UpdateListItemProperties,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    const { orgID } = ctx.user;

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.verbose("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    //If GL account ID is provided, then make sure its for a valid GL account.
    if (_.has(body, "glCodeID")) {
      // TODO: need to update after migration GL accounts to ES
      ctx.logger.verbose("Validate gl account ID");
      let glCode = null;
      try {
        // @ts-expect-error TS2322
        glCode = await GeneralLedger.getGLCodeBy(body.glCodeID, orgID, ctx);
      } catch (err) {
        ctx.logger.error("Error on getting GL codes", { error: err });
      }
      if (glCode === null) {
        throw ApiResponse.notFound(`Could not find GL account with ID ${body.glCodeID}.`);
      }
      ctx.logger.verbose(`Were found GL account by ID ${body.glCodeID}`);
    }

    if (_.has(body, "name")) {
      const { duplicated, updatedListItems } = await Fields.findDuplicatesFor({
        listItems: [body],
        orgID,
        field,
        ctx,
        fetchPrevNames: true,
      });

      if (duplicated.length) {
        return ApiResponse.invalidRequest(
          `The list item with name: ${body.name}${
            body.externalID ? `, or externalID: ${body.externalID}` : ""
          } already exists`,
        );
      }

      if (updatedListItems?.length) {
        [{ prevName }] = updatedListItems;
      }
    }

    const result = await Fields.updateListItem({ orgID, field, listItem: body, ctx });
    await SNSPublisher.publishUpdatedListItem(
      [
        {
          ...result,
          prevName,
          fieldProperty: field.property,
        },
      ],
      ctx,
    );

    return ApiResponse.ok(result);
  }

  static async getFieldByID(request: IRequest, ctx: IContext) {
    const fieldID = _.get(request, "pathParams.fieldID");
    const showDeleted = _.isEqual(
      String(_.get(request, "queryParams.showdeleted", "true")),
      "true",
    );

    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const insertListItems = _.isEqual(
      _.get(request, "queryParams.insertlistitems", "true"),
      "true",
    );
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");

    ctx.logger.verbose(`Getting field ${fieldID}...`);
    const field = await Fields.getByID({
      orgID: ctx.user.orgID,
      fieldID,
      ctx,
      insertListItems,
      insertVisibilityRules: true,
      showDeleted,
    });
    if (!field) {
      ctx.logger.warn("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    let response = field;
    if (injectUsersName && field?.visibilityRules?.length) {
      const updatedField = await Fields.injectUsersForFieldVisibilityRules(
        ctx,
        field,
        ctx.user.orgID,
      );
      response = updatedField;
    }

    const [payload] = Fields.convertRecordsToAnApiObject([response]);
    if (payload && JSON.stringify(payload).length >= MAX_RESPONSE_SIZE_80_PERC) {
      ctx.logger.error("The response is too large", {
        fieldID,
        orgID: ctx.user.orgID,
        size: JSON.stringify(payload).length,
        numVisibilityRules: payload?.visibilityRules?.length,
      });
      delete payload.visibilityRules;
      return ApiResponse.ok({ ...payload, rulesExceedsPayloadSize: true });
    }
    return ApiResponse.ok(payload);
  }

  static async createField(request: IRequest, ctx: IContext) {
    const body = request.requestBody;
    const standardFieldsSync = _.get(request, "queryParams.standardFieldsSync", false);

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldCreate,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    if (!ctx.user.hasRole(RoleCode.CR) && body.property) {
      throw ApiResponse.invalidRequest("The property is forbidden");
    }

    // Field property will always be unique based on appended ID.
    const newField = Fields.generateFieldObject(body, ctx.user.orgID, ctx);

    ctx.logger.verbose("Creating new field of uiType: ", newField.uiType);

    const createdField: IFieldRecord = await Fields.createNewFieldObject(
      newField,
      ctx.user.orgID,
      ctx,
    );

    // If field is automatically created by the ERP system
    // we will not add it to the forms. Cloudsnap will send a field "connectorTypeCode"
    // and we are assuming if "connectorTypeCode" is present it is being auto synced.
    if (!body.connectorTypeCode && !standardFieldsSync) {
      await Forms.addFieldToForms(createdField, ctx);
    }

    ctx.logger.verbose("New field has been created. Field ID: ", createdField.ID);

    return ApiResponse.ok({ ID: createdField.ID });
  }

  static async updateField(request: IRequest, ctx: IContext) {
    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;

    const orgID = _.get(request, "queryParams.orgid") || ctx.user.orgID;

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldUpdateBody,
    );
    if (errors.length !== 0) {
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    }

    const field: IFieldRecord = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertListItems: true,
    });
    if (!field) {
      ctx.logger.warn("Not found. Invalid fieldID.", { fieldID });
      throw ApiResponse.notFound("Invalid ruleID.");
    }

    const updates = Fields.getUpdates(field, body, ctx);

    if (updates) {
      ctx.logger.verbose("Request would change data on the field.", updates);

      if ("useMultiSetMap" in updates) {
        if (updates.useMultiSetMap === true) {
          ctx.logger.verbose(
            `Field ${field.ID} is a mapping field. Removing from all expense forms`,
            {
              useMultiSetMap: updates.useMultiSetMap,
            },
          );
          await Forms.toggleFieldFromForms({
            ctx,
            fieldID: field.ID,
            addFieldToForm: false,
            isFormFieldID: false,
          });
          updates.canBeUsedOn = [CanBeUsedOnType.Export];

          if (field.mappingRuleID) {
            await Policies.restoreRule(ctx, field.mappingRuleID, orgID);
          } else {
            const policyResponse = await Fields.createFieldMappingRule(ctx, field.property, orgID);
            updates.mappingRuleID = policyResponse.ID;
          }
        } else {
          ctx.logger.verbose(`Field ${field.ID} is a not a mapping field. Soft-deleting rule`, {
            useMultiSetMap: updates.useMultiSetMap,
          });
          updates.canBeUsedOn = [
            CanBeUsedOnType.Export,
            CanBeUsedOnType.ExpenseDetails,
            CanBeUsedOnType.ApprovalRule,
            CanBeUsedOnType.VisibilityRule,
            CanBeUsedOnType.SearchCriteria,
            CanBeUsedOnType.Insights,
            CanBeUsedOnType.MappingConfiguration,
          ];

          await Policies.deleteRule(ctx, {
            // @ts-expect-error TS2345
            ruleID: field.mappingRuleID,
          });
        }
      } else {
        // requestBody passed same value as current useMultiSetMap value
        const { useMultiSetMap, ID } = field;
        if (useMultiSetMap === true) {
          ctx.logger.info(`Field ${ID} is a mapping field. Removing from all expense forms`, {
            useMultiSetMap,
          });
          await Forms.toggleFieldFromForms({ ctx, fieldID: ID });
        }
      }
    } else {
      ctx.logger.verbose(
        "Request would not change any values. We will not write an event to the database.",
      );
      return ApiResponse.noContent();
    }

    ctx.logger.verbose(`Updating field ${field.ID}...`);

    try {
      await Fields.update({ orgID: ctx.user.orgID, field, updates, eventType: "update", ctx });
      return ApiResponse.noContent();
    } catch (error) {
      if (isRetryableError(error)) {
        throw ApiResponse.invalidRequest(error as Error);
      }
      throw error;
    }
  }

  static async deleteSection(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const sectionID = _.get(request, "pathParams.sectionID");
    const orgID = _.get(request, "queryParams.orgid");

    if (!orgID) {
      // might change if we allow outside of CR
      throw ApiResponse.parameterRequired("orgid is required");
    }
    if (!sectionID) throw ApiResponse.parameterRequired("sectionID");

    ctx.logger.verbose(`Getting section ${sectionID}...`);
    const section = await Sections.getByID(ctx, sectionID);
    if (!section) {
      ctx.logger.warn("Section does not exist in the system.");
      throw ApiResponse.notFound();
    }

    if (orgID !== section.orgID) {
      throw ApiResponse.invalidRequest("Organization Mismatch");
    }

    await Sections.delete(ctx, section);

    return ApiResponse.noContent();
  }

  static async deleteField(request: IRequest, ctx: IContext) {
    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    ctx.logger.verbose(`Getting field ${fieldID}...`);
    const field = await Fields.getByID({ orgID: ctx.user.orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.warn("Field does not exist in the system.");
      throw ApiResponse.notFound();
    }

    await Fields.delete(field, ctx);

    return ApiResponse.noContent();
  }

  static async hardDeleteCustomField(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("Remove custom field");

    const { orgID } = ctx.user;
    if (!orgID)
      throw ApiResponse.invalidRequest("No orgID specified on the calling user's profile.");

    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden(
        `Caller are not CR. Remove custom field for the orgID ${orgID} was not allowed`,
      );
    }

    const fieldID = _.get(request, "pathParams.fieldID");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      const err = "Field does not exist in the system.";
      ctx.logger.error(err);
      throw ApiResponse.notFound(err);
    }

    if (!field.isUserDefined) {
      const err = `Selected field "${field.name}" is not custom`;
      ctx.logger.error(err);
      throw ApiResponse.invalidRequest(err);
    }

    // From Field/List item visibility rule conditions
    await Fields.removeVisibilityRules(orgID, field, ctx);
    // From Approval/Mapping rule conditions
    await Policies.deleteRuleByField(ctx, field, orgID);
    // Related values from all existing expenses including archived
    await Expenses.deleteCustomField(ctx, field.property, orgID);
    // Forms including export form
    await Forms.removeField(field, orgID, ctx);
    // All related list items from elastic
    await Fields.removeListItems(fieldID, orgID, ctx);
    // FormsFields table
    await Fields.remove(field, ctx);
    //Success response
    return ApiResponse.noContent();
  }

  static async deleteListItemByID(request: IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const fieldID = _.get(request, "pathParams.fieldID");
    const itemID = _.get(request, "pathParams.listItemID");

    const hardDelete = _.isEqual(_.get(request, "queryParams.harddelete", "false"), "true");

    if (!orgID)
      throw ApiResponse.invalidRequest("No orgID specified on the calling user's profile.");
    if (!fieldID) throw ApiResponse.parameterRequired("fieldID");
    if (!itemID) throw ApiResponse.parameterRequired("itemID");

    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      const err = "Field does not exist in the system.";
      ctx.logger.error(err);
      throw ApiResponse.notFound(err);
    }

    ctx.logger.verbose("deleteListItemByID", fieldID, itemID, field);

    if (hardDelete) {
      if (!ctx.user.hasRole(RoleCode.CR)) {
        throw ApiResponse.forbidden("Caller are not CR. Hard deletion of list item is not allowed");
      }

      if (!field.isUserDefined) {
        throw ApiResponse.invalidRequest(
          `Selected field "${field.name}" is not user defined. Hard deletion of list item is not allowed`,
        );
      }

      // Hard delete the list item related item from elastic
      await Fields.removeItemById(fieldID, itemID, ctx);
    } else {
      // Soft delete the list item (do not hard delete to preserve data integrity)
      await Fields.updateListItemsStatus({
        fieldID,
        listItemIDs: [itemID],
        isDeleted: true,
        ctx,
      });
    }
    // Success response
    return ApiResponse.noContent();
  }

  static async addOrReplaceFieldVisibilityRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const fieldVisibilityRuleBody = request.requestBody;
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");
    const withReplace = _.isEqual(
      _.get(request, "queryParams.operationname", OperationName.add),
      OperationName.replace,
    );
    const { orgID } = ctx.user;

    ctx.logger.verbose("Validating the request...");

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }
    let newRule: IFieldEvaluation = {} as IFieldEvaluation;
    try {
      await Utils.retry(
        async () => {
          const errors = Validators.SchemaValidator.validate(
            fieldVisibilityRuleBody,

            // @ts-expect-error TS18048
            ctx.params.OpenAPI.definitions.FieldVisibilityRuleInput,
          );
          if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

          const fieldToUpdate: IFieldRecord = await Fields.getByID({
            orgID,
            fieldID,
            ctx,
            insertListItems: false,
            insertVisibilityRules: true,
          });
          if (!fieldToUpdate) {
            ctx.logger.warn("Not found. Invalid fieldID.", { fieldID });
            throw ApiResponse.notFound("Invalid fieldID.");
          }

          const allFields = await Fields.getByOrgID({
            orgID,
            ctx,
            showDeleted: false,
            insertListItems: false,
            showCenterManagedFields: true,
            insertVisibilityRules: false,
          });

          // validate rule body
          const ruleErrors = Fields.baseVisibilityRuleValidation(
            fieldToUpdate,
            allFields,
            fieldVisibilityRuleBody,
          );
          if (ruleErrors.length) {
            ctx.logger.warn("Invalid rule body.", { ruleErrors });
            const firstError = _.head(ruleErrors);

            // @ts-expect-error TS18048
            throw ApiResponse.invalidRequest(`Invalid rule body: ${firstError.message}.`);
          }
          const existingRule = findExistingRule(
            fieldToUpdate.visibilityRules,
            fieldVisibilityRuleBody,
          );
          newRule = existingRule || Fields.generateRuleObject(fieldVisibilityRuleBody);
          ctx.logger.verbose(`Adding ${existingRule ? "existing" : "new"} rule ${newRule.ID}`);
          if (withReplace) {
            await Fields.replaceAllVisibilityRules({
              orgID,
              field: fieldToUpdate,
              rule: {
                ...newRule,
                listItems: fieldVisibilityRuleBody.listItems,
              },
              ctx,
            });
          } else if (existingRule) {
            await Fields.addExistingRule({
              orgID,
              field: fieldToUpdate,
              rule: {
                ...existingRule,
                listItems: fieldVisibilityRuleBody.listItems,
              },
              ctx,
            });
          } else {
            await Fields.addVisibilityRuleToListItems({
              orgID,
              field: fieldToUpdate,
              rule: newRule,
              ctx,
            });
          }
          const existingVisRuleFields = fieldToUpdate.visibilityRuleFields ?? [];
          const newFieldVizRulePropsRequest: string[] = fieldVisibilityRuleBody.conditions.map(
            (condition) => condition.property,
          );

          await Fields.getNewVisibilityFieldsListAndUpdate({
            ctx,
            orgID,
            existingList: existingVisRuleFields,
            toAddList: newFieldVizRulePropsRequest,
            fieldToUpdate,
          });
        },
        (ex) => {
          if (ex.statusCode === 409) {
            ctx.logger.verbose("Retrying to addOrReplaceFieldVisibilityRule on version conflict");
          }
          return ex.statusCode === 409;
        },
      );

      if (injectUsersName) {
        const updatedRule = await Fields.injectUsersForRules(ctx, newRule, orgID);
        return ApiResponse.ok(updatedRule);
      }

      return ApiResponse.ok({ ID: newRule.ID });
    } catch (error) {
      // @ts-expect-error TS2345
      throw error.isApiResponse ? error : ApiResponse.invalidRequest(error);
    }
  }

  static async getListItemByItemID(request: IRequest, ctx: IContext) {
    const ID = _.get(request, "pathParams.listItemID");
    if (!ID) {
      ctx.logger.warn("Missing required parameter 'listItemID'.", { ID });
      throw ApiResponse.parameterRequired("listItemID");
    }

    const [listItem] = await Fields.getListItemsByIDs({
      orgID: ctx.user.orgID,
      IDs: [ID],
      showDeleted: false,
      ctx,
      formatResult: true,
    });
    if (_.isNil(listItem)) {
      ctx.logger.warn("List item not found", { ID });
      throw ApiResponse.notFound("listItemID");
    }
    return ApiResponse.ok(listItem);
  }

  static async updateFieldVisibilityRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { ruleID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const fieldVisibilityRuleBody = request.requestBody;
    const { orgID } = ctx.user;
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");
    ctx.logger.verbose("Validating the request...");

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { fieldID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const errors = Validators.SchemaValidator.validate(
      fieldVisibilityRuleBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.VisibilityRuleUpdateBody,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const fieldToUpdate: IFieldRecord = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertVisibilityRules: true,
    });
    if (!fieldToUpdate) {
      ctx.logger.warn("Not found. Invalid fieldID.", { fieldID });
      throw ApiResponse.notFound("Invalid fieldID.");
    }

    if (!Fields.doesFieldContainRule(fieldToUpdate, ruleID)) {
      ctx.logger.warn(`The field ${fieldID} does not contain ruleID.`, { ruleID });
      throw ApiResponse.notFound("Invalid ruleID.");
    }

    const allFields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });

    // validate rule body
    const ruleErrors = Fields.baseVisibilityRuleValidation(
      fieldToUpdate,
      allFields,
      fieldVisibilityRuleBody,
    );
    if (ruleErrors.length) {
      ctx.logger.warn("Invalid rule body.", { ruleErrors });
      const firstError = _.head(ruleErrors);

      // @ts-expect-error TS18048
      throw ApiResponse.invalidRequest(`Invalid rule body: ${firstError.message}.`);
    }

    const ruleResult = await Fields.updateVisibilityRuleForListItems({
      orgID,
      field: fieldToUpdate,
      ruleID,
      updatedProperties: fieldVisibilityRuleBody,
      ctx,
    });

    const existingRuleProps = fieldToUpdate.visibilityRuleFields ?? [];
    const newRuleProps = fieldVisibilityRuleBody.conditions.map((condition) => condition.property);

    await Fields.getNewVisibilityFieldsListAndUpdate({
      ctx,
      orgID,
      existingList: existingRuleProps,
      toAddList: newRuleProps,
      fieldToUpdate,
    });
    if (injectUsersName && ruleResult?.conditions?.length) {
      const updatedRule = await Fields.injectUsersForRules(ctx, ruleResult, orgID);
      return ApiResponse.ok(updatedRule);
    }

    return ApiResponse.ok(ruleResult);
  }

  static async clearVisibilityRulesForListItems(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;

    ctx.logger.verbose("Validating the request...");

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    const { orgID } = ctx.user;

    const fieldToUpdate: IFieldRecord = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertVisibilityRules: true,
    });
    if (!fieldToUpdate) {
      ctx.logger.warn("Not found. Invalid fieldID.", { fieldID });
      throw ApiResponse.notFound("Invalid fieldID.");
    }

    const errors = Validators.SchemaValidator.validate(
      request.requestBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.DeleteVisibilityRuleRequestBody,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const { listItemIDs } = request.requestBody;

    if (!_.isArray(listItemIDs) || _.isEmpty(listItemIDs)) {
      ctx.logger.warn("Missing required 'listItemIDs' body.", { listItemIDs });
      throw ApiResponse.requestBodyRequired();
    }

    await Fields.clearVisibilityRulesForListItems({
      orgID,
      fieldID: fieldToUpdate.ID,
      listItemIDs,
      ctx,
    });
    await Utils.wait(DELAY);
    await Fields.deleteUnusedVisibilityRules(orgID, fieldToUpdate, ctx);

    return ApiResponse.noContent();
  }

  static async deleteFieldVisibilityRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { ruleID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;

    ctx.logger.verbose("Validating the request...");

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { fieldID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const { orgID } = ctx.user;

    const fieldToUpdate: IFieldRecord = await Fields.getByID({
      orgID,
      fieldID,
      ctx,
      insertVisibilityRules: true,
    });
    if (!fieldToUpdate) {
      ctx.logger.warn("Not found. Invalid fieldID.", { fieldID });
      throw ApiResponse.notFound("Invalid fieldID.");
    }

    if (!Fields.doesFieldContainRule(fieldToUpdate, ruleID)) {
      ctx.logger.warn(`The field ${fieldID} does not contain ruleID.`, { ruleID });
      throw ApiResponse.notFound("Invalid ruleID.");
    }

    const errors = Validators.SchemaValidator.validate(
      request.requestBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.DeleteVisibilityRuleRequestBody,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const { listItemIDs } = request.requestBody;

    if (!_.isArray(listItemIDs) || _.isEmpty(listItemIDs)) {
      ctx.logger.warn("Missing required 'listItemIDs' body.", { listItemIDs });
      throw ApiResponse.requestBodyRequired();
    }

    await Fields.removeVisibilityRuleFromListItems({
      orgID,
      fieldID: fieldToUpdate.ID,
      listItemIDs,
      ruleID,
      ctx,
    });
    //	await visibility rules gets removed from elastic
    await Utils.wait(DELAY);

    const ruleUses = await Fields.getNumberOfRuleUses({ orgID, fieldID, ruleIDs: [ruleID], ctx });

    if (ruleUses[ruleID] === 0) {
      // the rule is not used anymore in any list item
      // delete the rule from field
      await Fields.deleteVisibilityRulesFromField({
        orgID,
        field: fieldToUpdate,
        ruleIDs: [ruleID],
        ctx,
      });
    }

    return ApiResponse.noContent();
  }

  // Forms section
  //endregion

  //region Forms Endpoints

  static async getForms(request: IRequest, ctx: IContext) {
    const embedFieldProperties = _.isEqual(
      _.get(request, "queryParams.embedfieldproperties", "false"),
      "true",
    );
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const paginatedResponse = _.isEqual(_.get(request, "queryParams.paginated", "false"), "true");
    const standardSectionsSync = _.isEqual(
      _.get(request, "queryParams.standardsectionssync", "false"),
      "true",
    );
    let { orgID } = ctx.user;
    if (ctx.user.hasRole(RoleCode.CR)) {
      orgID = _.get(request, "queryParams.orgid") || orgID;
    }
    const forms = await Forms.getByOrgID({
      ctx,
      orgID,
      type: FormFieldItemType.FORM,
      embedFieldProperties,
      includeDeletedFields: false,
      includeCenterManagedFields: showCenterManagedFields,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync,
    });

    if (paginatedResponse) {
      return ApiResponse.pagedCollection(
        // @ts-expect-error TS2345
        request.requestURI,
        Forms.convertRecordsToAnApiObjects(forms, embedFieldProperties),
        25,
        ctx,
      );
    }

    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects(forms, embedFieldProperties));
  }

  static async getExportForms(request: IRequest, ctx: IContext) {
    const embedFieldProperties = _.isEqual(
      _.get(request, "queryParams.embedfieldproperties", "false"),
      "true",
    );
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const showDraftVersion = _.isEqual(_.get(request, "queryParams.draft", "false"), "true");

    const filter = showDraftVersion ? undefined : { status: Status.Active };
    const forms = await Forms.getByOrgID({
      ctx,
      orgID: ctx.user.orgID,
      type: FormFieldItemType.EXPORT_FORM,
      embedFieldProperties,
      includeDeletedFields: true,
      includeCenterManagedFields: showCenterManagedFields,
      filter,
    });

    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects(forms, embedFieldProperties));
  }

  static async getFormByID(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const embedFieldProperties = _.isEqual(
      _.get(request, "queryParams.embedfieldproperties", "false"),
      "true",
    );
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const showCenterManagedRules = _.isEqual(
      _.get(request, "queryParams.showcentermanagedrules", "false"),
      "true",
    );
    const showDraftVersion = _.isEqual(_.get(request, "queryParams.draft", "false"), "true");
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");
    const standardSectionsSync = _.isEqual(
      _.get(request, "queryParams.standardsectionssync", "false"),
      "true",
    );

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    ctx.logger.verbose(`Getting form ${formID}...`);
    const status = showDraftVersion ? Status.Draft : Status.Active;

    const forms = await Forms.getAllByFormID({ ctx, formID, status });
    if (_.isEmpty(forms)) {
      ctx.logger.verbose("Form does not exist in the system.");
      throw ApiResponse.notFound();
    }
    const orgForm = forms.filter((form) => form?.orgID === ctx.user.orgID);
    let form = orgForm.length ? orgForm[0] : forms[0];

    const { fields: allFields, items: otherItems } = await Fields.getByOrgIDWithOtherItems({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
      standardSectionsSync,
    });
    const allSections = otherItems[FormFieldItemType.SECTION] as ISectionRecord[];
    const allActions = otherItems[FormFieldItemType.ACTION] as IFieldRecord[];

    if (showCenterManagedFields === false) {
      // @ts-expect-error TS2322
      form = _.head(Forms.deleteCenterManagedFields([form], allFields, allSections));
    }

    // @ts-expect-error TS18048
    form.fields = Forms.deleteDuplicateFormFieldsWithSameID(form, ctx);

    if (showCenterManagedRules === false) {
      // @ts-expect-error TS18048
      form.fields = Forms.deleteCenterManagedRules(form.fields);
    }

    if (embedFieldProperties) {
      // embed fields properties to get access to 'property' values of form fields

      // @ts-expect-error TS18048
      form.fields = await Forms.embedFieldProperties({
        // @ts-expect-error TS18048
        formFields: form.fields,
        fieldsAndSections: [...allFields, ...allSections, ...allActions],
        ctx,
        skipValues: true,
        prioritizeRole: null,
        includeDeletedFields: false,
        spenderID: ctx.user.ID,
        returnLegacyMileageProperties: true,
        standardSectionsSync,
      });
    }

    if (injectUsersName) {
      // @ts-expect-error TS18048
      form.fields = await Forms.injectUsersForRules(form.fields, ctx.user.orgID, ctx);
    }

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([form], embedFieldProperties)[0]);
  }

  static async createForm(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormCreate,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    if (body.evaluation.actions.length === 0) {
      throw ApiResponse.invalidRequest("evaluation.actions should not be empty");
    }

    if (body.evaluation.conditions.length === 0) {
      throw ApiResponse.invalidRequest("evaluation.conditions should not be empty");
    }

    if (_.isEmpty(body.evaluation.if)) {
      throw ApiResponse.invalidRequest("evaluation.if should not be empty");
    }

    ctx.logger.verbose("Creating new form of type: ", body.type);

    const form = await Forms.createNewFormObject({
      body,
      orgID: ctx.user.orgID,
      ctx,
    });

    ctx.logger.verbose("New form has been created. Form ID: ", form.ID);

    return ApiResponse.ok({ ID: form.ID });
  }

  static async updateForm(request: IRequest, ctx: IContext) {
    const body = request.requestBody;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const standardSectionsSync = _.get(request, "queryParams.standardsectionssync", false);

    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const updaterID = _.get(request, "queryParams.standardsectionssync")
      ? "STANDARD_SECTION_SYNC"
      : ctx.user.orgID;
    const creatorID = _.get(request, "queryParams.standardsectionssync")
      ? "STANDARD_SECTION_SYNC"
      : null;

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormUpdateBody,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const existingForm = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
      creatorID,
    });
    if (!existingForm) {
      ctx.logger.warn("Not found. Invalid formID.", { formID });
      throw ApiResponse.notFound("Invalid formID.");
    }

    // @ts-expect-error TS2345
    const updates = Forms.getUpdates(existingForm, body, standardSectionsSync);

    if (updates) {
      ctx.logger.verbose("Request would change data on the form.", updates);
    } else {
      ctx.logger.verbose(
        "Request would not change any values. We will not write an event to the database.",
      );
      return ApiResponse.noContent();
    }

    ctx.logger.verbose(`Updating form ${existingForm.ID}...`);

    try {
      const updatedForm = await Forms.update({
        orgID: ctx.user.orgID,
        form: existingForm,
        updates,
        eventType: "update",
        ctx,
        updaterID,
      });
      ctx.logger.verbose("Updating form result:", updatedForm);
      return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
    } catch (error) {
      if (isRetryableError(error)) {
        throw ApiResponse.invalidRequest(error as Error);
      }
      throw error;
    }
  }

  static async deleteForm(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const isDraftVersion = _.isEqual(_.get(request, "queryParams.draft", "true"), "true");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    const formsForDelete: IFormRecord[] = await Forms.getByID({
      orgID: ctx.user.orgID,
      formID,
      ctx,
      activeVersion: !isDraftVersion,
    });
    ctx.logger.verbose(`Were found ${formsForDelete.length} forms for removing`);
    if (!formsForDelete || formsForDelete.length === 0) {
      throw ApiResponse.notFound("Invalid formID.");
    }
    if (isDraftVersion) {
      for (const form of formsForDelete) {
        await Forms.hardDelete(ctx.user.orgID, form, ctx);
      }
    } else {
      throw ApiResponse.notImplemented();
    }

    return ApiResponse.noContent();
  }

  static async evaluateForm(request: IRequest, ctx: IContext) {
    const expenseID = _.get(request, "queryParams.expenseid");
    const splitID = _.get(request, "queryParams.splitid");
    const rawFieldItemsLimit = Number(_.get(request, "queryParams.fielditemslimit"));
    const fieldItemsLimit =
      Number.isNaN(rawFieldItemsLimit) || rawFieldItemsLimit <= 0 ? 1000 : rawFieldItemsLimit;
    const skipValues = _.isEqual(_.get(request, "queryParams.skipvalues", "false"), "true");
    const prioritizeRole = _.get(request, "queryParams.prioritizerole", null);
    const supportSections = _.isEqual(_.get(request, "queryParams.sections", "false"), "true");
    const includeFormRefreshFields = Utils.asBool(request?.queryParams?.includeformrefreshfields);

    await LambdaApi.applyUserContext(request, ctx);

    let expense: any;
    if (expenseID) {
      await Utils.retry(
        async () => {
          expense = await Expenses.getByID(ctx, {
            expenseID,
            skipInjection: true,
          });
        },
        (ex) => ex?.code === "TimeoutError",
        3,
      );
      const parentExpenseOrgID = expense?.orgID;
      if (splitID) {
        expense = expense?.splits?.find((split) => split.ID === splitID);
        if (expense && !expense?.orgID) {
          expense.orgID = parentExpenseOrgID;
        }
      }
      if (!expense || expense.orgID !== ctx.user.orgID) {
        throw ApiResponse.notFound("Expense with such expenseID cannot be found");
      }
    } else {
      const body = request.requestBody;

      if (!body) throw ApiResponse.invalidRequest("Request body shouldn't be empty");
      expense = body;
    }
    _.set(expense, "toggles", ctx.user.toggles);

    // @ts-expect-error TS18048
    ctx.params.organization =
      // @ts-expect-error TS18048
      ctx.params.organization || (await Organizations.getOrganization(ctx.user.orgID, ctx, true));

    // @ts-expect-error TS18048
    _.set(expense, "organization", ctx.params.organization);

    let evaluatedForm: IEvaluatedForm;
    try {
      evaluatedForm = await FormsEvaluation.findAndEvaluateUsing({
        ctx,
        expense,
        orgID: ctx.user.orgID,
        fieldItemsLimit,
        skipValues,
        prioritizeRole: prioritizeRole!,
        includeFormRefreshFields,
        supportSections,
      });
    } catch (err) {
      ctx.logger.error("Error while evaluating form", {
        error: CIDError.exposeErrorProperties(err),
      });

      // @ts-expect-error TS18046
      if (err.status === 400) {
        // @ts-expect-error TS18046
        return ApiResponse.invalidRequest(err.message);
      }
      return ApiResponse.serverError(err);
    }

    return ApiResponse.ok(evaluatedForm);
  }

  static async evaluateRuleItems(request: IRequest, ctx: IContext) {
    try {
      const errors = Validators.SchemaValidator.validate(
        request.requestBody,

        // @ts-expect-error TS18048
        ctx.params.OpenAPI.definitions.EvaluateRuleItems,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

      const { ruleItems } = request.requestBody;
      const { showDeleted } = request.requestBody;

      if (!ruleItems.length)
        throw ApiResponse.invalidRequest("Request ruleItems should not be empty.");
      ctx.logger.verbose("Start evaluating rule items: ", { ruleItems });
      const evaluatedRules = await FormsEvaluation.evaluateRuleItems(ctx, ruleItems, showDeleted);
      ctx.logger.verbose("Evaluated rule items: ", { evaluatedRules });
      return ApiResponse.ok(evaluatedRules);
    } catch (error) {
      ctx.logger.error("Invalid evaluate Rule Items: ", { error });

      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(`Invalid evaluate Rule Items: ${error.body}`);
    }
  }

  static async bulkAddFormFields(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const body = request.requestBody;
    const { newFields } = body;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);

    // @ts-expect-error TS2345
    const fieldPosition = Number.parseInt(_.get(request, "queryParams.fieldposition", null));
    const { orgID } = ctx.user;

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.BulkFormFieldAdd,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formToUpdate = await Forms.pickDraftFormAndCleanup({
      orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });
    const fieldsToAdd = [];
    const newFieldsIDs = [];

    for (const newField of newFields) {
      const { referenceID } = newField;

      let field: IFieldRecord;
      if (referenceID) {
        field = await Fields.getByID({ orgID, fieldID: referenceID, ctx });
        if (!field) {
          ctx.logger.warn("Field with such ID doesn't exist: ", { referenceID });
          throw ApiResponse.invalidRequest("Invalid referenceID.");
        }
      }

      if (
        // @ts-expect-error TS2454
        field &&
        Forms.isFieldLocked({
          lockedFields: formToUpdate.lockedFields,
          fieldId: referenceID,
          ctx,
          formID: formToUpdate.ID,
        })
      ) {
        ctx.logger.warn("The field is locked in the form.", { referenceID });
        throw ApiResponse.invalidRequest("Invalid referenceID.");
      }

      // @ts-expect-error TS2454
      const formField: IFormField = Forms.createNewFormField(newField, field);

      // @ts-expect-error TS2345
      fieldsToAdd.push(formField);

      // @ts-expect-error TS2345
      newFieldsIDs.push(formField.ID);
    }

    if (!formToUpdate) {
      throw ApiResponse.notFound("Invalid formID.");
    }
    let updatedForm = await Forms.addFieldsToForm({
      orgID,
      form: formToUpdate,
      formFields: fieldsToAdd,
      ctx,
    });

    if (!_.isNaN(fieldPosition)) {
      // @ts-expect-error TS18048
      const fieldIDs = updatedForm.fields.slice(0, -newFieldsIDs.length).map(({ ID }) => ID);
      fieldIDs.splice(fieldPosition, 0, ...newFieldsIDs);

      // @ts-expect-error TS18048
      updatedForm = await Forms.updateFieldsOrder({ orgID, form: updatedForm, fieldIDs, ctx });
    }

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async addFormField(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const body = request.requestBody;
    const { referenceID } = body;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);

    // @ts-expect-error TS2345
    const fieldPosition = Number.parseInt(_.get(request, "queryParams.fieldposition", null));
    const { orgID } = ctx.user;

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormFieldAdd,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    let field: IFieldRecord;
    if (referenceID) {
      field = await Fields.getByID({ orgID, fieldID: referenceID, ctx });
      if (!field) {
        ctx.logger.warn("Field with such ID doesn't exist: ", { referenceID });
        throw ApiResponse.invalidRequest("Invalid referenceID.");
      }
    }

    const formToUpdate = await Forms.pickDraftFormAndCleanup({
      orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });

    if (
      // @ts-expect-error TS2454
      field &&
      Forms.isFieldLocked({
        lockedFields: formToUpdate.lockedFields,
        fieldId: referenceID,
        ctx,
        formID: formToUpdate.ID,
      })
    ) {
      ctx.logger.warn("The field is locked in the form.", { referenceID });
      throw ApiResponse.invalidRequest("Invalid referenceID.");
    }

    // @ts-expect-error TS2454
    const formField: IFormField = Forms.createNewFormField(body, field);

    if (!formToUpdate) {
      throw ApiResponse.notFound("Invalid formID.");
    }
    let updatedForm = await Forms.addFieldToForm({ orgID, form: formToUpdate, formField, ctx });

    if (!_.isNaN(fieldPosition)) {
      // @ts-expect-error TS18048
      const fieldIDs = updatedForm.fields.slice(0, -1).map(({ ID }) => ID);
      fieldIDs.splice(fieldPosition, 0, formField.ID);

      // @ts-expect-error TS18048
      updatedForm = await Forms.updateFieldsOrder({ orgID, form: updatedForm, fieldIDs, ctx });
    }

    // remove center managed rules

    // @ts-expect-error TS18048
    updatedForm.fields = Forms.deleteCenterManagedRules(updatedForm.fields);

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async deleteFormField(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });
    if (
      Forms.isFieldLocked({
        lockedFields: formForUpdate.lockedFields,
        fieldId: fieldID,
        ctx,
        formID: formForUpdate.ID,
      })
    ) {
      ctx.logger.warn("The field is locked in the form.", { fieldID });
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }
    const updatedForm = await Forms.removeFieldFromForm({
      ctx,
      orgID: ctx.user.orgID,
      form: formForUpdate,
      fieldID,
    });

    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async addFormFieldRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const formFieldRuleBody = request.requestBody;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      formFieldRuleBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormFieldRuleInput,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });

    if (!formForUpdate) {
      ctx.logger.warn("Invalid formID.", { formID });
      throw ApiResponse.notFound("Invalid formID.");
    }

    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: true,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });
    // embed fields properties to get access to 'property' values of form fields
    const formForUpdateWithEmbeddedFields = _.cloneDeep(formForUpdate);
    formForUpdateWithEmbeddedFields.fields = await Forms.embedFieldProperties({
      formFields: formForUpdateWithEmbeddedFields.fields,
      fieldsAndSections: allFields,
      ctx,
      skipValues: true,
      prioritizeRole: null,
      includeDeletedFields: false,
      spenderID: ctx.user.ID,
    });

    const existingFormFields: IFormField[] = formForUpdateWithEmbeddedFields.fields || [];

    // @ts-expect-error TS2322
    const fieldToUpdate: IFormField | null = existingFormFields.find(
      (field) => field.ID === fieldID,
    );
    if (!fieldToUpdate) {
      ctx.logger.warn(`The field ${fieldID} doesn't exist in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    if (
      Forms.isFieldLocked({
        lockedFields: formForUpdateWithEmbeddedFields.lockedFields,
        fieldId: fieldID,
        ctx,
        formID: formForUpdate.ID,
      }) &&
      !fieldToUpdate.isRuleManagementAllowedWhenLocked
    ) {
      ctx.logger.warn(`The field ${fieldID} is locked in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    // validate rule body
    const ruleErrors = Forms.validateFormFieldRule({
      form: formForUpdateWithEmbeddedFields,
      field: fieldToUpdate,
      allFields,
      rule: formFieldRuleBody,
    });
    if (ruleErrors.length) {
      ctx.logger.warn("Invalid rule body.", { ruleErrors });
      const firstError = _.head(ruleErrors);

      // @ts-expect-error TS18048
      throw ApiResponse.invalidRequest(`Invalid rule body: ${firstError.message}.`);
    }

    const updatedForm = await Forms.addRuleToFormField({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      formField: fieldToUpdate,
      rule: formFieldRuleBody,
      ctx,
    });

    // remove center managed field
    const sansCenterManaged = _.head(
      Forms.deleteCenterManagedFields([updatedForm], allFields, allSections),
    );
    // remove center managed rules

    // @ts-expect-error TS18048
    sansCenterManaged.fields = Forms.deleteCenterManagedRules(sansCenterManaged.fields);
    if (injectUsersName) {
      // @ts-expect-error TS18048
      sansCenterManaged.fields = await Forms.injectUsersForRules(
        // @ts-expect-error TS18048
        sansCenterManaged.fields,
        ctx.user.orgID,
        ctx,
      );
    }

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([sansCenterManaged], false)[0]);
  }

  static async updateFormFieldRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;

    // @ts-expect-error TS2339
    const { ruleID } = request.pathParams;
    const formFieldRuleBody = request.requestBody;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }

    const errors = Validators.SchemaValidator.validate(
      formFieldRuleBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormFieldRuleInput,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formToUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });

    if (!formToUpdate) {
      ctx.logger.warn("Invalid formID.", { formID });
      throw ApiResponse.notFound("Invalid formID.");
    }

    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: true,
    });
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });
    // embed fields properties to get access to 'property' values of form fields
    const formForUpdateWithEmbededFields = _.cloneDeep(formToUpdate);
    formForUpdateWithEmbededFields.fields = await Forms.embedFieldProperties({
      formFields: formForUpdateWithEmbededFields.fields,
      fieldsAndSections: allFields,
      ctx,
      skipValues: true,
      prioritizeRole: null,
      includeDeletedFields: false,
      spenderID: ctx.user.ID,
    });

    const existingFormFields: IFormField[] = formForUpdateWithEmbededFields.fields || [];

    // @ts-expect-error TS2322
    const fieldToUpdate: IFormField | null = existingFormFields.find(
      (field) => field.ID === fieldID,
    );
    if (!fieldToUpdate) {
      ctx.logger.warn(`The field ${fieldID} doesn't exist in the form.`);
      throw ApiResponse.notFound("Invalid fieldID.");
    }

    if (
      Forms.isFieldLocked({
        lockedFields: formToUpdate.lockedFields,
        fieldId: fieldID,
        ctx,
        formID: formToUpdate.ID,
      }) &&
      !fieldToUpdate.isRuleManagementAllowedWhenLocked
    ) {
      ctx.logger.warn(`The field ${fieldID} is locked in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    if (!_.isArray(fieldToUpdate.rules) || _.isEmpty(fieldToUpdate.rules)) {
      ctx.logger.warn(`The field ${fieldID} does not have rules.`);
      throw ApiResponse.notFound("Invalid ruleID.");
    }

    const ruleToUpdate = fieldToUpdate.rules.find((rule) => rule.ID === ruleID);
    if (!ruleToUpdate) {
      ctx.logger.warn(`The rule ${ruleID} doesn't exist in the field.`);
      throw ApiResponse.notFound("Invalid ruleID.");
    }

    // validate rule body
    const ruleErrors = Forms.validateFormFieldRule({
      form: formForUpdateWithEmbededFields,
      field: fieldToUpdate,
      allFields,
      rule: formFieldRuleBody,
    });
    if (ruleErrors.length) {
      ctx.logger.warn("Invalid rule body.", { ruleErrors });
      const firstError = _.head(ruleErrors);

      // @ts-expect-error TS18048
      throw ApiResponse.invalidRequest(`Invalid rule body: ${firstError.message}.`);
    }

    // add rule ID
    formFieldRuleBody.ID = ruleID;

    const updatedForm = await Forms.updateFormFieldRule({
      orgID: ctx.user.orgID,
      form: formToUpdate,
      formField: fieldToUpdate,
      ruleToUpdate: formFieldRuleBody,
      ctx,
    });

    // remove center managed fields
    const sansCenterManaged = _.head(
      Forms.deleteCenterManagedFields([updatedForm], allFields, allSections),
    );
    // remove center managed rules

    // @ts-expect-error TS18048
    sansCenterManaged.fields = Forms.deleteCenterManagedRules(sansCenterManaged.fields);
    if (injectUsersName) {
      // @ts-expect-error TS18048
      sansCenterManaged.fields = await Forms.injectUsersForRules(
        // @ts-expect-error TS18048
        sansCenterManaged.fields,
        ctx.user.orgID,
        ctx,
      );
    }

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([sansCenterManaged], false)[0]);
  }

  static async deleteFormFieldRule(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;

    // @ts-expect-error TS2339
    const { ruleID } = request.pathParams;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", { formID });
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", { fieldID });
      throw ApiResponse.parameterRequired("fieldID");
    }

    if (!ruleID) {
      ctx.logger.warn("Missing required parameter 'ruleID'.", { ruleID });
      throw ApiResponse.parameterRequired("ruleID");
    }
    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: true,
      showCenterManagedFields: true,
    });

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });

    if (!formForUpdate) {
      ctx.logger.warn("Invalid formID.", { formID });
      throw ApiResponse.notFound("Invalid formID.");
    }

    const fieldToUpdate: IFormField | null = formForUpdate.fields.find(
      (field) => field.ID === fieldID,
    );
    if (!fieldToUpdate) {
      ctx.logger.warn(`The field ${fieldID} doesn't exist in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    if (
      Forms.isFieldLocked({
        lockedFields: formForUpdate.lockedFields,
        fieldId: fieldID,
        ctx,
        formID: formForUpdate.ID,
      }) &&
      !fieldToUpdate.isRuleManagementAllowedWhenLocked
    ) {
      ctx.logger.warn(`The field ${fieldID} is locked in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    if (!_.isArray(fieldToUpdate.rules) || _.isEmpty(fieldToUpdate.rules)) {
      ctx.logger.warn(`The field ${fieldID} doesn't have rules.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    const ruleToDelete = fieldToUpdate.rules.find((rule) => rule.ID === ruleID);
    if (!ruleToDelete) {
      ctx.logger.warn(`The field ${fieldID} doesn't have rule ${ruleID}.`);
      throw ApiResponse.invalidRequest("Invalid ruleID.");
    }

    let updatedForm = await Forms.deleteFormFieldRule({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      formField: fieldToUpdate,
      ruleToDelete,
      ctx,
    });
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });

    // remove center managed fields before returning

    // @ts-expect-error TS2322
    updatedForm = _.head(Forms.deleteCenterManagedFields([updatedForm], allFields, allSections));
    // remove center managed rules before returning

    // @ts-expect-error TS2345
    updatedForm.fields = Forms.deleteCenterManagedRules(updatedForm.fields);
    if (injectUsersName) {
      updatedForm.fields = await Forms.injectUsersForRules(updatedForm.fields, ctx.user.orgID, ctx);
    }
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async updateFieldRulesOrder(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const rulesOrderBody = request.requestBody;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const injectUsersName = _.isEqual(_.get(request, "queryParams.injectusers", "false"), "true");

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", formID);
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", fieldID);
      throw ApiResponse.parameterRequired("fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      rulesOrderBody,

      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldRulesOrderUpdate,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });

    if (!formForUpdate) {
      ctx.logger.warn("Invalid formID.", formID);
      throw ApiResponse.notFound("Invalid formID.");
    }

    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: true,
      showCenterManagedFields: true,
    });

    const fieldToUpdate: IFormField | null = formForUpdate.fields.find(
      (field) => field.ID === fieldID,
    );
    if (!fieldToUpdate) {
      ctx.logger.warn(`The field ${fieldID} doesn't exist in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    if (
      Forms.isFieldLocked({
        lockedFields: formForUpdate.lockedFields,
        fieldId: fieldID,
        ctx,
        formID: formForUpdate.ID,
      }) &&
      !fieldToUpdate.isRuleManagementAllowedWhenLocked
    ) {
      ctx.logger.warn(`The field ${fieldID} is locked in the form.`);
      throw ApiResponse.invalidRequest("Invalid fieldID.");
    }

    const { ruleIDs } = rulesOrderBody;

    // add centerManagedRulesIDs not in ruleIDs to top of rules list, centerManaged rules shouldn't change the order
    const centerManagedRulesIDs =
      fieldToUpdate?.rules?.filter((rule) => rule.isCenterManaged).map((rule) => rule.ID) || [];

    const allRuleIDs = _.uniq([...centerManagedRulesIDs, ...ruleIDs]);

    if (!Forms.isFormFieldHasRules(fieldToUpdate, allRuleIDs, ctx)) {
      throw ApiResponse.invalidRequest("Invalid ruleIDs");
    }

    let updatedForm = await Forms.updateFormFieldRulesOrder({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      formFieldID: fieldToUpdate.ID,
      ruleIDs: allRuleIDs,
      ctx,
    });
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });

    // remove center managed fields before returning

    // @ts-expect-error TS2322
    updatedForm = _.head(Forms.deleteCenterManagedFields([updatedForm], allFields, allSections));
    // remove center managed rules before returning

    // @ts-expect-error TS2345
    updatedForm.fields = Forms.deleteCenterManagedRules(updatedForm.fields);
    if (injectUsersName) {
      updatedForm.fields = await Forms.injectUsersForRules(updatedForm.fields, ctx.user.orgID, ctx);
    }
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async activateDraftForm(request: IRequest, ctx: IContext) {
    try {
      // @ts-expect-error TS2339
      const { formID } = request.pathParams;
      const createdDateTime = _.get(request, "queryParams.createddatetime", null);
      const standardSectionsSync = _.get(request, "queryParams.standardsectionssync", false);
      const orgID = ctx.user.hasRole(RoleCode.CR)
        ? _.get(request, "queryParams.orgid") || ctx.user.orgID
        : ctx.user.orgID;

      if (!formID) {
        ctx.logger.warn("Missing required parameter 'formID'.", formID);
        throw ApiResponse.parameterRequired("formID");
      }

      const newForm = await Forms.activateForm({
        formID,
        orgID,
        createdDateTime,
        ctx,
        standardSectionsSync,
      });

      // @ts-expect-error TS2322
      return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([newForm], false)[0]);
    } catch (err) {
      if (isRetryableError(err)) {
        ctx.params!.LambdaServiceRequest!.decrementRetryCount!(request);
        return await API.activateDraftForm(request, ctx);
      }
      throw err;
    }
  }

  static async updateOrderFields(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;
    const body = request.requestBody;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", formID);
      throw ApiResponse.parameterRequired("formID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FieldsOrderUpdate,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });
    const { fieldIDs } = body;

    const allSections = await Sections.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: true,
    });

    if (
      !Forms.isFormHasFields({
        formFields: formForUpdate.fields,
        fieldIDs,
        ctx,
        formOrSectionID: formForUpdate.ID,
      })
    ) {
      throw ApiResponse.invalidRequest("Invalid fieldID");
    }
    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
    });
    let updatedForm = await Forms.updateFieldsOrder({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      fieldIDs,
      ctx,
      allFields,
    });

    // remove center managed fields before returning
    if (!showCenterManagedFields) {
      // @ts-expect-error TS2322
      updatedForm = _.head(Forms.deleteCenterManagedFields([updatedForm], allFields, allSections));
    }
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async updateFormField(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { formID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const body = request.requestBody;

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", formID);
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", fieldID);
      throw ApiResponse.parameterRequired("fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormFieldUpdate,
    );

    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });
    if (
      !Forms.isFormHasFields({
        formFields: formForUpdate.fields,
        fieldIDs: [fieldID],
        ctx,
        formOrSectionID: formForUpdate.ID,
      })
    ) {
      throw ApiResponse.invalidRequest("Invalid fieldID");
    }
    const { isRequired, isVisible } = body;

    const updatedForm = await Forms.updateFormFieldState({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      fieldID,
      updatedProps: {
        isRequired,
        isVisible,
      },
      ctx,
    });

    // @ts-expect-error TS2322
    return ApiResponse.ok(Forms.convertRecordsToAnApiObjects([updatedForm], false)[0]);
  }

  static async updateFieldDecorations(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("Updating decorations property of the field", request);

    // @ts-expect-error TS2339
    const { formID, fieldID } = request.pathParams;
    const createdDateTime = _.get(request, "queryParams.createddatetime", null);
    const embedFieldProperties = _.isEqual(
      _.get(request, "queryParams.embedfieldproperties", "false"),
      "true",
    );
    const body = request.requestBody;

    ctx.logger.verbose("Validating the request...");

    if (!formID) {
      ctx.logger.warn("Missing required parameter 'formID'.", formID);
      throw ApiResponse.parameterRequired("formID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", fieldID);
      throw ApiResponse.parameterRequired("fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.FormFieldDecoration,
    );

    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const formForUpdate = await Forms.pickDraftFormAndCleanup({
      orgID: ctx.user.orgID,
      formID,
      // @ts-expect-error TS2345
      createdDateTime,
      ctx,
    });
    if (
      !Forms.isFormHasFields({
        formFields: formForUpdate.fields,
        fieldIDs: [fieldID],
        ctx,
        formOrSectionID: formForUpdate.ID,
      })
    ) {
      throw ApiResponse.invalidRequest("Invalid fieldID");
    }
    const newData = Object.keys(body)

      .filter(
        (property) =>
          // @ts-expect-error TS18048
          property in ctx.params.OpenAPI.definitions.FormFieldDecoration.properties,
      )
      .reduce((prev, item) => {
        prev[item] = body[item];
        return prev;
      }, {});

    const updatedForm = await Forms.updateFormFieldDecorations({
      orgID: ctx.user.orgID,
      form: formForUpdate,
      fieldID,
      updatedProps: newData,
      ctx,
    });

    const allFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: true,
    });
    if (embedFieldProperties) {
      // embed fields properties to get access to 'property' values of form fields
      updatedForm.fields = await Forms.embedFieldProperties({
        // @ts-expect-error TS2345
        formFields: updatedForm.fields,
        fieldsAndSections: allFields,
        ctx,
        skipValues: true,
        prioritizeRole: null,
        includeDeletedFields: false,
        spenderID: ctx.user.ID,
      });
    }

    return ApiResponse.ok(
      Forms.convertRecordsToAnApiObjects([updatedForm], embedFieldProperties)[0],
    );
  }

  static async getSections(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2322
    const showCenterManagedSections: boolean = _.get(
      request,
      "queryParams.showcentermanagedsections",
      false,
    );
    const standardSectionsSync = _.get(request, "queryParams.standardsectionssync", false);
    let { orgID } = ctx.user;
    if (ctx.user.hasRole(RoleCode.CR)) {
      orgID = _.get(request, "queryParams.orgid") || orgID;
    }

    // ignore standard org sections on get sections for standard sections sync
    // TODO: Merge these two calls into one in the future

    const allSections = await Sections.getByOrgID({
      orgID,
      ctx,
      showDeleted: false,
      showCenterManagedFields: showCenterManagedSections,
      // @ts-expect-error TS2345
      standardSectionsSync,
      ignoreStandardItems: standardSectionsSync ? true : false,
    });

    const allFields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted: false,
      insertListItems: false,
      showCenterManagedFields: true,
      insertVisibilityRules: false,
      // @ts-expect-error TS2345
      standardSectionsSync,
    });
    let allActionFields = [];
    let allMessageFields = [];
    if (standardSectionsSync) {
      // Merge these too

      // @ts-expect-error TS2322
      allActionFields = await Actions.getByOrgID({
        orgID,
        ctx,
        showDeleted: false,
        showCenterManagedFields: true,
      });

      // @ts-expect-error TS2322
      allMessageFields = await Messages.getByOrgID({
        ctx,
        orgID,
        showDeleted: false,
        showCenterManagedFields: true,
      });
    }
    const res = allSections.map((section) =>
      Sections.convertRecordsToAnApiObjects(section, [
        ...allFields,
        ...allActionFields,
        ...allMessageFields,
        ...allSections,
      ]),
    );

    return ApiResponse.ok(res);
  }

  static async updateSectionField(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { sectionID } = request.pathParams;

    // @ts-expect-error TS2339
    const { fieldID } = request.pathParams;
    const { orgID } = ctx.user;
    const body = request.requestBody;

    ctx.logger.verbose("Validating the request...");

    if (!sectionID) {
      ctx.logger.warn("Missing required parameter 'sectionID'.", sectionID);
      throw ApiResponse.parameterRequired("sectionID");
    }

    if (!fieldID) {
      ctx.logger.warn("Missing required parameter 'fieldID'.", fieldID);
      throw ApiResponse.parameterRequired("fieldID");
    }
    const field = await Fields.getByID({ orgID, fieldID, ctx });
    if (!field) {
      ctx.logger.error(`Can't find field ${fieldID}`);
      throw ApiResponse.invalidRequest("Invalid fieldID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      ctx?.params?.OpenAPI.definitions.SectionFieldUpdateBody,
    );

    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const section = await Sections.getByID(ctx, sectionID);

    // @ts-expect-error TS18048
    const sectionField = section.fields.find((f) => f.ID === fieldID || f.referenceID === fieldID);

    if (!sectionField) {
      ctx.logger.error(`The section does not have a field with ${fieldID} fieldID`);
      throw ApiResponse.invalidRequest("Invalid fieldID");
    }

    if (section?.orgID === orgID) {
      await Sections.updateSectionFieldState({
        ctx,
        orgID,
        section,
        fieldID,
        updatedProps: body,
      });
    } else {
      sectionField.isRequired = body.isRequired;
      await Sections.create({ ctx, orgID, section });
    }

    return ApiResponse.noContent();
  }

  static async getActionByID(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const actionID = _.get(request, "pathParams.actionID");
    if (!actionID) throw ApiResponse.parameterRequired("actionID");
    ctx.logger.verbose(`Getting action ${actionID}...`);
    const action = await Actions.getByID(ctx, actionID);
    if (!action) {
      ctx.logger.warn("Action does not exist in the system.");
      throw ApiResponse.notFound();
    }

    return ApiResponse.ok(action);
  }

  static async createAction(request: IRequest, ctx: IContext) {
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.ActionCreate,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    if (!ctx.user.hasRole(RoleCode.CR) && body.property) {
      throw ApiResponse.invalidRequest("The property is forbidden");
    }

    // Field property will always be unique based on appended ID.
    const newAction = Actions.generateActionObject(body, ctx.user.orgID, ctx);

    ctx.logger.verbose("Creating new action with name: ", newAction.name);

    const createdAction = await Actions.create(newAction, ctx.user.orgID, ctx);

    return ApiResponse.ok({ ID: createdAction.ID });
  }

  // @ts-expect-error TS2366
  static async updateAction(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    //Validate the request...
    ctx.logger.verbose("Validating the request...");
    const body = request.requestBody;

    const actionID = request?.pathParams?.actionID;

    const orgID = _.get(request, "queryParams.orgid") || ctx.user.orgID;

    if (!actionID) {
      ctx.logger.warn("Missing required parameter 'actionID'.", actionID);
      throw ApiResponse.parameterRequired("actionID");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.ActionItem,
    );
    if (errors.length !== 0) {
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    }

    const action: IActionRecord = await Actions.getByID(ctx, actionID);
    if (!action) {
      ctx.logger.warn("Not found. Invalid actionID.", actionID);
      throw ApiResponse.notFound("Invalid actionID.");
    }

    const updates = Actions.getUpdates(action, body);

    if (updates) {
      try {
        await Actions.update({
          orgID,
          action,
          updates,
          eventType: "update",
          ctx,
        });
        return ApiResponse.noContent();
      } catch (error) {
        if (isRetryableError(error)) {
          throw ApiResponse.invalidRequest(error as Error);
        }
      }
    } else {
      ctx.logger.verbose(
        "Request would not change any values. We will not write an event to the database.",
      );
      return ApiResponse.noContent();
    }
  }

  static async updateSection(request: IRequest, ctx: IContext) {
    // @ts-expect-error TS2339
    const { sectionID } = request.pathParams;
    const orgID = _.get(request, "queryParams.orgid") || ctx.user.orgID;
    const updaterID = _.get(request, "queryParams.standardsectionssync")
      ? "STANDARD_SECTION_SYNC"
      : ctx.user.orgID;
    const body = request.requestBody;

    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden(
        `Caller is not CR. Update section for the orgID ${orgID} is not allowed`,
      );
    }

    ctx.logger.verbose("Validating the request...", body);

    if (!sectionID) {
      ctx.logger.warn("Missing required parameter 'sectionID'.", sectionID);
      throw ApiResponse.parameterRequired("sectionID");
    }

    if (!body) {
      ctx.logger.warn("Missing required parameter 'body'.", body);
      throw ApiResponse.parameterRequired("body");
    }

    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.SectionUpdateBody,
    );

    if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);

    const section = await Sections.getByID(ctx, sectionID);

    await Sections.update({
      ctx,
      orgID,
      section,
      updates: body,
      eventType: "update",
      updaterID,
    });

    return ApiResponse.noContent();
  }

  static async runAction(request: IRequest, ctx: IContext): Promise<any> {
    // @ts-expect-error TS2339
    const { actionID } = request.pathParams;
    if (!actionID) {
      throw ApiResponse.parameterRequired("actionID");
    }
    const body = _.get(request, "requestBody", null);
    const action = await Actions.getByID(ctx, actionID);
    if (!action) {
      throw ApiResponse.notFound();
    }
    const definition = action?.definition;
    if (!definition) {
      throw ApiResponse.notImplemented();
    }
    const result = await Actions.run(definition, body, ctx).catch((err) => {
      const errMsg = `Failed to run action ${actionID}`;
      ctx.logger.error(errMsg, { error: err });

      if (ApiResponse.isApiResponse(err)) {
        // If we are already an APIResponse that should bubble up
        throw err;
      }
      if ([400, 404].includes(err.status)) {
        throw err;
      }
      throw new Error(errMsg);
    });
    return ApiResponse.ok({
      actionID,
      result,
    });
  }

  static async getActions(request: IRequest, ctx: IContext) {
    const showDeleted = _.isEqual(_.get(request, "queryParams.showdeleted", "true"), "true");
    const showCenterManagedFields = _.isEqual(
      _.get(request, "queryParams.showcentermanagedfields", "false"),
      "true",
    );
    const orgID = _.get(request, "queryParams.orgid") || ctx.user.orgID;
    const actions = await Actions.getByOrgID({ orgID, ctx, showDeleted, showCenterManagedFields });
    return ApiResponse.ok(actions);
  }

  static getStandardFields() {
    return ApiResponse.ok(standardFields);
  }

  static getStandardActions() {
    return ApiResponse.ok(standardActions);
  }

  //endregion

  //region Utils endpoints
  static async syncStandardItems(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = _.get(request, "queryParams.orgid", standardItemsOrgID) as string;

    const dryRun = Utils.asBool(_.get(request, "queryParams.dryRun", false));
    const body = _.get(request, "requestBody", null);
    if (!body) {
      throw ApiResponse.invalidRequest("The body is missing");
    }

    try {
      const response = await StandardItems.sync({
        ctx,
        orgID,
        dryRun,
        standardFieldPropertiesToCheck: body.fields,
        standardActionPropertiesToCheck: body.actions,
        standardMessagePropertiesToCheck: body.messages,
      });
      return ApiResponse.ok(response);
    } catch (err) {
      ctx.logger.error("Failed to sync standard fields", {
        error: CIDError.exposeErrorProperties(err),
      });
      return ApiResponse.serverError(err);
    }
  }
  //endregion
}
