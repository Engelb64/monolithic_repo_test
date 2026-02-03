import _ from "lodash";

import { Utils, type IContext, type IPaginatedResponse } from "@core/common";

import {
  type IField,
  type IListItem,
  type IListItemsFilter,
  type StandardAction,
  type StandardField,
} from "./IField";
import type {
  AddOrReplaceFieldVisibilityRuleInput,
  CreateFieldInput,
  DeleteFieldVisibilityRuleInput,
  DeleteListItemInput,
  EvaluateFormInput,
  GetExpenseFieldsInput,
  GetListItemByIDInput,
  GetListItemsByFieldIDInput,
  GetListItemsListByFieldIDInput,
  ListItemsInput,
  ReactiveListItemsInput,
  RunActionInput,
  SearchListItemsInput,
  UpdateActionInput,
  UpdateFieldInput,
  UpdateListItemInput,
} from "./types";

export class Forms {
  static evaluateForm(
    ctx: IContext,
    { expenseID, expenseBody, prioritizeRole, skipValues, sections }: EvaluateFormInput,
  ): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/expense/evaluation",
      ctx,
    );
    request.queryParams = {};
    if (expenseID) {
      request.queryParams.expenseid = expenseID;
    } else {
      request.body = expenseBody;
    }
    if (sections) {
      request.queryParams.sections = sections;
    }
    if (prioritizeRole) {
      request.queryParams.prioritizerole = prioritizeRole;
    }
    if (_.isBoolean(skipValues)) {
      request.queryParams.skipvalues = skipValues;
    }
    return request.send();
  }

  static getListItemByID(
    ctx: IContext,
    { listItemID, fieldID, showDeleted = false }: GetListItemByIDInput,
  ): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );
    request.pathParams = { listItemID, fieldID };
    request.queryParams = { showdeleted: showDeleted };
    return request.send();
  }

  static getListItemsByFieldID(
    ctx: IContext,
    { fieldID, filters, orgID }: GetListItemsByFieldIDInput,
  ): Promise<IPaginatedResponse<any>> {
    const {
      limit = 100,
      showDeleted = false,
      showHidden = true,
      offset,
      contains,
      ruleIDs,
    } = filters ?? {};

    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/{fieldID}/values",
      ctx,
    );
    request.pathParams = { fieldID };
    request.queryParams = {};
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    if (limit) request.queryParams.limit = limit;
    if (showDeleted) request.queryParams.showdeleted = showDeleted;
    if (showHidden) request.queryParams.showhidden = showHidden;
    if (offset) request.queryParams.offset = offset;
    if (contains) request.queryParams.contains = contains;
    if (ruleIDs) request.queryParams.ruleids = ruleIDs;
    return request.send();
  }

  static getFieldItemsByProperty(
    ctx: IContext,
    property: string,
    filters?: IListItemsFilter,
  ): Promise<IPaginatedResponse<any>> {
    const {
      limit = 100,
      showDeleted = false,
      showHidden,
      showCenterManagedFields,
      offset,
    } = filters ?? {};
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/values", ctx);
    request.queryParams = { property };
    if (limit) request.queryParams.limit = limit;
    if (showDeleted) request.queryParams.showdeleted = showDeleted;
    if (showHidden) request.queryParams.showhidden = showHidden;
    if (showCenterManagedFields)
      request.queryParams.showcentermanagedfields = showCenterManagedFields;
    if (offset) request.queryParams.offset = offset;
    return request.send();
  }

  static getListItemByItemID(ctx: IContext, listItemID: string | null): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/values/{listItemID}",
      ctx,
    );
    request.pathParams = { listItemID: listItemID ?? "" };
    return request.send();
  }

  static async getExpenseFields(
    ctx: IContext,
    {
      filter,
      sort,
      insertListItems = false,
      showDeleted = false,
      orgID,
      showCenterManagedFields = false,
      returnUpdatedVisibilityRuleFields = false,
      insertBusinessPurposeItemsForUserID,
    }: GetExpenseFieldsInput,
  ): Promise<IField[]> {
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/fields", ctx);
    request.pathParams = {};
    request.queryParams = {
      filter,
      sort,
      insertlistitems: insertListItems,
      showdeleted: showDeleted,
      showcentermanagedfields: showCenterManagedFields,
      returnupdatedvisibilityrulefields: returnUpdatedVisibilityRuleFields,
      insertbusinesspurposeitemsforuserid: insertBusinessPurposeItemsForUserID,
    };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static getExpenseFieldByID(ctx: IContext, fieldID: string, orgID: string): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/{fieldID}",
      ctx,
    );
    request.pathParams = { fieldID };
    request.queryParams = {};
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static evaluateRulesItems(ctx: IContext, ruleItems: any[], isDeleted?: boolean): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/ruleitems/evaluation",
      ctx,
    );
    request.body = { ruleItems, isDeleted };
    return request.send();
  }

  static searchListItems(
    ctx: IContext,
    { searchParams, showDeleted, orgID, ignoreCase }: SearchListItemsInput,
  ): Promise<IListItem[]> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/values/search",
      ctx,
    );
    request.body = searchParams;
    if (_.isBoolean(showDeleted)) {
      request.queryParams = {
        showdeleted: showDeleted,
      };
    }
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    if (ignoreCase) {
      _.set(request, "queryParams.ignorecase", ignoreCase);
    }
    return request.send();
  }

  static createListItems(ctx: IContext, { fieldID, values, orgID }: ListItemsInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/fields/{fieldID}/values",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = {
      values,
    };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static updateListItems(ctx: IContext, { fieldID, values, orgID }: ListItemsInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = {
      listItems: values,
    };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static updateListItem(ctx: IContext, { fieldID, listItemID, body, orgID }: UpdateListItemInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );
    request.pathParams = { fieldID, listItemID };
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static getListItemsListByFieldID(
    ctx: IContext,
    { fieldID, body, orgID }: GetListItemsListByFieldIDInput,
  ) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/fields/{fieldID}/values/list",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static deleteListItem(ctx: IContext, { fieldID, listItemID, orgID }: DeleteListItemInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "DELETE",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );
    request.pathParams = { fieldID, listItemID };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static reactiveListItems(
    ctx: IContext,
    { fieldID, listItemIDs, isDeleted, orgID }: ReactiveListItemsInput,
  ) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/status",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = {
      isDeleted,
      listItemIDs,
    };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async updateField(
    ctx: IContext,
    { fieldID, updates, orgID }: UpdateFieldInput,
  ): Promise<undefined> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = updates;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async createField(
    ctx: IContext,
    { body, orgID, standardFieldsSync }: CreateFieldInput,
  ): Promise<{ ID: string }> {
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "POST", "/v3.0/fields", ctx);
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    if (standardFieldsSync) {
      _.set(request, "queryParams.standardFieldsSync", standardFieldsSync);
    }
    return request.send();
  }

  static exportListItems(ctx: IContext, fieldID: string) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/{fieldID}/values/export",
      ctx,
    );
    request.pathParams = { fieldID };
    return request.send();
  }

  static addOrReplaceFieldVisibilityRule(
    ctx: IContext,
    { fieldID, body, orgID }: AddOrReplaceFieldVisibilityRuleInput,
  ) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/fields/{fieldID}/visibilityRules",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static deleteFieldVisibilityRule(
    ctx: IContext,
    { fieldID, listItemID, ruleID }: DeleteFieldVisibilityRuleInput,
  ) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "DELETE",
      "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}",
      ctx,
    );
    request.pathParams = {
      fieldID,
      ruleID,
    };
    request.body = {
      listItemIDs: [listItemID],
    };
    return request.send();
  }

  static async getStandardFields(ctx: IContext, orgID?: string): Promise<StandardField[]> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/standard-fields/private",
      ctx,
    );
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async getStandardActions(ctx: IContext, orgID?: string): Promise<StandardAction[]> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/standard-actions/private",
      ctx,
    );
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async getActionByID(ctx: IContext, actionID: string, orgID?: string) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/actions/{actionID}",
      ctx,
    );
    request.pathParams = { actionID };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async getActionsByOrg(ctx: IContext, orgID?: string) {
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/actions", ctx);
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async createAction(ctx: IContext, body: any, orgID?: string): Promise<{ ID: string }> {
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "POST", "/v3.0/actions", ctx);
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async updateAction(ctx: IContext, { actionID, body, orgID }: UpdateActionInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/actions/{actionID}",
      ctx,
    );
    request.body = body;
    request.pathParams = { actionID };
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }

  static async runAction(ctx: IContext, { actionID, body, orgID }: RunActionInput) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/actions/{actionID}",
      ctx,
      {},
    );
    request.pathParams = { actionID };
    request.body = body;
    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }
    return request.send();
  }
}

export {
  Status,
  type IFormFieldEvaluation,
  type IFormOrFieldRecord,
  CanBeUsedOnType,
  DistanceModeType,
  FieldUIType,
  FieldValueType,
  FormFieldItemType,
  ValuesDataSource,
  type IAction,
  type IFieldEvaluation,
  type IFieldRecord,
  type IFieldValue,
  type IField,
  type IListItem,
  type IListItemsFilter,
  type ISearchListItemParams,
  type StandardField,
} from "./IField";
