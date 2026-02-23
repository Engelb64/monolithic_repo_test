/* eslint max-params: 0 */
import * as _ from "lodash";
import { cloneDeep } from "lodash";
import { expect, vi } from "vitest";

import { FeatureTogglesV2, ITravelArrangerUserTypes, RoleCode, S3UtilsV2 } from "@core/common";
import type { IElasticConfig } from "@core/elastic";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import { LocalDynamoDBHelper, Mocks, testLog, type IApiRequest } from "@core/test-utils";
import { EventStoreDDL, FormsFieldsDDL } from "@core/test-utils/src/DynamoSchemas";

import { API } from "../api";
import { CIDElasticClient, configFileName } from "../Elastic";
import { Snapshots } from "../Snapshots";
import OpenAPI from "../swagger.json";
import { FieldUIType, type IActionRecord, type IField } from "../Types";
import {
  CostCenters,
  ExpenseTypes,
  ForeignCurrencyClient,
  LocalElasticClient,
  MockServiceRequest,
  Users,
} from "./external-services";
import fieldListValueMapping from "./filesForTests/field-list-values-mapping-v2.json";
import visibilityRulesMapping from "./filesForTests/visibility-rules-mapping.json";
import { TestUtils } from "./utils";

vi.stubEnv("CID_LOG_LEVEL", "error");

(Mocks.S3.prototype as any).uploadStream = { upload: (args) => Mocks.S3.prototype.upload(args) };

export const dynamoHelper = new LocalDynamoDBHelper("forms");

const elasticConfig: IElasticConfig = {
  elasticClusterUri: "http://localhost:9200",
  indexName: "test-list-values",
  rejectUnauthorized: false,
};

export const ctx = Mocks.getMockContext({
  service: "forms",
  useLogger: false,
  params: {
    featureFlags: new MockFeatureFlagsClient({
      keys: {
        "release-list-item-description": false,
        "release-require-traveler-on-expense": false,
      },
    }),
    dbClient: dynamoHelper.DBClientFactory(),
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    ElasticClient: new CIDElasticClient(),
    IsUnitTest: true,
    s3UtilsV2: new S3UtilsV2(),
    ForeignCurrencyClient,
    OpenAPI,
  },
  mockConfigs: {
    [configFileName]: elasticConfig,
  },
});

export const api = new API(ctx.params);

const { UnitTestRequest } = Mocks;

export const companyCostCenter = CostCenters.create("Company");
export const engineeringCostCenter = CostCenters.create("Engineering");
export const accountingCostCenter = CostCenters.create("Accounting");
const deactivatedCostCenter = CostCenters.create("Deactivated");
deactivatedCostCenter.archived = true;

const cr = Users.create(
  "Manager",
  "Finance",
  [RoleCode.CR],
  [companyCostCenter.ID],
  [{ ID: "id-cr-card" }],
);
const financeManager = Users.create(
  "Manager",
  "Finance",
  [RoleCode.FM],
  [companyCostCenter.ID],
  [{ ID: "id-financemanager-card" }],
);
export const spender = Users.create(
  "Dudette",
  "Spender",
  [RoleCode.SP],
  [engineeringCostCenter.ID],
  [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
);
const spender1 = Users.create(
  "Dude",
  "Spender",
  [RoleCode.SP],
  [engineeringCostCenter.ID],
  [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
);
const traveler = Users.create("Dude", "Traveler", [], [engineeringCostCenter.ID], []);
export const userED = Users.create(
  "Delegate",
  "Evan",
  [RoleCode.SP, RoleCode.expenseDelegate],
  [accountingCostCenter.ID],
  [{ ID: "id-edr-card" }],
);
export const userTA = Users.create(
  "TravelArranger",
  "Evan",
  [RoleCode.travelArranger, RoleCode.expenseDelegate],
  [accountingCostCenter.ID],
  [{ ID: "id-edr-card" }],
);
export const userTM = Users.create(
  "TravelManager",
  "Ronny",
  [RoleCode.TM],
  [accountingCostCenter.ID],
  [{ ID: "id-edr-card" }],
);
userED.delegateOf = [
  {
    ID: spender1.ID,
    firstName: spender1.firstName,
    lastName: spender1.lastName,
  },
];
userTA.travelArrangerOf = [
  {
    ID: traveler.ID,
    firstName: traveler.firstName,
    lastName: traveler.lastName,
  },
];
userTA.travelArrangerOfInfo = {
  userType: ITravelArrangerUserTypes.SelectedUsers,
  users: [traveler],
};
userED.costCenters = [accountingCostCenter];
ctx.user.costCenters = [companyCostCenter, accountingCostCenter];
spender1.costCenters = [accountingCostCenter, engineeringCostCenter];
ctx.user.orgID = financeManager.orgID;

// add spenders to the cost centers
companyCostCenter.spenders = [spender.ID];
engineeringCostCenter.spenders = [spender.ID, spender1.ID];
accountingCostCenter.spenders = [spender1.ID];

ctx.user.toggles = financeManager.toggles;
ExpenseTypes.create("Advertising");
ExpenseTypes.create("Rent");

const [ESFieldListItemsMapping] = _.values(fieldListValueMapping);
const [ESVisibilityRulesMapping] = _.values(visibilityRulesMapping);
let featureTogglesStub;

export async function setup() {
  // clear standardItemsCache for create new cash for different test files
  // @ts-expect-error TS2322
  Snapshots.standardItemsCache = undefined;

  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL, FormsFieldsDDL);

  const { fields } = await TestUtils.pushStandardItems(ctx);

  await LocalElasticClient.CreateIndex(elasticConfig.indexName, ctx, ESFieldListItemsMapping);
  await LocalElasticClient.CreateIndex("visibility-rules", ctx, ESVisibilityRulesMapping);

  await TestUtils.addListItemsToFields(fields, ctx);

  // Make sure we only stub this once.
  if (!featureTogglesStub) {
    featureTogglesStub = vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue([]);
  }
}

export class Utils {
  static async hardDeleteRecordsByProperty(properties: string[], orgID: string) {
    for (const property of properties) {
      const allItems = await Snapshots.getAllBy({
        orgID,
        includeDeletedFields: true,
        includeCenterManagedFields: true,
        ctx,
      });

      // @ts-expect-error TS2488
      const allItemsArray: any[] = [...allItems.Field, ...allItems.Message, ...allItems.Action];
      const fieldToDelete = allItemsArray.find((f) => f.property === property);
      if (fieldToDelete) {
        await Snapshots.deleteRecord(fieldToDelete, ctx);
      }
    }
  }

  static async syncStandardItems(itemsToSync, expectedStatusCode, orgID?: string) {
    testLog("Syncing standard items (fields, actions, messages)...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/utils/standard-items/private",
      body: itemsToSync,
      queryParams: {
        orgid: orgID,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async syncStandardFormsAndSections(expectedStatusCode, orgID?: string) {
    testLog("Syncing standard items (fields, actions, messages)...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/sync-standard-sections-forms",
      queryParams: {
        orgid: orgID,
        dryRun: false,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }
}
export class Fields {
  static async getVisibilityRulesReadyField(): Promise<IField> {
    // create new one for testing
    const fieldBody = {
      values: [
        {
          name: "Test 1",
        },
        {
          name: "Test 2",
        },
        {
          name: "Test 3",
        },
      ],
      name: "A dropdown",
      uiType: FieldUIType.list,
    };

    const {
      body: { ID },
    } = await Fields.create(fieldBody, 200);
    const { body: testField } = await Fields.getByID(ID, 200);

    return testField;
  }

  static async create(field, expectedStatusCode) {
    testLog("Creating field...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/fields",
      body: field,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    }

    return response;
  }

  static async update(fieldID, requestBody, expectedStatusCode) {
    testLog(`Updating field ${fieldID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}",
      pathParams: { fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async addVisibilityRule(fieldID, requestBody, expectedStatusCode) {
    testLog(`Adding visibility rule to field ${fieldID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/fields/{fieldID}/visibilityRules",
      pathParams: { fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async replaceVisibilityRule(fieldID, requestBody, expectedStatusCode) {
    testLog(`Adding visibility rule to field ${fieldID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/fields/{fieldID}/visibilityRules",
      pathParams: { fieldID },
      queryParams: {
        operationname: "replace",
      },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async addListItemsValues(fieldID, requestBody, expectedStatusCode) {
    testLog(`Adding list items to field ${fieldID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/fields/{fieldID}/values",
      pathParams: { fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async renameListItemsValues(fieldID, requestBody, expectedStatusCode) {
    testLog(`Adding list items to field ${fieldID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}/values",
      pathParams: { fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateListItemValuesStatus(fieldID, requestBody, expectedStatusCode) {
    testLog(`Updating list items status of the field ${fieldID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}/values/status",
      pathParams: { fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateVisibilityRule(fieldID, ruleID, requestBody, expectedStatusCode) {
    testLog(`Updating visibility rule ${ruleID} of the field ${fieldID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}",
      pathParams: { fieldID, ruleID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async deleteVisibilityRule(
    fieldID: string,
    ruleID: string,
    listItemIDs: string[],
    expectedStatusCode: number,
  ) {
    testLog(`Deleting visibility rule ${ruleID} from the field ${fieldID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/fields/{fieldID}/visibilityRules/{ruleID}",
      pathParams: { fieldID, ruleID },
      body: { listItemIDs },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async deleteVisibilityRules(
    fieldID: string,
    listItemIDs: string[],
    expectedStatusCode: number,
  ) {
    testLog(
      `Deleting all visibility rules from list items ${listItemIDs.join(
        ", ",
      )} of the field ${fieldID}...`,
    );

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/fields/{fieldID}/visibilityRules",
      pathParams: { fieldID },
      body: { listItemIDs },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async getByID(fieldID, expectedStatusCode) {
    testLog(`Getting field ${fieldID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/{fieldID}",
      pathParams: { fieldID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(fieldID);
    }

    return response;
  }

  static async getAll(
    expectedStatusCode,
    filter = null,
    sort = null,
    showDeleted = "true",
    showCenterManagedFields = "false",
    paginated = "false",
    // @ts-expect-error TS2322
    orgID: string = null,
  ) {
    testLog("Getting all fields...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields",
    };

    if (filter) {
      _.set(request, "queryParams.filter", filter);
    }

    if (sort) {
      _.set(request, "queryParams.sort", sort);
    }

    _.set(request, "queryParams.insertlistitems", "true");
    _.set(request, "queryParams.showdeleted", showDeleted);
    _.set(request, "queryParams.showcentermanagedfields", showCenterManagedFields);
    _.set(request, "queryParams.paginated", paginated);
    _.set(request, "queryParams.returnupdatedvisibilityrulefields", "false");
    _.set(request, "queryParams.insertbusinesspurposeitemsforuserid", "false");
    _.set(request, "queryParams.orgid", orgID);

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getPaginatedItemsForAField(
    expectedStatusCode,
    fieldID: string,
    limit: number,
    offset: string,
    contains = null,
    sort = null,
    showDeleted = true,
    ruleIDs = null,
    showHidden = true,
    onlyCount = false,
  ) {
    testLog("Getting paginated field items...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/fields/{fieldID}/values/list",
      pathParams: { fieldID },
    };

    if (contains) {
      _.set(request, "body.contains", contains);
    }

    if (limit) {
      _.set(request, "body.limit", limit);
    }

    if (offset) {
      _.set(request, "body.offset", offset);
    }

    if (sort) {
      _.set(request, "body.sort", sort);
    }

    if (ruleIDs !== null) {
      _.set(request, "body.ruleids", ruleIDs);
    }

    _.set(request, "body.showdeleted", showDeleted);
    _.set(request, "body.showhidden", showHidden);
    _.set(request, "body.onlycount", onlyCount);
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getListItem(expectedStatusCode, fieldID: string, ID: string, showDeleted = false) {
    testLog("Getting field item...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/{fieldID}/values/{listItemID}",
      pathParams: { fieldID, listItemID: ID },
    };

    _.set(request, "queryParams.showdeleted", showDeleted);

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getListItemByItemID(expectedStatusCode, ID: string) {
    testLog("Getting field item...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/values/{listItemID}",
      pathParams: { listItemID: ID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async searchListItems(expectedStatusCode, requestBody) {
    testLog("Searching field items...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/values/search",
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async updatedListItem(
    expectedStatusCode,
    fieldID: string,
    ID: string,
    body: {
      ID: string;
      externalID?: string;
      isDeleted?: boolean;
      name?: string;
      ruleIDs?: string[];
    },
  ) {
    testLog("Updating field item...");

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}/values/{listItemID}",
      pathParams: { fieldID, listItemID: ID },
      body,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async delete(fieldID, expectedStatusCode) {
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/fields/{fieldID}",
      pathParams: { fieldID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async deleteListItemByID({ expectedStatusCode, fieldID, listItemID, hardDelete = false }) {
    const request: IApiRequest = {
      httpMethod: "DELETE",
      url: "/v3.0/fields/{fieldID}/values/{listItemID}",
      pathParams: { fieldID, listItemID },
    };

    const oldRoles = ctx.user.roles;
    if (hardDelete) {
      request.queryParams ??= {};
      request.queryParams.harddelete = "true";
      request.queryParams.orgid = ctx.user.orgID;
      ctx.user.roles = [...oldRoles, RoleCode.CR];
    }

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    ctx.user.roles = oldRoles;
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async getListItemsFileURI(fieldID, contentType, expectedStatusCode) {
    testLog("Get URI for list items file...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/{fieldID}/values/uploaduri",
      queryParams: { contenttype: contentType },
      pathParams: { fieldID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async verifyListItemsFile(fileName, expectedStatusCode, expenseTypesImport = null) {
    testLog("Verify file with list items...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/values/verifyfile",
      queryParams: { filename: fileName, expensetypesimport: expenseTypesImport },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async exportListItems(
    fieldID,
    expectedStatusCode,
    expenseTypesExport = "false",
    includeVisibilityRules = "false",
  ) {
    testLog("Export list items from S3 file...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/{fieldID}/values/export",
      pathParams: { fieldID },
      queryParams: {
        expensetypesexport: expenseTypesExport,
        includevisibilityrules: includeVisibilityRules,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async importListItems(fieldID, body, expectedStatusCode) {
    testLog("Import list items from S3 file...");

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/fields/{fieldID}/values/importlistitems",
      pathParams: { fieldID },
      body,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async getListItemsByFieldID(fieldID, queryParams, expectedStatusCode) {
    testLog("Get list items by fieldID...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/fields/{fieldID}/values",
      pathParams: { fieldID },
      queryParams,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async getListItemsByProperty(queryParams, expectedStatusCode) {
    testLog("Get list items by property...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/values",
      queryParams,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }
}

export class Actions {
  static async getByID(actionID: string, expectedStatusCode: number) {
    testLog("Get action...");
    const context = cloneDeep(ctx);

    context.user = cr;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/actions/{actionID}",
      pathParams: { actionID },
      queryParams: {
        orgid: context.user.orgID,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, context);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    }

    return response.body;
  }

  static async create(action: IActionRecord, expectedStatusCode: number) {
    testLog("Creating action...");
    const context = cloneDeep(ctx);

    context.user = cr;

    const request = {
      httpMethod: "POST",
      url: "/v3.0/actions",
      body: action,
      queryParams: {
        orgid: context.user.orgID,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, context);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    }

    return response.body;
  }

  static async update(updates: Partial<Actions>, actionID: string, expectedStatusCode: number) {
    testLog(`Update action ${actionID}...`);
    const context = cloneDeep(ctx);

    context.user = cr;

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/actions/{actionID}",
      body: updates,
      pathParams: { actionID },
      queryParams: {
        orgid: context.user.orgID,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, context);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 204) {
      expect(response.body).to.not.exist;
    }
  }

  static async run(actionID: string, expectedStatusCode: number) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/actions/{actionID}",
      pathParams: {
        actionID,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response.body;
  }
}

export class Forms {
  static async getForms(
    expectedStatusCode: number,
    embedfieldproperties = "false",
    showcentermanagedfields = "false",
    paginated = "false",
    standardsectionssync = "false",
  ) {
    testLog("Getting all forms...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        embedfieldproperties,
        showcentermanagedfields,
        paginated,
        standardsectionssync,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getExportForms(expectedStatusCode: number, embedFieldsData = "false") {
    testLog("Getting export forms...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/exportforms",
      queryParams: { embedfieldproperties: embedFieldsData },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getByID(
    formID,
    expectedStatusCode,
    draft = false,
    showcentermanagedfields = "false",
    standardsectionssync = "false",
  ) {
    testLog(`Getting form ${formID}...`);
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/{formID}",
      pathParams: { formID },
    };

    if (draft) {
      _.set(request, "queryParams.draft", "true");
    }

    _.set(request, "queryParams.showcentermanagedfields", showcentermanagedfields);
    _.set(request, "queryParams.embedfieldproperties", "true");
    _.set(request, "queryParams.standardsectionssync", standardsectionssync);
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(formID);
    }

    return response;
  }

  static async create(requestBody, expectedStatusCode) {
    testLog("Creating form...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0",
      body: requestBody,
    };
    try {
      const response = await UnitTestRequest.callAPI(api, request, ctx);
      expect(response.statusCode).to.equal(expectedStatusCode);

      return response;
    } catch (error) {
      testLog(`Error during form creation:, ${JSON.stringify(error, undefined, 2)}`);
      throw error;
    }
  }

  static async update(formID, createdDateTime, requestBody, expectedStatusCode) {
    testLog(`Updating form ${formID}...`);

    const request: any = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}",
      pathParams: { formID },
      body: requestBody,
    };

    if (createdDateTime) {
      request.queryParams = {
        createddatetime: createdDateTime,
      };
    }

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async evaluateUsing(
    expense,
    expectedStatusCode,
    skipFieldValues = "true",
    userContext = ctx,
    prioritizeRole = null,
    sections = "false",
    shouldGetDependency = false,
    fieldItemsLimit: number | null = null,
  ) {
    testLog(`Calling eval endpoint with ${JSON.stringify(expense)}...`);

    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/expense/evaluation",
      queryParams: {},
      body: expense,
    };

    if (skipFieldValues) {
      request.queryParams.skipvalues = skipFieldValues;
    }

    if (prioritizeRole) {
      request.queryParams.prioritizerole = prioritizeRole;
    }

    if (sections) {
      request.queryParams.sections = sections;
    }
    if (shouldGetDependency) {
      request.queryParams.includeformrefreshfields = shouldGetDependency;
    }
    if (fieldItemsLimit != null) {
      request.queryParams.fielditemslimit = String(fieldItemsLimit);
    }
    const response = await UnitTestRequest.callAPI(api, request, userContext);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async evaluateUsingID(expenseID: string, expectedStatusCode) {
    testLog(`Calling eval endpoint with ${expenseID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/expense/evaluation",
      queryParams: { expenseid: expenseID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async evaluateRuleItems(ruleItems, expectedStatusCode) {
    testLog("Calling evaluate rule items...");

    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/ruleitems/evaluation",
      queryParams: {},
      body: { ruleItems },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async addFormField(formID, createddatetime, requestBody, expectedStatusCode) {
    testLog(`Adding field to ${formID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/{formID}/fields",
      pathParams: { formID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async addFormFields(formID, createddatetime, requestBody, expectedStatusCode) {
    testLog(`Adding fields to ${formID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/{formID}/fieldsBulk",
      pathParams: { formID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async removeFormField(formID, createddatetime, fieldID, expectedStatusCode) {
    testLog(`Removing field from ${formID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/{formID}/fields/{fieldID}",
      pathParams: { formID, fieldID },
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async addFormFieldRule(
    formID: string,
    fieldID: string,
    createddatetime: string,
    requestBody: any,
    expectedStatusCode: number,
  ) {
    testLog(`Adding field rule to ${fieldID} field of ${formID} form...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/{formID}/fields/{fieldID}/rules",
      pathParams: { formID, fieldID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateFormFieldRule(
    formID: string,
    fieldID: string,
    ruleID: string,
    createddatetime: string,
    requestBody: any,
    expectedStatusCode: number,
  ) {
    testLog(`Updating ${ruleID} field rule in ${fieldID} field of ${formID} form...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}/fields/{fieldID}/rules/{ruleID}",
      pathParams: { formID, fieldID, ruleID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async deleteFormFieldRule(
    formID: string,
    fieldID: string,
    ruleID: string,
    createddatetime: string,
    expectedStatusCode: number,
  ) {
    testLog(`Deleting rule ${ruleID} from ${fieldID} field of ${formID} form...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/{formID}/fields/{fieldID}/rules/{ruleID}",
      pathParams: { formID, fieldID, ruleID },
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);

    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateFormFieldRulesOrder(
    formID: string,
    fieldID: string,
    createddatetime: string,
    requestBody: any,
    expectedStatusCode: number,
  ) {
    testLog(`Updating order of form field rules in ${fieldID} field of ${formID} form...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}/fields/{fieldID}/rules/order",
      pathParams: { formID, fieldID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateFormFieldDecorations(
    formID: string,
    fieldID: string,
    createddatetime: string,
    requestBody: any,
    expectedStatusCode: number,
  ) {
    testLog(`Updating field decorations in ${fieldID} field of ${formID} form...`);

    const request = {
      httpMethod: "PATCH",
      url: "/v3.0/{formID}/fields/{fieldID}/decorations",
      pathParams: { formID, fieldID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async publishForm(formID, createddatetime, expectedStatusCode) {
    testLog(`Removing active form ${formID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}/status",
      pathParams: { formID },
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async deleteDraftForm(formID, createddatetime, expectedStatusCode) {
    testLog(`Removing draft form ${formID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/{formID}",
      pathParams: { formID },
      queryParams: { draft: "true", createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateFieldOrder(formID, createddatetime, requestBody, expectedStatusCode) {
    testLog(`Updating form ${formID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}/order",
      pathParams: { formID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async updateFormField(formID, fieldID, createddatetime, requestBody, expectedStatusCode) {
    testLog(`Set field default behavior ${formID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/{formID}/fields/{fieldID}",
      pathParams: { formID, fieldID },
      body: requestBody,
      queryParams: { createddatetime },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }
}

export class Sections {
  static async getAll(expectedStatusCode: number, showCenterManagedSections = false) {
    testLog("Getting all sections...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/sections",
      queryParams: {
        showcentermanagedsections: showCenterManagedSections,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async updateSectionField(
    expectedStatusCode: number,
    sectionID: string,
    fieldID: string,
    requestBody,
  ) {
    testLog(`Set field default behavior ${sectionID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/sections/{sectionID}/fields/{fieldID}",
      pathParams: { sectionID, fieldID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }
}

export function checkDefaultFormFieldValues(field) {
  expect(field.isEnabled).to.equal(true);
  expect(field.isRequired).to.equal(false);
  expect(field.isVisible).to.equal(true);
}
