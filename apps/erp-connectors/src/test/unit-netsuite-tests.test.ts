import axios, { AxiosHeaders, type AxiosResponse } from "axios";
import _ from "lodash";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Time, Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

import type { IChange, IChangeData } from "../lib/changelist/ChangeList";
import { NetsuiteClient } from "../lib/clients/NetsuiteClient";
import NetsuiteDataConverter from "../lib/clients/NetsuiteDataConverter";
import NetSuiteRequests, { NETSUITE_QUERY_URL } from "../lib/clients/NetsuiteRequests";
import { NetSuiteSOAPRequests } from "../lib/clients/NetSuiteSOAPRequests";
import { Connector } from "../lib/connectors/base/Connector";
import { ERR_TYPE } from "../lib/connectors/base/ERR_TYPE";
import type { IConnectorInfo } from "../lib/connectors/base/IConnectorInfo";
import type { IERPCustomDimension } from "../lib/connectors/base/IERPCustomDimension";
import type { ISourceType } from "../lib/connectors/base/ISourceType";
import { AuthError } from "../lib/connectors/errors/AuthError";
import { PermissionError } from "../lib/connectors/errors/PermissionError";
import { CUSTOM_FIELD_TYPE } from "../lib/connectors/netsuite/CUSTOM_FIELD_TYPE";
import { ERR_CODE } from "../lib/connectors/netsuite/ERR_CODE";
import { NetSuiteConnectorV2 } from "../lib/connectors/netsuite/NetSuiteConnectorV2";
import NetSuiteConnectorInfo from "./netsuite-connector-info.json";

Mocks.SecretsManager.map["connector.dev.netsuite.credentials"] = JSON.stringify({
  senderID: "1234",
  senderPassword: "1234",
});
Mocks.SecretsManager.map["connector.dev.MOCK_ORG.netsuite"] = JSON.stringify({
  account: "1234567",
  consumerkey: "consumerkey",
  consumersecret: "consumersecret",
  tokenid: "tokenid",
  tokensecret: "tokensecret",
});

const baseResponseMock = {
  config: { headers: new AxiosHeaders() },
  statusText: "Ok",
  headers: {},
};

//Configure the context.
const ctx = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SecretsManager: Mocks.SecretsManager,
    axiosInstance: axios.create({ validateStatus: (status) => status < 500 }),
    featureFlags: {
      // @ts-expect-error TS2322
      // eslint-disable-next-line @typescript-eslint/require-await
      getFlagValue: async () => {
        return false;
      },
      // @ts-expect-error TS2322
      // eslint-disable-next-line @typescript-eslint/require-await
      getAllFlags: async () => {
        return false;
      },
    },
  },
});
ctx.user.orgID = "MOCK_ORG";
vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

describe("NetSuite Connector Unit Tests", () => {
  describe("NetSuiteRequests", () => {
    const locationSourceType = {
      dateTime: "2023-04-06T17:55:21.770Z",
      description: "Locations from NetSuite",
      label: "Location",
      sourceType: "location",
      sourceField: {
        key: "locations",
        meta: {
          parameter: "location",
          nameProperty: "name",
          internalID: "-103",
        },
      },
      synced: true,
    };

    const classSourceType = {
      dateTime: "2023-04-06T17:55:21.770Z",
      description: "Classes from NetSuite",
      label: "Class",
      sourceType: "classification",
      sourceField: {
        key: "classification",
        meta: {
          parameter: "classification",
          nameProperty: "fullname",
          internalID: "-101",
        },
      },
      synced: true,
    };

    const subsidiarySourceType = {
      dateTime: "2023-04-06T17:55:21.770Z",
      description: "Subsidiaries from NetSuite",
      label: "Subsidiary",
      sourceType: "subsidiary",
      sourceField: {
        key: "subsidiary",
        meta: {
          parameter: "subsidiary",
          nameProperty: "name",
          internalID: "-117",
        },
      },
      synced: true,
    };

    describe("getCreditAccount", function () {
      it("should return the payment account if the amount is positive", function () {
        const change = getChange({ amount: 100_00 });
        const expectedAccount = change.data.paymentAccount;
        const account = NetSuiteRequests.getCreditAccount(change);

        expect(account).to.deep.equal(expectedAccount);
      });

      it("should return the expense account if the amount is negative", function () {
        const change = getChange({ amount: -100_00 });
        const expectedAccount = change.data.expenseAccount;
        const account = NetSuiteRequests.getCreditAccount(change);

        expect(account).to.deep.equal(expectedAccount);
      });
    });

    describe("getDebitAccount", function () {
      it("should return the expense account if the amount is positive", function () {
        const change = getChange({ amount: 100_00 });
        const expectedAccount = change.data.expenseAccount;
        const account = NetSuiteRequests.getDebitAccount(change);

        expect(account).to.deep.equal(expectedAccount);
      });
      it("should return the payment account if the amount is negative", function () {
        const change = getChange({ amount: -100_00 });
        const expectedAccount = change.data.paymentAccount;
        const account = NetSuiteRequests.getDebitAccount(change);

        expect(account).to.deep.equal(expectedAccount);
      });
    });

    describe("getDebitMemo", function () {
      it("should return a memo which is composed of the merchant name and spender if there is no purpose", function () {
        const change = getChange();
        const {
          merchantName,
          spender: { firstName, lastName },
        } = change.data;
        const expectedMemo = `${firstName} ${lastName} - ${merchantName}`;

        // @ts-expect-error TS2790
        delete change.data.businessPurpose;

        const memo = NetSuiteRequests.getDebitMemo(change);

        expect(memo).to.equal(expectedMemo);
      });

      it("should return a memo which is composed of the merchant name, spender and purpose if there is a purpose", function () {
        const change = getChange();
        const {
          merchantName,
          spender: { firstName, lastName },
          businessPurpose,
        } = change.data;
        const expectedMemo = `${firstName} ${lastName} - ${merchantName} - ${businessPurpose}`;
        const memo = NetSuiteRequests.getDebitMemo(change);

        expect(memo).to.equal(expectedMemo);
      });
    });

    describe("getCustomFieldValue", function () {
      it("should return the custom field if present", function () {
        const location = "2008";
        const change = getChange({ customFields: { location } });
        const fieldValue = NetSuiteRequests.getCustomFieldValue(change, "location");

        expect(fieldValue).to.equal(location);
      });

      it("should return null if the custom field is not present", function () {
        const change = getChange({ customFields: { location: "2008" } });
        const fieldValue = NetSuiteRequests.getCustomFieldValue(change, "class");

        expect(fieldValue).to.be.null;
      });
    });

    describe("getCustomFieldsByScriptID", function () {
      it("should return map of scriptID:customFieldValue", function () {
        const sourceTypes = getSourceTypes();
        const change = getChange({
          customFields: {
            classes: "My Class",
            contacts: "My Contact",
            location: "My Location",
            product: "My Product",
            projects: "My Project",
            subsidiaries: "My Subsidiary",
          },
        });
        const customFields = NetSuiteRequests.getCustomFieldsByScriptID(change, sourceTypes);

        expect(customFields.CUSTCOL1).to.equal("My Project");
        expect(customFields.CUSTCOL2).to.equal("My Contact");
        expect(customFields.CUSTCOL3).to.equal("My Product");
      });
    });

    describe("getLocationValue", function () {
      const location = "6";

      it("should return undefined if no matching source type can be found", function () {
        const sourceTypes: ISourceType[] = [subsidiarySourceType, classSourceType];
        const change = getChange({ customFields: { location } });
        expect(NetSuiteRequests.getLocationValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return undefined if no corresponding value can be found", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { class: "9" } });
        expect(NetSuiteRequests.getLocationValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return the value of a custom field that has a matching source type", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { location } });
        expect(NetSuiteRequests.getLocationValue(change, sourceTypes)).to.equal(location);
      });
    });

    describe("getClassValue", function () {
      const classification = "9";

      it("should return undefined if no matching source type can be found", function () {
        const sourceTypes: ISourceType[] = [subsidiarySourceType, locationSourceType];
        const change = getChange({ customFields: { classification } });
        expect(NetSuiteRequests.getClassValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return undefined if no corresponding value can be found", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { subsidiary: "12" } });
        expect(NetSuiteRequests.getClassValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return the value of a custom field that has a matching source type", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { classification } });
        expect(NetSuiteRequests.getClassValue(change, sourceTypes)).to.equal(classification);
      });
    });

    describe("getSubsidiaryValue", function () {
      const subsidiary = "12";

      it("should return undefined if no matching source type can be found", function () {
        const sourceTypes: ISourceType[] = [classSourceType, locationSourceType];
        const change = getChange({ customFields: { subsidiary } });
        expect(NetSuiteRequests.getSubsidiaryValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return undefined if no corresponding value can be found", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { location: "6" } });
        expect(NetSuiteRequests.getSubsidiaryValue(change, sourceTypes)).to.be.undefined;
      });

      it("should return the value of a custom field that has a matching source type", function () {
        const sourceTypes: ISourceType[] = [
          locationSourceType,
          subsidiarySourceType,
          classSourceType,
        ];
        const change = getChange({ customFields: { subsidiary } });
        expect(NetSuiteRequests.getSubsidiaryValue(change, sourceTypes)).to.equal(subsidiary);
      });
    });

    describe("buildDebitCreditLinesForJournalEntry", function () {
      it("should return a properly formatted credit and a debit line", function () {
        // we need to know if the amount is positive or negative
        const amount = 150_00;

        // make sure we have these custom fields
        const location = "12";
        const entities = "11";
        const classification = "10";
        const customFields = { location, entities, classification };

        const change = getChange({ amount, customFields });

        // defaults should be fine for cost center and accounts.
        const {
          // @ts-expect-error TS2339
          costCenter: { externalID: departmentID },
          paymentAccount: { externalID: paymentAccountID },
          expenseAccount: { externalID: expenseAccountID },
        } = change.data;

        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2023-04-06T17:05:51.796Z",
            sourceField: {
              key: "locations",
              meta: {
                parameter: "location",
                nameProperty: "name",
                internalID: "-103",
              },
            },
            description: "Locations from NetSuite",
            label: "Locations",
            sourceType: "location",
            synced: true,
          },
          {
            dateTime: "2023-04-06T17:05:51.796Z",
            sourceField: {
              key: "classification",
              meta: {
                parameter: "classification",
                nameProperty: "fullname",
                internalID: "-101",
              },
            },
            description: "Classes from NetSuite",
            label: "Classes",
            sourceType: "classification",
            synced: true,
          },
          {
            dateTime: "2023-04-06T17:05:51.796Z",
            sourceField: {
              key: "subsidiary",
              meta: {
                parameter: "subsidiary",
                nameProperty: "name",
                internalID: "-117",
              },
            },
            description: "Subsidiary from NetSuite",
            label: "Subsidiaries",
            sourceType: "subsidiary",
            synced: true,
          },
        ];

        const lines: any[] = NetSuiteRequests.buildDebitCreditLinesForJournalEntry(
          change,
          sourceTypes,
        );

        // figure out which line is which
        let creditLine;
        let debitLine;
        for (const line of lines) {
          if (line.credit == null) {
            debitLine = line;
          } else {
            creditLine = line;
          }
        }

        const expectedCreditLine = {
          account: paymentAccountID,
          class: classification,
          credit: amount / 100,
          department: departmentID,
          entity: entities,
          location,
          memo: "CenterCard Expenses",
        };

        const expectedDebitLine = {
          account: expenseAccountID,
          class: classification,
          debit: amount / 100,
          department: departmentID,
          entity: entities,
          location,
          memo: NetSuiteRequests.getDebitMemo(change),
        };

        expect(creditLine).to.deep.equal(expectedCreditLine);
        expect(debitLine).to.deep.equal(expectedDebitLine);
      });
    });

    describe("buildJournalEntryRequestObject", function () {
      it("should return a properly formatted journal entry request object", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2023-04-06T17:55:21.770Z",
            sourceField: {
              key: "subsidiary",
              meta: {
                parameter: "subsidiary",
                nameProperty: "name",
                internalID: "-117",
              },
            },
            description: "Subsidiary from NetSuite",
            label: "Subsidiary",
            sourceType: "subsidiaries",
            synced: true,
          },
        ];

        const subsidiaries = "4";
        const formID = "5";
        const change = getChange({ customFields: { subsidiaries }, formID });
        const {
          subsidiary,
          customForm,
          line: { items },
        } = NetSuiteRequests.buildJournalEntryRequestObject(change, sourceTypes);
        const expectedLines = NetSuiteRequests.buildDebitCreditLinesForJournalEntry(
          change,
          sourceTypes,
        );

        expect(subsidiary).to.equal(subsidiaries);
        expect(customForm).to.equal(formID);
        expect(items).to.deep.equal(expectedLines);
      });

      it("should return a properly formatted journal entry when subsidiary is not present", function () {
        const formID = "5";
        const change = getChange({ formID });
        const { subsidiary, customForm } = NetSuiteRequests.buildJournalEntryRequestObject(
          change,
          [],
        );

        expect(subsidiary).to.be.undefined;
        expect(customForm).to.equal(formID);
      });
    });

    describe("upsertJournalEntry", function () {
      it("should throw an error if an IChange is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.upsertJournalEntry.bind(this, null, [], "2")).to.throw(
          "missing change",
        );
      });

      it("should throw an error if an ISourceType[] is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.upsertJournalEntry.bind(this, getChange(), null, "2")).to.throw(
          "missing sourceTypes",
        );
      });

      it("should throw an error if an account ID is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.upsertJournalEntry.bind(this, getChange(), [], null)).to.throw(
          "missing accountID",
        );
      });

      it("should return a request to create a Journal Entry in NetSuite", function () {
        const subsidiaries = "16";
        const change = getChange({ customFields: { subsidiaries } });
        const accountID = "4";
        const externalID = NetSuiteRequests.createExternalID(change, "JE", subsidiaries);
        const expectedURL = NetSuiteRequests.getJournalEntryByExternalIDURL(accountID, externalID);
        const expectedBody = NetSuiteRequests.buildJournalEntryRequestObject(change, []);
        const { url, method, body } = NetSuiteRequests.upsertJournalEntry(change, [], accountID);

        expect(method).to.equal("PUT");
        expect(url).to.equal(expectedURL);
        expect(body).to.deep.equal(expectedBody);
      });
    });

    describe("createExternalID", function () {
      it("should return an ID composed of the date, the source and the subsidiary", function () {
        const source = "JE";
        const subsidiary = "2001";
        const postingDate = "2022-11-18T23:33:39Z";
        const postingDateNumbers = "20221118233339";
        const change = getChange({ postingDate });
        const externalID = NetSuiteRequests.createExternalID(change, source, subsidiary);

        expect(externalID).to.equal(`${subsidiary}${postingDateNumbers}${source}`);
      });

      it("should return an ID composed of the data and the source if no subsidiary is provided", function () {
        const source = "JE";
        const postingDate = "2022-11-18T23:33:39Z";
        const postingDateNumbers = "20221118233339";
        const change = getChange({ postingDate });
        const externalID = NetSuiteRequests.createExternalID(change, source, null);

        expect(externalID).to.equal(`${postingDateNumbers}${source}`);
      });
    });

    describe("getJournalEntryByExternalIDURL", function () {
      it("should return a correct URL for a given account ID and external ID", function () {
        const externalID = NetSuiteRequests.createExternalID(getChange(), "JE");
        const accountID = "1234";
        const url = NetSuiteRequests.getJournalEntryByExternalIDURL(accountID, externalID);

        expect(url).to.equal(
          `https://${accountID}.suitetalk.api.netsuite.com/services/rest/record/v1/journalEntry/eid:${externalID}`,
        );
      });
    });

    describe("getCustomDimensions", function () {
      const account = "acct_1";
      const expectedQuery =
        "SELECT internalid, isinactive, name, scriptid FROM customSegment where isinactive = 'F'";

      it("should throw an error if the users account is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.getCustomDimensions.bind(this, null, expectedQuery)).to.throw();
      });

      it("should throw and error if the dimensionType is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.getCustomDimensions.bind(this, account, null)).to.throw();
      });

      it("should a query request for the given dimension", function () {
        const dimensionType = "customSegment";

        const {
          method: expectedMethod,
          body: expectedBody,
          url: expectedURL,
        } = NetSuiteRequests.createQueryRequest(account, expectedQuery);

        const { method, body, url } = NetSuiteRequests.getCustomDimensions(account, dimensionType);

        expect(method).to.equal(expectedMethod);
        expect(body).to.deep.equal(expectedBody);
        expect(url).to.equal(expectedURL);
      });
    });

    describe("getNextOffest", function () {
      it("should throw an error if the response body is missing a count", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            offset: 2000,
            totalResults: 5000,
          },
        };

        expect(NetSuiteRequests.getNextOffset.bind(this, response)).to.throw();
      });

      it("should throw an error if the response body is missing an offset", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            count: 1000,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            totalResults: 5000,
          },
        };

        expect(NetSuiteRequests.getNextOffset.bind(this, response)).to.throw();
      });

      it("should throw an error if the response body is missing totalResults", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            count: 1000,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            offset: 1000,
          },
        };

        expect(NetSuiteRequests.getNextOffset.bind(this, response)).to.throw();
      });

      it("should return the sum of the count and the offset if there are more items remaining", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            count: 1000,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            offset: 2000,
            totalResults: 5000,
          },
        };

        expect(NetSuiteRequests.getNextOffset(response)).to.equal(3000);
      });

      it("should return null if count + offset is greater than the items remaining", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            count: 1000,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            offset: 2000,
            totalResults: 2200,
          },
        };

        expect(NetSuiteRequests.getNextOffset(response)).to.be.null;
      });

      it("should not treat 0s as missing values", function () {
        const response: AxiosResponse = {
          ...baseResponseMock,
          status: 200,
          data: {
            hasMore: true,
            count: 0,
            items: [
              {
                links: [],
                altname: "Another Test Project",
                companyname: "Another Test Project",
                datecreated: "12/7/2022",
                emailpreference: "DEFAULT",
                entityid: "11",
                entitynumber: "11",
                entitytitle: "11 Another Test Project",
                id: "799",
                isinactive: "F",
                lastmodifieddate: "12/7/2022",
                startdate: "12/7/2022",
              },
            ],
            offset: 0,
            totalResults: 3200,
          },
        };

        expect(NetSuiteRequests.getNextOffset(response)).to.equal(0);
      });
    });

    describe("buildQueryURL", function () {
      const account = "12335_SB1"; // sandbox accounts contain "_" which should get converted to "-"
      it("should throw an error if an account is not provided", function () {
        // @ts-expect-error TS2345
        expect(NetSuiteRequests.buildQueryURL.bind(this, null)).to.throw();
      });

      it("should return a valid query endpoint for a given account", function () {
        const expectedURL = "https://12335-sb1." + NETSUITE_QUERY_URL;

        expect(NetSuiteRequests.buildQueryURL(account)).to.equal(expectedURL);
      });

      it("should return a URL with an offset parameter if an offset is provided", function () {
        const offset = 150;
        const expectedURL = "https://12335-sb1." + NETSUITE_QUERY_URL + "?offset=150";

        expect(NetSuiteRequests.buildQueryURL(account, offset)).to.equal(expectedURL);
      });
    });
  });

  describe("NetSuiteConnectorV2", function () {
    describe("getUserCreatableSourceTypeProperties", function () {
      const connector = new NetSuiteConnectorV2(NetSuiteConnectorInfo as any);

      it("should return an object with only the allowed properties for creating a new source type", function () {
        const expectedProperties: Partial<ISourceType> = {
          mappingField: { key: "4", meta: { id: "4" } },
          mappingName: "Job List",
          name: "Jobs",
          sourceField: { key: "job", meta: { parameter: "job" } },
          sourceType: "jobs",
          syncEnabled: true,
          type: "standardList",
          synced: false,
        };

        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          mappingField: expectedProperties.mappingField,
          mappingName: expectedProperties.mappingName,
          name: expectedProperties.name,
          sourceType: expectedProperties.sourceType,
          sourceField: expectedProperties.sourceField,
          syncEnabled: expectedProperties.syncEnabled,
          type: expectedProperties.type,
        };

        const properties = connector.getUserCreatableSourceTypeProperties(body);

        expect(properties).to.deep.equal(expectedProperties);
      });

      it("should omit any optional properties that are not included", function () {
        const expectedProperties: Partial<ISourceType> = {
          sourceField: { key: "job", meta: { parameter: "job" } },
          type: "standardList",
          sourceType: "jobs",
          name: "Jobs",
          syncEnabled: true,
          synced: false,
        };

        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          name: expectedProperties.name,
          sourceType: expectedProperties.sourceType,
          sourceField: expectedProperties.sourceField,
          syncEnabled: true,
          type: expectedProperties.type,
        };

        const properties = connector.getUserCreatableSourceTypeProperties(body);

        expect(properties).to.deep.equal(expectedProperties);
      });

      it("should throw an error if required properties are missing", function () {
        const expectedProperties: Partial<ISourceType> = {
          sourceField: { key: "job", meta: { parameter: "job" } },
          mappingField: { key: "4", meta: { id: "4" } },
          mappingName: "Job List",
          type: "standardList",
        };

        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          sourceType: expectedProperties.sourceType,
          sourceField: expectedProperties.sourceField,
          mappingField: expectedProperties.mappingField,
          mappingName: expectedProperties.mappingName,
          type: expectedProperties.type,
        };

        expect(connector.getUserCreatableSourceTypeProperties.bind(this, body)).to.throw();
      });
    });

    describe("getUserEditableSourceTypeChanges", function () {
      const connector = new NetSuiteConnectorV2(NetSuiteConnectorInfo as any);
      it("should return an object with the allowed properties for updating a source type", function () {
        const expectedUpdate: Partial<ISourceType> = {
          error: "Uh oh, there was an issue!",
          isNameField: true,
          mappingField: { key: "4", meta: { id: "4" } },
          mappingName: "Job List",
          syncEnabled: true,
          synced: false,
        };

        const body: ISourceType = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          mappingField: expectedUpdate.mappingField,
          mappingName: expectedUpdate.mappingName,
          // @ts-expect-error TS2322
          synced: expectedUpdate.synced,
          syncEnabled: expectedUpdate.syncEnabled,
          isNameField: expectedUpdate.isNameField,
          error: expectedUpdate.error,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });

      it("should return an object with the only mapping properties if synced/error data is not provided", function () {
        const expectedUpdate: Partial<ISourceType> = {
          isNameField: true,
          mappingField: { key: "4", meta: { id: "4" } },
          mappingName: "Job List",
        };

        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          mappingField: expectedUpdate.mappingField,
          mappingName: expectedUpdate.mappingName,
          syncEnabled: expectedUpdate.syncEnabled,
          isNameField: expectedUpdate.isNameField,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });

      it("should return an object with the cleared mapping properties and without sync property", function () {
        const expectedUpdate: Partial<ISourceType> = {
          // @ts-expect-error TS2322
          mappingField: null,
          // @ts-expect-error TS2322
          mappingName: null,
        };

        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          mappingField: expectedUpdate.mappingField,
          mappingName: expectedUpdate.mappingName,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });

      it("should return an object with missing properties set to null", function () {
        const expectedUpdate = {
          synced: false,
          isNameField: true,
          error: null,
        };
        const body: ISourceType = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          synced: expectedUpdate.synced,
          isNameField: expectedUpdate.isNameField,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });

      it("should return synced=true if synced is not present", function () {
        const body: Partial<ISourceType> = {
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update.synced).to.be.true;
      });
    });

    describe("clearNameFieldLinks", function () {
      it("should clear any isNameField properties which are true from source types", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Vendors from Oracle NetSuite",
            label: "Vendors",
            sourceType: "vendor",
            isNameField: true, // should be removed
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Customers from Oracle NetSuite",
            label: "Customers",
            sourceType: "customer",
            isNameField: false, // should be ignored
            synced: false,
          },
        ];

        const expectedSourceTypes = _.cloneDeep(sourceTypes);
        // @ts-expect-error TS2532
        delete expectedSourceTypes[1].isNameField;

        const clearedSourceTypes = NetSuiteConnectorV2.clearNameFieldLinks(sourceTypes);

        expect(expectedSourceTypes).to.deep.equal(clearedSourceTypes);
      });
    });

    describe("updateSourceType", function () {
      const connector = new NetSuiteConnectorV2(NetSuiteConnectorInfo as unknown as IConnectorInfo);

      it("should update source type array, returning the targeted source type with its alterations", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Vendors from Oracle NetSuite",
            label: "Vendors",
            sourceType: "vendor",
            isNameField: true,
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Customers from Oracle NetSuite",
            label: "Customers",
            sourceType: "customer",
            synced: false,
          },
        ];

        const update: Partial<ISourceType> = {
          error: "Something went wrong",
        };

        const expectedSourceTypes = _.cloneDeep(sourceTypes);
        // @ts-expect-error TS2322
        expectedSourceTypes[2] = {
          ...sourceTypes[2],
          ...update,
          forceSync: false,
        };

        const updated = connector.updateSourceType(sourceTypes, "customer", update);

        // @ts-expect-error TS2532
        expect(sourceTypes[2].sourceType).to.equal(updated.sourceType);
        // @ts-expect-error TS2532
        expect(sourceTypes[2].error).to.equal(updated.error);
      });

      it("should clear any other links to 'Name' when linking a souce type to 'Name'", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Vendors from Oracle NetSuite",
            label: "Vendors",
            sourceType: "vendor",
            isNameField: true,
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Customers from Oracle NetSuite",
            label: "Customers",
            sourceType: "customer",
            synced: false,
          },
        ];

        const update: Partial<ISourceType> = {
          isNameField: true,
        };

        const expectedSourceTypes = NetSuiteConnectorV2.clearNameFieldLinks(
          _.cloneDeep(sourceTypes),
        );
        // @ts-expect-error TS2532
        expectedSourceTypes[0].isNameField = true;
        // @ts-expect-error TS2532
        expectedSourceTypes[0].forceSync = false;

        const updated = connector.updateSourceType(sourceTypes, "job", update);

        // @ts-expect-error TS2532
        expect(sourceTypes[0].sourceType).to.equal(updated.sourceType);
        // @ts-expect-error TS2532
        expect(sourceTypes[0].isNameField).to.equal(updated.isNameField);
        // @ts-expect-error TS2532
        expect(sourceTypes[0].forceSync).to.equal(updated.forceSync);
      });

      it("should update dateTime property when sync is true", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Vendors from Oracle NetSuite",
            label: "Vendors",
            sourceType: "vendor",
            isNameField: true,
            synced: false,
          },
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Customers from Oracle NetSuite",
            label: "Customers",
            sourceType: "customer",
            synced: false,
          },
        ];

        const update: Partial<ISourceType> = { isNameField: true, synced: true };
        // @ts-expect-error TS2532
        const oldTargetDateTime = sourceTypes[0].dateTime;
        // @ts-expect-error TS2532
        const oldNonTargetDateTime = sourceTypes[1].dateTime;
        const updated = connector.updateSourceType(sourceTypes, "job", update);

        expect(new Date(updated?.dateTime ?? "")).to.be.greaterThan(new Date(oldTargetDateTime));
        // @ts-expect-error TS2532
        expect(sourceTypes[1].dateTime).to.equal(
          oldNonTargetDateTime,
          "it should only update the target date time",
        );
      });

      it("should NOT update dateTime property when sync is not true", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Vendors from Oracle NetSuite",
            label: "Vendors",
            sourceType: "vendor",
            isNameField: true,
            synced: false,
          },
        ];

        const update: Partial<ISourceType> = { isNameField: true };
        // @ts-expect-error TS2532
        const oldTargetDateTime = sourceTypes[0].dateTime;
        const updated = connector.updateSourceType(sourceTypes, "vendor", update);

        expect(updated?.dateTime).to.equal(oldTargetDateTime);
      });

      it("should clear any previous error on the target source type when syncing successfully", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: true,
            error: "Something bad happened before!",
          },
        ];

        const update: Partial<ISourceType> = { synced: true };
        const updated = connector.updateSourceType(sourceTypes, "job", update);

        expect(updated?.error).to.not.exist;
        expect(updated?.synced).to.be.true;
      });

      it("should update mapping information on the target source type", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            sourceType: "job",
            synced: true,
            error: "Something bad happened before!",
          },
        ];

        const update: Partial<ISourceType> = {
          mappingName: "Projects TL Field",
          mappingField: {
            key: "4",
            meta: {
              scriptID: "4",
            },
          },
        };
        const updated = connector.updateSourceType(sourceTypes, "job", update);

        expect(updated?.mappingName).to.equal(update.mappingName);
        expect(updated?.mappingField).to.deep.equal(update.mappingField);
      });

      it("should clear mapping information from the target source type", function () {
        const sourceTypes: ISourceType[] = [
          {
            dateTime: "2022-12-02T23:18:45Z",
            description: "Projects from Oracle NetSuite",
            label: "Projects",
            mappingName: "Projects TL Field",
            mappingField: {
              key: "4",
              meta: {
                scriptID: "4",
              },
            },
            sourceType: "job",
            synced: true,
            error: "Something bad happened before!",
          },
        ];

        const update: Partial<ISourceType> = {
          // @ts-expect-error TS2322
          mappingName: null,
          // @ts-expect-error TS2322
          mappingField: null,
        };
        const updated = connector.updateSourceType(sourceTypes, "job", update);

        expect(updated?.mappingName).to.equal(update.mappingName);
        expect(updated?.mappingField).to.deep.equal(update.mappingField);
      });
    });

    describe("getResourceName", function () {
      const connector = new NetSuiteConnectorV2(NetSuiteConnectorInfo as unknown as IConnectorInfo);

      const sourceType: ISourceType = {
        dateTime: "2023-02-02T01:06:58.407Z",
        description: "Import Project Code from Oracle NetSuite",
        label: "Project Code",
        // @ts-expect-error TS2322
        paginationMeta: null,
        sourceType: "projectCode",
        synced: true,
        type: "UNEXPECTED",
      };

      const customListSourceField = {
        key: "CUSTOMLIST1",
        meta: {
          scriptID: "CUSTOMLIST1",
          internalID: "7",
        },
      };

      const standardListSourceField = {
        key: "jobs",
        meta: {
          parameter: "jobs",
          nameProperty: "companyName",
        },
      };

      const customSegmentSourceField = {
        key: "CSEG1",
        meta: {
          scriptID: "CSEG1",
          internalID: "1",
        },
      };

      it("should throw an error if the type is not known", function () {
        const unkonwnType = {
          ...sourceType,
          sourceField: customListSourceField,
          type: "somethingStrange", // this is not a valid type
        };

        expect(connector.getResourceName.bind(connector, unkonwnType)).to.throw(
          `Unexpected Data: type "${unkonwnType.type}" from sourceType is not an automatically syncable type.`,
        );
      });

      it("should throw an error if the source type's sourceField doesn't correspond with its type", function () {
        const mismatchSourceField = {
          ...sourceType,
          type: "standardList", // would expect a sourceField for a standardList
          sourceField: customListSourceField, // but it has a sourceField for a customList
        };

        expect(connector.getResourceName.bind(connector, mismatchSourceField)).to.throw(
          'Unexpected Data: sourceType "standardList" does not have the expected ' +
            "sourceField for its type.",
        );
      });

      it("should throw an error if the source type does not havea sourceField", function () {
        const missingSourceField = {
          ...sourceType,
          type: "standardList",
          // sourceField is missing
        };

        expect(connector.getResourceName.bind(connector, missingSourceField)).to.throw(
          "Source type is missing a sourceField and cannot be automatically synced.",
        );
      });

      it("should return the parameter for a standardList source type.", function () {
        const standardList = {
          ...sourceType,
          type: "standardList",
          sourceField: standardListSourceField,
        };

        const name = connector.getResourceName(standardList);

        expect(name).to.equal(standardListSourceField.meta.parameter);
      });

      it("should return the scriptID for a customList source type", function () {
        const customList = {
          ...sourceType,
          type: "customList",
          sourceField: customListSourceField,
        };

        const name = connector.getResourceName(customList);

        expect(name).to.equal(customListSourceField.meta.scriptID);
      });

      it("should return the script ID, prefaced with 'CUSTOMRECORD` for a customSegment source type", function () {
        const customSegment = {
          ...sourceType,
          type: "customSegment",
          sourceField: customSegmentSourceField,
        };

        const name = connector.getResourceName(customSegment);

        // Why do you have to prefix custom segments, but not custom lists, when you
        // query for them? It's one of the great NetSuite mysteries that scientists may
        // never have an answer for...
        expect(name).to.equal(`CUSTOMRECORD_${customSegmentSourceField.meta.scriptID}`);
      });
    });

    describe("syncERPDimension", function () {
      let connector: NetSuiteConnectorV2,
        projectSourceType: ISourceType,
        locationSourceType: ISourceType;

      let syncedSourceTypes: ISourceType[] = [];

      let syncedOrgId = "";

      // @ts-expect-error TS2322
      let areCredentialsValid: boolean = null;

      beforeEach(function () {
        // reset value before each test
        syncedSourceTypes = [];
        syncedOrgId = "";
        // @ts-expect-error TS2322
        areCredentialsValid = null;

        projectSourceType = {
          dateTime: Date.now().toString(),
          description: "some mock sample source type",
          label: "Projects",
          sourceType: "projects",
          synced: false,
          syncEnabled: true,
          type: CUSTOM_FIELD_TYPE.CustomSegment,
          sourceField: {
            key: "CUSTOMLIST1",
            meta: {
              scriptID: "CUSTOMLIST1",
              internalID: "7",
            },
          },
        };
        locationSourceType = {
          dateTime: Date.now().toString(),
          description: "some mock sample source type",
          label: "Locations",
          sourceType: "locations",
          synced: false,
          syncEnabled: true,
          type: CUSTOM_FIELD_TYPE.CustomSegment,
          sourceField: {
            key: "CUSTOMLIST2",
            meta: {
              scriptID: "CUSTOMLIST2",
              internalID: "8",
            },
          },
        };

        connector = new NetSuiteConnectorV2(NetSuiteConnectorInfo as unknown as IConnectorInfo);

        vi.spyOn(connector, "getSourceTypes").mockImplementation(() => {
          return Promise.resolve([_.cloneDeep(projectSourceType), _.cloneDeep(locationSourceType)]);
        });

        vi.spyOn(connector, "saveConnectorInstanceSourceTypes").mockImplementation(
          (orgID, sourceTypes) => {
            syncedOrgId = orgID;
            syncedSourceTypes = sourceTypes;
            areCredentialsValid = Connector.areCredentialsValid(sourceTypes);

            return Promise.resolve();
          },
        );

        return () => {
          vi.restoreAllMocks();
        };
      });

      it("should save a correct auth error", async function () {
        // @ts-expect-error TS2345
        vi.spyOn(ctx.params, "axiosInstance").mockImplementation(() => ({
          status: ERR_CODE.AUTH_ERROR,
        }));

        try {
          await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(401);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("Unauthorized. Invalid ERP credentials.");
        }
        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(2);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.CredentialError);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Oracle NetSuite. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[1].errorType).to.equal(ERR_TYPE.CredentialError);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[1].error).to.equal(
          "We have encountered an issue connecting to Oracle NetSuite. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
        expect(areCredentialsValid).to.equal(false);
      });

      it("should save a correct permission error", async function () {
        // @ts-expect-error TS2345
        vi.spyOn(ctx.params, "axiosInstance").mockImplementation(() => ({
          status: ERR_CODE.PERMISSION_ERROR,
        }));

        try {
          await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(403);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("ERP Dimension Permission Exception.");
        }
        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(2);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].syncEnabled).to.equal(false);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.PermissionError);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Oracle NetSuite. Please check that the credentials configured have permissions to sync this data. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
        // @ts-expect-error TS2532
        expect(!!syncedSourceTypes[1].errorType).to.equal(false);
        // @ts-expect-error TS2532
        expect(!!syncedSourceTypes[1].error).to.equal(false);
        expect(areCredentialsValid).to.equal(true);
      });

      it("should save a correct server error", async function () {
        const errorMessage = "Some unexpected error";
        // @ts-expect-error TS2345
        vi.spyOn(ctx.params, "axiosInstance").mockImplementation(() => {
          throw new Error(errorMessage);
        });

        try {
          await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.message).to.equal(errorMessage);
        }
        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(2);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.ServerError);
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered a technical issue in our backend systems. This error has been reported to our development teams and will be resolved as soon as possible.",
        );
        // @ts-expect-error TS2532
        expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
        // @ts-expect-error TS2532
        expect(!!syncedSourceTypes[1].errorType).to.equal(false);
        // @ts-expect-error TS2532
        expect(!!syncedSourceTypes[1].error).to.equal(false);
        expect(areCredentialsValid).to.equal(true);
      });
    });

    describe("handleUpsertError", function () {
      it("should return auth error when get auth error code without message from NetSuite", function () {
        const defaultErrorMessage = "Default Message";

        try {
          NetSuiteConnectorV2.handleUpsertError(
            { status: ERR_CODE.AUTH_ERROR },
            defaultErrorMessage,
            ctx,
          );
        } catch (err) {
          expect(err instanceof AuthError).to.equal(true);
          // @ts-expect-error TS18046
          expect(err.message).to.equal(defaultErrorMessage);
          // @ts-expect-error TS18046
          expect(err.status).to.equal(401);
        }
      });

      it("should return auth error when get auth error code with message from NetSuite", function () {
        const defaultErrorMessage = "Default Message";
        const errorMessageFromNetsuite = "Invalid credentials error from NetSuite";

        const response = {
          data: {
            "o:errorDetails": [
              {
                detail: errorMessageFromNetsuite,
              },
            ],
          },
          status: ERR_CODE.AUTH_ERROR,
        };

        try {
          NetSuiteConnectorV2.handleUpsertError(response, defaultErrorMessage, ctx);
        } catch (err) {
          expect(err instanceof AuthError).to.equal(true);
          // @ts-expect-error TS18046
          expect(err.message).to.equal(errorMessageFromNetsuite);
          // @ts-expect-error TS18046
          expect(err.status).to.equal(401);
        }
      });

      it("should return regular error when get unhandled error code without message from NetSuite", function () {
        const defaultErrorMessage = "Default Message";

        try {
          NetSuiteConnectorV2.handleUpsertError({ status: 404 }, defaultErrorMessage, ctx);
        } catch (err) {
          expect(err instanceof Error).to.equal(true);
          // @ts-expect-error TS18046
          expect(err.message).to.equal(defaultErrorMessage);
        }
      });

      it("should return regular error when get unhandled error code with message from NetSuite", function () {
        const defaultErrorMessage = "Default Message";
        const errorMessageFromNetsuite = "Error message from NetSuite";

        const response = {
          data: { "o:errorDetails": [{ detail: errorMessageFromNetsuite }] },
          status: 404,
        };

        try {
          NetSuiteConnectorV2.handleUpsertError(response, defaultErrorMessage, ctx);
        } catch (err) {
          expect(err instanceof Error).to.equal(true);
          // @ts-expect-error TS18046
          expect(err.message).to.equal(errorMessageFromNetsuite);
        }
      });

      it("should not return error when status code is 204", function () {
        const defaultErrorMessage = "Default Message";

        try {
          NetSuiteConnectorV2.handleUpsertError({ status: 204 }, defaultErrorMessage, ctx);
        } catch (err) {
          expect(err).to.not.exist;
        }
      });
    });
  });

  describe("NetsuiteDataConverter", function () {
    describe("convertAccount", function () {
      it("should covert account to center format", function () {
        const account = {
          id: "219",
          acctnumber: "10001",
          fullname: "Cash and Equivalents : The First Unrestricted Checking",
          accttype: "Bank",
        };
        const centerObject = NetsuiteDataConverter.convertAccount(account);

        expect(centerObject.ID).to.equal("219");
        expect(centerObject.code).to.equal("10001");
        expect(centerObject.name).to.equal(
          "Cash and Equivalents : The First Unrestricted Checking",
        );
        expect(centerObject.type).to.equal("Bank");
      });
    });

    describe("convertDepartment", function () {
      it("should covert account to center format", function () {
        const department = {
          id: "103",
          name: "Endowment",
          parent: "3",
        };
        const centerObject = NetsuiteDataConverter.convertDepartment(department);

        expect(centerObject.ID).to.equal("103");
        expect(centerObject.name).to.equal("Endowment");
        expect(centerObject.parentID).to.equal("3");
      });
    });

    describe("convertClassification", function () {
      it("should covert classification to center format", function () {
        const netsuiteObj = {
          id: "1",
          name: "Foo",
          isinactive: "F",
        };
        const centerObject = NetsuiteDataConverter.convertDimensionValue(netsuiteObj, "name");

        expect(centerObject.externalID).to.equal("1");
        expect(centerObject.name).to.equal("Foo");
        expect(centerObject.isDeleted).to.equal(false);
      });

      it("should return isDeleted false if no isinactive property is provided", function () {
        const rawName = "Darwin's Birds";
        const id = "2";

        const rawValue = {
          id,
          companyName: rawName,
        };

        const converted = NetsuiteDataConverter.convertDimensionValue(rawValue, "companyName");

        expect(converted).to.deep.equal({
          externalID: id,
          name: rawName,
          isDeleted: false,
        });
      });

      it("should prepend with ID if prepend flag is true", function () {
        const netsuiteObj = {
          id: "12345",
          name: "Foo",
          isinactive: "F",
        };
        const centerObject = NetsuiteDataConverter.convertDimensionValue(
          netsuiteObj,
          "name",
          true,
          false,
        );

        expect(centerObject.externalID).to.equal("12345");
        expect(centerObject.name).to.equal(Connector.prependID(netsuiteObj.id, "Foo"));
        expect(centerObject.isDeleted).to.equal(false);
      });

      it("should append with ID if append flag is true", function () {
        const netsuiteObj = {
          id: "12345",
          name: "Foo",
          isinactive: "F",
        };
        const centerObject = NetsuiteDataConverter.convertDimensionValue(
          netsuiteObj,
          "name",
          false,
          true,
        );

        expect(centerObject.externalID).to.equal("12345");
        expect(centerObject.name).to.equal(Connector.appendID(netsuiteObj.id, "Foo"));
        expect(centerObject.isDeleted).to.equal(false);
      });
    });

    describe("convertERPCustomDimensions", function () {
      const items = [
        {
          internalid: "4",
          name: "CS No Filter",
          scriptid: "CSEG4",
        },
        {
          internalid: "5",
          name: "Test custom Segment one",
          scriptid: "CSEG5",
        },
      ];

      it("should throw an error if it does not receive a dimensionType", function () {
        // @ts-expect-error TS2345
        expect(NetsuiteDataConverter.convertERPCustomDimensions.bind(this, items, null)).to.throw();
      });

      it("should convert a custom dimensions response to an array of IERPCustomDimension objects", function () {
        const expectedItems: IERPCustomDimension[] = [
          {
            name: "CS No Filter",
            key: "CSEG4",
            meta: {
              scriptID: "CSEG4",
              internalID: "4",
            },
            syncInternalID: undefined,
            type: "customSegment",
          },
          {
            name: "Test custom Segment one",
            key: "CSEG5",
            meta: {
              scriptID: "CSEG5",
              internalID: "5",
            },
            syncInternalID: undefined,
            type: "customSegment",
          },
        ];

        const dimensions = NetsuiteDataConverter.convertERPCustomDimensions(items, "customSegment");

        expect(dimensions.length).to.equal(2);
        expect(dimensions).to.deep.equal(expectedItems);
      });
    });
  });

  describe("NetsuiteClient", function () {
    it("should return true if there are more pages", function () {
      const response: AxiosResponse = {
        ...baseResponseMock,
        data: {
          count: 1,
          hasMore: true,
          items: [
            {
              links: [],
              altname: "Another Test Project",
              companyname: "Another Test Project",
              datecreated: "12/7/2022",
              emailpreference: "DEFAULT",
              entityid: "11",
              entitynumber: "11",
              entitytitle: "11 Another Test Project",
              id: "799",
              isinactive: "F",
              lastmodifieddate: "12/7/2022",
              startdate: "12/7/2022",
            },
          ],
          offset: 0,
          totalResults: 5,
        },
        status: 200,
      };

      expect(NetsuiteClient.hasMore(response)).to.be.true;
    });

    it("should return false if there are no more pages", function () {
      const response: AxiosResponse = {
        ...baseResponseMock,
        data: {
          count: 1,
          hasMore: false,
          items: [
            {
              links: [],
              altname: "Another Test Project",
              companyname: "Another Test Project",
              datecreated: "12/7/2022",
              emailpreference: "DEFAULT",
              entityid: "11",
              entitynumber: "11",
              entitytitle: "11 Another Test Project",
              id: "799",
              isinactive: "F",
              lastmodifieddate: "12/7/2022",
              startdate: "12/7/2022",
            },
          ],
          offset: 0,
          totalResults: 1,
        },
        status: 200,
      };

      expect(NetsuiteClient.hasMore(response)).to.be.false;
    });

    it("should return false if the response is malformed", function () {
      const response = { error: "Something weird happened" };

      expect(NetsuiteClient.hasMore(response)).to.be.false;
    });
  });

  describe("NetSuiteSOAPRequests", function () {
    const creds = {
      account: "Account ID",
      consumerKey: "Consumer Key",
      consumerSecret: "Consumer Secret",
      token: "Token",
      tokenSecret: "Token Secret",
    };

    describe("createSOAPEnvelope", function () {
      it("should create a well-formed SOAP envelope", function () {
        const soapRequests = new NetSuiteSOAPRequests(
          creds.account,
          creds.consumerKey,
          creds.consumerSecret,
          creds.token,
          creds.tokenSecret,
        );

        const envelope = soapRequests.createSOAPEnvelope("</foo>");
        expect(envelope.startsWith('<env:Envelope xmlns:xsd="http://www.w3.org/2001/XMLSchema"')).to
          .be.true;
        expect(
          envelope.indexOf('xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"'),
        ).to.not.equal(-1);
        expect(envelope.indexOf("<env:Header>")).to.not.equal(-1);
        expect(
          envelope.indexOf(`<platformCore:account>${creds.account}</platformCore:account>`),
        ).to.not.equal(-1);
        expect(
          envelope.indexOf(
            `<platformCore:consumerKey>${creds.consumerKey}</platformCore:consumerKey>`,
          ),
        ).to.not.equal(-1);
        expect(
          envelope.indexOf(`<platformCore:token>${creds.token}</platformCore:token>`),
        ).to.not.equal(-1);
        expect(envelope.indexOf("</env:Header>")).to.not.equal(-1);
        expect(envelope.indexOf("<env:Body>")).to.not.equal(-1);
        expect(envelope.indexOf("</env:Body>")).to.not.equal(-1);
        expect(envelope.endsWith("</env:Envelope>")).to.be.true;
      });
    });

    describe("getCustomForms", function () {
      it("should return a proper HTTP request with a SOAP body", function () {
        const soapRequests = new NetSuiteSOAPRequests(
          creds.account,
          creds.consumerKey,
          creds.consumerSecret,
          creds.token,
          creds.tokenSecret,
        );

        const formType = "vendorBill";
        const req = soapRequests.getCustomForms(formType);
        const soapAction = req.headers.SOAPAction;
        const envelope = req.body;

        expect(req.method).to.equal("POST");
        expect(req.url).to.equal(soapRequests.soapURL);
        expect(req.headers["Content-Type"]).to.equal("text/xml; charset=utf-8");
        expect(req.headers.SOAPAction).to.equal("getSelectValue");

        expect(envelope.indexOf(`<platformMsgs:${soapAction}>`)).to.not.equal(-1);
        expect(envelope.indexOf("<platformMsgs:pageIndex>1</platformMsgs:pageIndex>")).to.not.equal(
          -1,
        );
        expect(envelope.indexOf("<platformMsgs:fieldDescription>")).to.not.equal(-1);
        expect(
          envelope.indexOf("<platformCore:field>customForm</platformCore:field>"),
        ).to.not.equal(-1);
        expect(
          envelope.indexOf(`<platformCore:recordType>${formType}</platformCore:recordType>`),
        ).to.not.equal(-1);
        expect(envelope.indexOf("</platformMsgs:fieldDescription>")).to.not.equal(-1);
        expect(envelope.indexOf(`</platformMsgs:${soapAction}>`)).to.not.equal(-1);
      });
    });

    describe("getVendorBillByExternalID", function () {
      it("should return a proper HTTP request with a SOAP body", function () {
        const soapRequests = new NetSuiteSOAPRequests(
          creds.account,
          creds.consumerKey,
          creds.consumerSecret,
          creds.token,
          creds.tokenSecret,
        );

        const externalID = "123456";
        const req = soapRequests.getVendorBillByExternalID(externalID);
        const soapAction = req.headers.SOAPAction;
        const envelope = req.body;

        expect(req.method).to.equal("POST");
        expect(req.url).to.equal(soapRequests.soapURL);
        expect(req.headers["Content-Type"]).to.equal("text/xml; charset=utf-8");
        expect(req.headers.SOAPAction).to.equal("get");

        expect(envelope.indexOf(`<platformMsgs:${soapAction}>`)).to.not.equal(-1);
        expect(
          envelope.indexOf(
            `<platformMsgs:baseRef externalId="${externalID}" type="vendorBill" xsi:type="platformCore:RecordRef"/>`,
          ),
        ).to.not.equal(-1);
        expect(envelope.indexOf(`</platformMsgs:${soapAction}>`)).to.not.equal(-1);
      });
    });
  });
});

/**
 * Return test Netsuite sourceTypes data
 */
function getSourceTypes(): ISourceType[] {
  return [
    {
      // @ts-expect-error TS2322
      dateTime: null,
      description: "Import Departments from Oracle NetSuite",
      label: "Cost Centers",
      sourceType: "costcenters",
      synced: false,
    },
    {
      dateTime: "2023-03-23T18:19:55.419Z",
      description: "Import Accounts from Oracle NetSuite",
      error: null,
      // @ts-expect-error TS2322
      isNameField: null,
      label: "Expense Types",
      sourceType: "expensetypes",
      syncDateTime: "2023-03-23T18:19:55.419Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
    },
    {
      dateTime: "2023-03-21T22:29:13.132Z",
      description: "Import Subsidiary from Oracle NetSuite",
      error: null,
      label: "Subsidiary",
      lastSyncCheck: "2023-03-26T22:44:11.310Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "subsidiary",
        meta: {
          nameProperty: "name",
          parameter: "subsidiary",
        },
      },
      sourceType: "subsidiaries",
      syncDateTime: "2023-03-21T22:29:13.132Z",
      synced: true,
      type: "standardList",
    },
    {
      dateTime: "2023-03-22T19:46:39.198Z",
      description: "Import Customer from Oracle NetSuite",
      error: null,
      label: "Customer",
      lastSyncCheck: "2023-03-27T04:54:12.143Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "customer",
        meta: {
          nameProperty: "companyname",
          parameter: "customer",
        },
      },
      sourceType: "customer",
      syncDateTime: "2023-03-21T04:44:15.256Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
      type: "standardList",
    },
    {
      dateTime: "2023-03-24T04:29:58.314Z",
      description: "Import Projects from Oracle NetSuite",
      error: null,
      // @ts-expect-error TS2322
      isNameField: null,
      label: "Projects",
      lastSyncCheck: "2023-03-26T20:09:45.927Z",
      mappingField: {
        key: "CUSTCOL1",
        meta: {
          scriptID: "CUSTCOL1",
        },
      },
      mappingName: "Dohickey",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "job",
        meta: {
          nameProperty: "companyname",
          parameter: "job",
        },
      },
      sourceType: "projects",
      syncDateTime: "2023-03-24T04:29:58.314Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
      type: "standardList",
    },
    {
      dateTime: "2023-03-22T20:39:15.836Z",
      description: "Import Locations from Oracle NetSuite",
      error: null,
      label: "Locations",
      lastSyncCheck: "2023-03-26T20:44:12.825Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "location",
        meta: {
          nameProperty: "name",
          parameter: "location",
        },
      },
      sourceType: "locations",
      syncDateTime: "2023-03-22T20:39:15.836Z",
      synced: true,
      syncEnabled: true,
      type: "standardList",
    },
    {
      dateTime: "2023-03-24T17:54:18.787Z",
      description: "Import Vendor from Oracle NetSuite",
      error: null,
      isNameField: true,
      label: "Vendor",
      lastSyncCheck: "2023-03-26T20:49:12.956Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "vendor",
        meta: {
          nameProperty: "entitytitle",
          parameter: "vendor",
        },
      },
      sourceType: "vendor",
      syncDateTime: "2023-03-24T17:54:18.787Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
      type: "standardList",
    },
    {
      dateTime: "2023-03-24T18:30:34.484Z",
      description: "Import Contacts from Oracle NetSuite",
      error: null,
      // @ts-expect-error TS2322
      isNameField: null,
      label: "Contacts",
      lastSyncCheck: "2023-03-26T20:49:14.170Z",
      mappingField: {
        key: "CUSTCOL2",
        meta: {
          scriptID: "CUSTCOL2",
        },
      },
      mappingName: "Dohickey",
      sourceField: {
        key: "contact",
        meta: {
          nameProperty: "entitytitle",
          parameter: "contact",
        },
      },
      sourceType: "contacts",
      syncDateTime: "2023-03-24T18:30:34.484Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
      type: "standardList",
    },
    {
      dateTime: "2023-03-24T18:34:18.101Z",
      description: "Import Dohickeys from Oracle NetSuite",
      error: null,
      label: "Dohickeys",
      lastSyncCheck: "2023-03-24T18:34:13.115Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "CUSTOMLIST4",
        meta: {
          internalID: "4",
          scriptID: "CUSTOMLIST4",
        },
      },
      sourceType: "dohickeys",
      syncDateTime: "2023-03-24T18:34:18.101Z",
      synced: true,
      syncEnabled: true,
      type: "customList",
    },
    {
      dateTime: "2023-03-24T20:19:14.224Z",
      description: "Import Product from Oracle NetSuite",
      error: null,
      // @ts-expect-error TS2322
      isNameField: null,
      label: "Product",
      lastSyncCheck: "2023-03-24T20:19:12.881Z",
      mappingField: {
        key: "CUSTCOL3",
        meta: {
          scriptID: "CUSTCOL3",
        },
      },
      mappingName: "Dohickey",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "CUSTOMLIST1",
        meta: {
          internalID: "1",
          scriptID: "CUSTOMLIST1",
        },
      },
      sourceType: "product",
      syncDateTime: "2023-03-24T20:19:14.224Z",
      synced: true,
      // @ts-expect-error TS2322
      syncEnabled: null,
      type: "customList",
    },
    {
      dateTime: "2023-03-24T20:19:16.218Z",
      description: "Import Team from Oracle NetSuite",
      error: null,
      label: "Team",
      lastSyncCheck: "2023-03-24T20:19:14.906Z",
      // @ts-expect-error TS2322
      paginationMeta: null,
      sourceField: {
        key: "CSEG1",
        meta: {
          internalID: "1",
          scriptID: "CSEG1",
        },
      },
      sourceType: "team",
      syncDateTime: "2023-03-24T20:19:16.218Z",
      synced: true,
      syncEnabled: true,
      type: "customSegment",
    },
  ];
}

/**
 * Takes an object which can contain any IChange properties that are required for the test,
 * and returns an IChange object with whatever properties were passed in, and sensible defaults
 * for everything else. Your test should not assume any values for the defaults, and you shouldn't
 * have a reason to edit them. You should manually set any values that are important for your tests.
 * @param changeData takes a set of change data properties
 * @returns complete IChange object
 */
function getChange(
  changeData: { [Key in keyof IChangeData]?: IChangeData[Key] } = {},
  source: "journalEntry" | "vendorBill" = "journalEntry",
): IChange {
  const defaultChangeData = {
    amount: 100_00,
    businessPurpose: "Unit Testing",
    costCenter: {
      ID: Utils.newID(),
      externalID: "CC99",
      name: "Cost Center 99",
    },
    customFields: {},
    customRecordFieldList: {},
    expenseAccount: {
      externalID: "GLA99",
      code: "12000",
      name: "Expense Account 99",
    },
    expenseID: Utils.newID(),
    isOOP: false,
    isPersonal: false,
    merchantName: "Bob's Burgers",
    paymentAccount: {
      code: "12001",
      externalID: "GLA99",
      name: "Payment Account 99",
    },
    postingDate: "2022-11-16",
    spender: {
      ID: Utils.newID(),
      name: "Elaine Benes",
      firstName: "Elaine",
      lastName: "Benes",
    },
    transactionDate: Time.now(),
  };

  const defaultChange: IChange = {
    target: "ERP",
    entityType: source,
    data: _.merge(defaultChangeData, changeData),
  };

  return defaultChange;
}
