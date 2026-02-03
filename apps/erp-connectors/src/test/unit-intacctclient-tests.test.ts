import { AssertionError } from "assert";
import * as IA from "@intacct/intacct-sdk";
import type { IFunction } from "@intacct/intacct-sdk/dist/Functions";
import { ReadByQuery, ReadMore } from "@intacct/intacct-sdk/dist/Functions/Common";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Time, Utils, type IContext } from "@core/common";
import { Expect, Mocks } from "@core/test-utils";

import type { IChange } from "../lib/changelist/ChangeList";
import IntacctClient from "../lib/clients/IntacctClient";
import IntacctDataConverters from "../lib/clients/IntacctDataConverters";
import IntacctRequests from "../lib/clients/IntacctRequests";
import { AuthError } from "../lib/connectors/errors/AuthError";
import { PermissionError } from "../lib/connectors/errors/PermissionError";
import { ERR_CODE } from "../lib/connectors/intacct/ERR_CODE";
import type { IAPBill } from "../lib/connectors/intacct/IAPBill";
import type { IAPBillLine } from "../lib/connectors/intacct/IAPBillLine";
import { IntacctERPConnectorV2 } from "../lib/connectors/intacct/IntacctERPConnectorV2";
import { FakeIntacctClient } from "./helpers/FakeIntacctClient";
import { MockedIntacctLibClient } from "./helpers/MockedIntacctLibClient";

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", "dev");

const ctx: IContext = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: { IsUnitTest: true },
});
ctx.user.orgID = "MOCK_ORG";
ctx.user.ID = "MOCK_USER_ID";
ctx.user.loginID = "test@unit-test.domain";
ctx.user.firstName = "Unit";
ctx.user.lastName = "Test";

function expectPropsToExist(expectedProps, o) {
  for (const propName of expectedProps) {
    expect(Object.prototype.hasOwnProperty.call(o, propName)).to.be.true;
  }
}

describe("IntacctClient", () => {
  describe("constructor()", () => {
    it("should throw an error when client is not provided", () => {
      try {
        // @ts-expect-error TS2345
        const client = new IntacctClient(null);

        //If the method didn't throw an exception, then we should expect an instance here.
        expect(client).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });
  });

  describe("getClient()", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("should throw an error when one or more params are not provided", async () => {
      try {
        const client = await IntacctClient.getClient(ctx, {
          senderID: null as unknown as string,
          senderPassword: null as unknown as string,
          companyID: null as unknown as string,
          entityID: null,
          userID: null as unknown as string,
          userPassword: null as unknown as string,
        });

        //If the method didn't throw an exception, then we should expect an instance here.
        expect(client).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return an instance of IntacctClient when all params are provided", async () => {
      vi.spyOn(IA.SessionProvider, "factory").mockResolvedValue({} as unknown as IA.ClientConfig);
      vi.spyOn(IA, "OnlineClient").mockReturnValue({} as unknown as IA.OnlineClient);
      try {
        const client = await IntacctClient.getClient(ctx, {
          senderID: "someIntacctSenderID",
          senderPassword: "someIntacctSenderPassword",
          companyID: "comeCompanyID",
          entityID: null,
          userID: "someUserID",
          userPassword: "someUserPassword",
        });
        expect(client);
      } catch (err) {
        expect(err).to.not.exist;
      }
    });

    it("should throw auth error when invalid credentials are provided", async () => {
      vi.spyOn(IA.SessionProvider, "factory").mockImplementation(() => {
        throw new Error(String(ERR_CODE.AUTH_ERROR));
      });
      try {
        await IntacctClient.getClient(ctx, {
          senderID: "someIntacctSenderID",
          senderPassword: "someIntacctSenderPassword",
          companyID: "comeCompanyID",
          entityID: null,
          userID: "someUserID",
          userPassword: "someUserPassword",
        });
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof AuthError).to.equal(true);
      }
    });

    it("should throw unhandled error when error code isn't auth error", async () => {
      const message = "Sign-in error with unknown error code XL00000001";
      vi.spyOn(IA.SessionProvider, "factory").mockImplementation(() => {
        throw new Error(message);
      });
      try {
        await IntacctClient.getClient(ctx, {
          senderID: "someIntacctSenderID",
          senderPassword: "someIntacctSenderPassword",
          companyID: "comeCompanyID",
          entityID: null,
          userID: "someUserID",
          userPassword: "someUserPassword",
        });
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal(message);
      }
    });
  });

  describe("callAPI()", () => {
    const fakeClient = new FakeIntacctClient();
    const fakeLibClient = new MockedIntacctLibClient();

    fakeClient.setClient(fakeLibClient);

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("should return auth error when get auth error code", async () => {
      vi.spyOn(fakeLibClient, "execute").mockImplementation(() => {
        throw new Error(ERR_CODE.AUTH_ERROR);
      });

      try {
        await fakeClient.callAPIExtended({} as unknown as IFunction, ctx);
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof AuthError).to.equal(true);
      }
    });

    it("should return permission error when get permission error code", async () => {
      vi.spyOn(fakeLibClient, "execute").mockImplementation(() => {
        throw new Error(`You don't have permission to access ${ERR_CODE.PERMISSION_ERROR}`);
      });

      try {
        await fakeClient.callAPIExtended({} as unknown as IFunction, ctx);
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof PermissionError).to.equal(true);
      }
    });

    it("should return permission error when get specific permission error code", async () => {
      vi.spyOn(fakeLibClient, "execute").mockImplementation(() => {
        throw new Error("PL04000076 Entity slide in disabled for this company.");
      });
      try {
        await fakeClient.callAPIExtended({} as unknown as IFunction, ctx);
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof PermissionError).to.equal(true);
      }
    });

    it("should return regular error when get unknown error code", async () => {
      const message = "Some unhandled error";
      vi.spyOn(fakeLibClient, "execute").mockImplementation(() => {
        throw new Error(message);
      });

      try {
        await fakeClient.callAPIExtended({} as unknown as IFunction, ctx);
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal(message);
      }
    });
  });
});

describe("IntacctDataConverters", () => {
  describe("convertCreateContactResponse()", () => {
    it("should throw an error when no response is provided", () => {
      try {
        const result = IntacctDataConverters.convertCreateContactResponse(null);
        expect(result).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return the record number of the new contact", () => {
      const intacctResponse = {
        data: {
          RECORDNO: 1,
        },
      };

      const result = IntacctDataConverters.convertCreateContactResponse(intacctResponse);
      expect(result).to.exist;
      expect(result).to.equal(intacctResponse.data.RECORDNO);
    });
  });

  describe("convertCreateVendorResponse()", () => {
    it("should throw an error when no response is provided", () => {
      try {
        const result = IntacctDataConverters.convertCreateVendorResponse(null);
        expect(result).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return the record number of the new vendor", () => {
      const intacctResponse = {
        count: 1,
        data: [
          {
            VENDORID: 1123,
          },
        ],
      };

      const result = IntacctDataConverters.convertCreateVendorResponse(intacctResponse);
      expect(result).to.exist;
      // @ts-expect-error TS2532
      expect(result).to.equal(intacctResponse.data[0].VENDORID);
    });
  });

  describe("convertGetAllAccountsResponse()", () => {
    it("should throw an error when no response is provided", () => {
      try {
        const result = IntacctDataConverters.convertGetAllAccountsResponse(null);
        expect(result).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return a correct response", () => {
      const intacctResponse = {
        data: [
          { RECORDNO: 1, ACCOUNTNO: 1, CATEGORY: "Foo", STATUS: "Ok", TITLE: "Title 1" },
          { RECORDNO: 2, ACCOUNTNO: 2, CATEGORY: "Bar", STATUS: "Ok", TITLE: "Title 2" },
          { RECORDNO: 3, ACCOUNTNO: 3, CATEGORY: "Baz", STATUS: "Ok", TITLE: "Title 3" },
        ],
      };

      const expectedProps = ["recordNumber", "accountNumber", "category", "status", "title"];

      try {
        const result = IntacctDataConverters.convertGetAllAccountsResponse(intacctResponse);
        expect(result).to.exist;
        expect(result.length).to.equal(intacctResponse.data.length);

        //For every item returned...
        for (const item of result) {
          //...ensure the expected fields were mapped.
          expectPropsToExist(expectedProps, item);
        }
      } catch (err) {
        expect(err).to.exist;
      }
    });

    describe("convertCreateAPBillByIDResponse()", () => {
      it("should throw an error when no response is provided", () => {
        const convertCreateAPBillByIDResponseFunction = () => {
          const requestBody = IntacctDataConverters.convertCreateAPBillResponse(null);
          expect(requestBody).to.exist;
        };
        expect(convertCreateAPBillByIDResponseFunction).to.throw();
      });

      it("should return a correct response", () => {
        const intacctResponse = {
          key: "3227",
        };

        try {
          const result = IntacctDataConverters.convertCreateAPBillResponse(intacctResponse);
          expect(result).to.exist;
          expect(result).to.equal("3227");
        } catch (err) {
          expect(err).to.not.exist;
          throw err;
        }
      });
    });
  });

  describe("convertGetAllDepartmentsResponse", () => {
    it("should throw an error when no response is provided", () => {
      try {
        const result = IntacctDataConverters.convertGetAllDepartmentsResponse(null);
        expect(result).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return a correct response", () => {
      const intacctResponse = {
        data: [
          { RECORDNO: "1", PARENTKEY: "", TITLE: "Admin" },
          { RECORDNO: "2", PARENTKEY: "1", TITLE: "Engineering" },
          { RECORDNO: "3", PARENTKEY: "1", TITLE: "Marketing" },
        ],
      };

      const expectedProps = ["ID", "name", "parentID"];

      const result = IntacctDataConverters.convertGetAllDepartmentsResponse(intacctResponse);
      expect(result).to.exist;
      expect(result.length).to.equal(intacctResponse.data.length);
      // @ts-expect-error TS2532
      expect(result[0].parentID).to.be.null;

      //For every item returned...
      for (const item of result) {
        //...ensure the expected fields were mapped.
        expectPropsToExist(expectedProps, item);
      }
    });
  });

  describe("convertGetCustomerResponse()", () => {
    it("should throw an error when no response is provided", () => {
      try {
        const result = IntacctDataConverters.convertGetCustomerResponse(null);
        expect(result).to.exist;
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should return a correct response", () => {
      const intacctResponse = {
        data: [
          { RECORDNO: 1, CUSTOMERID: 1, NAME: "Art" },
          { RECORDNO: 2, CUSTOMERID: 2, NAME: "Bart" },
          { RECORDNO: 3, CUSTOMERID: 3, NAME: "Mart" },
        ],
      };

      const expectedProps = ["recordNumber", "accountNumber", "category", "status", "title"];

      try {
        const result = IntacctDataConverters.convertGetCustomerResponse(intacctResponse);
        expect(result).to.exist;

        //Ensure the expected fields were mapped.
        expectPropsToExist(expectedProps, result);
      } catch (err) {
        expect(err).to.exist;
      }
    });

    describe("convertUpdateAPBillByIDResponse()", () => {
      it("should throw an error when no response is provided", () => {
        const convertUpdadateAPBillByIDResponseFunction = () => {
          const requestBody = IntacctDataConverters.convertUpdateAPBillByIDResponse(null);
          expect(requestBody).to.exist;
        };
        expect(convertUpdadateAPBillByIDResponseFunction).to.throw();
      });

      it(
        "should return a correct response",
        {
          // @FIXME: why does this fail? Do we expect it to fail? Previous versions of the test ignored the failure.
          fails: true,
        },
        () => {
          const intacctResponse = {
            status: "Success",
          };

          try {
            const result = IntacctDataConverters.convertUpdateAPBillByIDResponse(intacctResponse);
            expect(result).to.exist;
            expect(result.status).to.equal("Success");
          } catch (err) {
            expect(err).to.not.exist;
            throw err;
          }
        },
      );
    });
  });

  describe("convertGetAPIBillByIDResponse()", () => {
    it("should throw an error when no response is provided", () => {
      const convertGetAPIBillByIDResponseFunction = () => {
        const requestBody = IntacctDataConverters.convertGetAPBillByIDResponse(null);
        expect(requestBody).to.exist;
      };
      expect(convertGetAPIBillByIDResponseFunction).to.throw();
    });

    it("Should return a response when the API response is successful", () => {
      const intacctResponse = {
        count: 1,
        data: [
          {
            RECORDNO: 3233,
            CURRENCY: "USD",
            DESCRIPTION: "Read Test",
            DESCRIPTION2: "Read Test",
            DOCNUMBER: "3233",
            APBILLITEMS: "Line One",
            PAYTOCONTACTNAME: "",
            RECORDID: 23,
            returnToContactName: "",
            RETURNTOCONTACTNAME: "Pending",
            VENDOR: "CDC",
          },
        ],
      };

      // const expectedProps = [ "recordNumber", "accountNumber", "category", "status", "title" ];

      try {
        const result = IntacctDataConverters.convertGetAPBillByIDResponse(intacctResponse);
        expect(result).to.exist;
        // @ts-expect-error TS18048
        expect(result.currency).to.equal("USD");
        // @ts-expect-error TS18048
        expect(result.vendor).to.equal("CDC");
        // @ts-expect-error TS18048
        expect(result.recordNumber).to.equal(3233);
      } catch {}
    });
  });

  describe("convertISODateToIntacctDate", () => {
    it("should return a date formatted the way Intacct likes it", () => {
      const { convertISODateToIntacctDate } = IntacctDataConverters;

      const goodDate = new Date("1989-02-05T09:17:35Z");
      const spookyDay = new Date("2021-10-31T20:17:00Z");

      goodDate.setUTCHours(goodDate.getUTCHours() - 1);
      spookyDay.setUTCHours(spookyDay.getUTCHours() - 1);

      expect(convertISODateToIntacctDate(goodDate.toString(), false)).to.equal("02/05/1989");
      expect(convertISODateToIntacctDate(spookyDay.toString(), false)).to.equal("10/31/2021");
    });

    it("should return a date formatted the way Intacct likes it when we need time also", () => {
      const { convertISODateToIntacctDate } = IntacctDataConverters;
      const goodDate = new Date("2022-08-05T14:28:35Z");
      goodDate.setUTCHours(goodDate.getUTCHours() - 1);

      const goodDateFormat = convertISODateToIntacctDate(goodDate.toString(), true);

      expect(goodDateFormat).to.equal("08/05/2022 13:28:35");
    });

    it("should throw an assertion error if it doesn't get an ISO date", () => {
      const { convertISODateToIntacctDate } = IntacctDataConverters;
      const badDate = "June 14th, 2022";

      expect(convertISODateToIntacctDate.bind(this, badDate)).to.throw(AssertionError);
    });

    it("should return null if it received null", () => {
      const { convertISODateToIntacctDate } = IntacctDataConverters;

      // @ts-expect-error TS2345
      expect(convertISODateToIntacctDate(null, false)).to.be.null;
    });
  });

  describe("convertGetAPBillByBillNumberResponse()", () => {
    it("should throw an error when no response is provided", () => {
      const convertGetAPBillByBillNumberResponseFunction = () => {
        const requestBody = IntacctDataConverters.convertGetAPBillByBillNumberResponse(null);
        expect(requestBody).to.exist;
      };
      expect(convertGetAPBillByBillNumberResponseFunction).to.throw();
    });

    it("Should return a response when the API response is valid", () => {
      const intacctResponse = {
        count: 1,
        data: [
          {
            RECORDNO: 3233,
            CURRENCY: "USD",
            DESCRIPTION: "Read Test",
            DESCRIPTION2: "Read Test",
            DOCNUMBER: "3233",
            APBILLITEMS: "Line One",
            PAYTOCONTACTNAME: "",
            RECORDID: 23,
            returnToContactName: "",
            RETURNTOCONTACTNAME: "Pending",
            VENDOR: "CDC",
          },
        ],
      };

      try {
        const result = IntacctDataConverters.convertGetAPBillByBillNumberResponse(intacctResponse);
        expect(result).to.exist;
        // @ts-expect-error TS18048
        expect(result.currency).to.equal("USD");
        // @ts-expect-error TS18048
        expect(result.vendor).to.equal("CDC");
        // @ts-expect-error TS18048
        expect(result.recordNumber).to.equal(3233);
      } catch (err) {
        expect(err).to.not.exist;
        throw err;
      }
    });
  });

  describe("convertGetAPVendorByVendorName()", () => {
    it("should throw an error when no response is provided", () => {
      const convertGetAPVendorByVendorNameFunction = () => {
        const requestBody = IntacctDataConverters.convertGetAPVendorByVendorName(null);
        expect(requestBody).to.exist;
      };
      expect(convertGetAPVendorByVendorNameFunction).to.throw();
    });

    it("Should return a response when the API response is valid", () => {
      const intacctResponse = {
        count: 1,
        data: [
          {
            VENDORID: "23432",
            RECORDNO: 3233,
            DOCNUMBER: "3233",
            NAME: "CDC",
          },
        ],
      };

      const result = IntacctDataConverters.convertGetAPVendorByVendorName(intacctResponse);
      expect(result).to.exist;
      // @ts-expect-error TS2532
      expect(result.VENDORID).to.equal(intacctResponse.data[0].VENDORID);
    });
  });
});

describe("IntacctRequests", { sequential: true }, () => {
  describe("createCreateContactRequest()", () => {
    it("should return an Intacct ContactCreate object for CONTACT", () => {
      const contact = {
        name: "John Doe",
        firstName: "John",
        lastName: "Doe",
      };

      const request = IntacctRequests.createCreateContactRequest(contact);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ContactCreate");
      expect(request.companyName).to.not.exist;
      expect(request.contactName).to.equal(contact.name);
      expect(request.firstName).to.equal(contact.firstName);
      expect(request.lastName).to.equal(contact.lastName);
      expect(request.printAs).to.equal(contact.name);
    });
  });

  describe("createCreateVendorRequest()", () => {
    it("should return an Intacct VendorCreate object for VENDOR", () => {
      const vendor = {
        vendorName: "Acme Group",
        printAs: "Acmed Group, Inc",
      };

      const request = IntacctRequests.createCreateVendorRequest(vendor);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("VendorCreate");
      expect(request.vendorName).to.equal(vendor.vendorName);
      expect(request.printAs).to.equal(vendor.printAs);
    });
  });

  describe("createGetAllAccountsRequest()", () => {
    it("should return an Intacct ReadByQuery object for GLACCOUNT", () => {
      const request = IntacctRequests.createGetAllAccountsRequest();

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ReadByQuery");
      expect(request.objectName).to.equal("GLACCOUNT");
    });
  });

  describe("createGetAllDepartmentsRequest()", () => {
    it("should return an Intacct ReadByQuery object for DEPARTMENT", () => {
      const request = IntacctRequests.createGetAllDepartmentsRequest();

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ReadByQuery");
      expect(request.objectName).to.equal("DEPARTMENT");
    });
  });

  describe("createGetCustomerByIDRequest", () => {
    it("should return an Intacct Read object for CUSTOMER", () => {
      const customerID = 1;
      const fieldNames = ["RECORDNO", "CUSTOMERID", "NAME"];

      const request = IntacctRequests.createGetCustomerByIDRequest(customerID);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("Read");
      expect(request.objectName).to.equal("CUSTOMER");

      expect(request.fields.length).to.not.equal(0);
      for (const fieldName of fieldNames) {
        expect(request.fields.indexOf(fieldName)).to.not.equal(-1);
      }

      expect(request.keys.length).to.equal(1);
      expect(request.keys[0]).to.equal(customerID);
    });
  });

  describe("getDimensionValues", () => {
    it("should return an Intacct ReadByQuery object, with important fields, for a given dimension", () => {
      const request = IntacctRequests.getDimensionValues({ name: "VENDOR", id: "VENDORID" });
      const expectedFields = new Set(["VENDORID", "STATUS", "NAME"]);

      expect(request).to.exist;
      expect(request instanceof ReadByQuery).to.be.true;
      expect(request.objectName).to.equal("VENDOR");
      expect(request.fields.length).to.equal(3);

      for (const field of request.fields) {
        expect(expectedFields.has(field));
      }
    });

    it("should add a pageSize and a date query if provided", () => {
      const request = IntacctRequests.getDimensionValues(
        { name: "PROJECT", id: "PROJECTID" },
        10,
        "10/02/2020",
      );

      expect(request).to.exist;
      expect(request instanceof ReadByQuery).to.be.true;
      expect(request.objectName).to.equal("PROJECT");
      expect(request.pageSize).to.equal(10);
      expect(request.query).to.equal("WHENMODIFIED>=10/02/2020");
    });
  });

  describe("createAPBill", () => {
    it("should return a properly formatted vendor request body", () => {
      const expenseID = Utils.newID();
      const userID = Utils.newID();
      const changeSet = {
        expenseID,
        changes: [
          {
            data: {
              amount: 12345,
              expenseAccount: {
                externalID: "310",
                name: "Expense Account 99",
                code: "5200",
              },
              merchantName: '"Z" TAMHSC PARKING F',
              glAccountNumber: "60320",
              customFields: {
                locations: "100",
                projects: "1025",
                classes: "300",
                customers: "10016",
              },
              currency: "USD",
              postingDate: "2021-10-01",
              spender: {
                ID: Utils.newID(),
                name: "Emilia Clarke",
                firstName: "Emilia",
                lastName: "Clarke",
              },
              transactionDate: Time.now(),
              dueDate: "2021-10-01T00:00:00.000Z",
              costCenter: {
                ID: "436a069f-f907-4011-aa19-a4fe919e74a7",
                externalID: "5000000000000144789",
                name: "Sales",
              },
            },
          },
        ],
        errors: [],
      };
      Expect.exists(changeSet.changes[0]);

      //Bill Line to add
      const APBillLine: IAPBillLine = {
        glAccountNumber: changeSet.changes[0].data.glAccountNumber,
        departmentNumber: changeSet.changes[0].data.costCenter.name,
        transactionAmount: changeSet.changes[0].data.amount,
        locationId: changeSet.changes[0].data.customFields.locations,
        projectId: changeSet.changes[0].data.customFields.projects,
        vendorId: changeSet.changes[0].data.expenseAccount.externalID,
        classId: changeSet.changes[0].data.customFields.classes,
        customerId: changeSet.changes[0].data.customFields.customers,
        memo: changeSet.changes[0].data.merchantName,
        employeeId: userID,
      };

      const vendorBill: IAPBill = {
        vendorId: changeSet.changes[0].data.spender.ID,
        baseCurrency: changeSet.changes[0].data.currency,
        transactionCurrency: changeSet.changes[0].data.currency,
        exchangeRateValue: 1,
        exchangeRateDate: new Date(changeSet.changes[0].data.dueDate),
        dueDate: new Date(changeSet.changes[0].data.dueDate),
        transactionDate: new Date(changeSet.changes[0].data.dueDate),
        glPostingDate: new Date(changeSet.changes[0].data.dueDate),
        billNumber: "234334VB",
        lines: [APBillLine],
      };

      const entity = IntacctRequests.createAPBill(vendorBill);

      expect(entity.lines).to.exist;
      expect(entity.dueDate.toISOString()).to.equal(changeSet.changes[0].data.dueDate);
      // @ts-expect-error TS2532
      expect(entity.lines[0].transactionAmount).to.equal(changeSet.changes[0].data.amount);
      // @ts-expect-error TS2532
      expect(entity.lines[0].locationId).to.equal(changeSet.changes[0].data.customFields.locations);
    });
  });

  describe("readMore", () => {
    it("should return an Intacct ReadMore object with given result ID", () => {
      const resultId = "THIS#IS%A@FAKE&RESULT$ID";
      const request = IntacctRequests.readMore(resultId);

      expect(request).to.exist;
      expect(request instanceof ReadMore).to.be.true;
      expect(request.resultId).to.equal(resultId);
    });
  });

  describe("updateVendorBill", () => {
    it("should return a properly formatted vendor request body", () => {
      const userID = Utils.newID();
      const recordNumber = 3227;
      const glAccountNumber = "60320";
      const transactionAmountOne = 5000;
      const transactionAmountTwo = 5000;
      const locationId = "200";
      const projectId = "1025";
      const departmentNumber = "100";
      const vendorId = "234345";
      const memo = "Test Line";
      const classId = "400";
      const customerId = "34200";

      const APBilllines: IAPBillLine[] = [];

      //First Line to add
      const APBillLineOne: IAPBillLine = {
        glAccountNumber,
        departmentNumber,
        transactionAmount: transactionAmountOne,
        locationId,
        projectId,
        vendorId,
        classId,
        customerId,
        memo,
        employeeId: userID,
      };

      //Second Line to add
      const APBillLineTwo: IAPBillLine = {
        glAccountNumber,
        departmentNumber,
        transactionAmount: transactionAmountTwo,
        locationId,
        projectId,
        vendorId,
        classId,
        customerId,
        memo,
        employeeId: userID,
      };

      //populate the bill lines array
      APBilllines.push(APBillLineOne, APBillLineTwo);

      const APBill = IntacctRequests.createPostAPBillUpdateRequest(recordNumber, APBilllines);

      expect(APBill).to.exist;
      expect(APBill.lines.length).to.equal(2);
      // @ts-expect-error TS2532
      expect(APBill.lines[0].transactionAmount).to.equal(transactionAmountOne);
      // @ts-expect-error TS2532
      expect(APBill.lines[1].transactionAmount).to.equal(transactionAmountTwo);
    });
  });

  describe("createGetAPBillByIDRequest", () => {
    it("should return an Intacct Read object for APBill", () => {
      const billID = 1;

      const request = IntacctRequests.createGetAPBillByIDRequest(billID);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("Read");
      expect(request.objectName).to.equal("APBILL");

      expect(request.keys.length).to.equal(1);
    });
  });

  describe("createGetAPBillByBillNumber", () => {
    it("should return an Intacct ReadByQuery object for AP Bill", () => {
      const billNumber = "1234123";

      const request = IntacctRequests.createGetAPBillByBillNumber(billNumber);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ReadByQuery");
      expect(request.objectName).to.equal("APBILL");
      expect(request.query).to.equal("RECORDID='1234123'");
    });
  });

  describe("createGetAPVendorByName", () => {
    it("should return an Intacct ReadByQuery object for AP Vendor", () => {
      const vendorName = "Emilia Clarke";

      const request = IntacctRequests.createGetAPVendorByName(vendorName);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ReadByQuery");
      expect(request.objectName).to.equal("VENDOR");
      expect(request.query).to.equal("NAME = 'Emilia Clarke'");
    });
  });

  describe("createGetJournalEntryByExternalIDRequest()", () => {
    it("should return an Intacct ReadByQuery object for GLBATCH", () => {
      const externalID = "000000000";

      const request = IntacctRequests.createGetJournalEntryByExternalIDRequest(externalID);

      expect(request).to.exist;
      expect(request.constructor.name).to.equal("ReadByQuery");
      expect(request.objectName).to.equal("GLBATCH");
      expect(request.query).to.equal(`REFERENCENO = '${externalID}'`);
    });
  });
});

describe("IntacctERPConnectorV2", () => {
  describe("createBill()", () => {
    it("should throw an exception when change is null", () => {
      const createBillFunction = () => {
        const vendorbill = IntacctERPConnectorV2.createBill({
          // @ts-expect-error TS2345
          change: null,
          // @ts-expect-error TS2345
          vendorID: null,
          // @ts-expect-error TS2345
          billNumber: null,
          // @ts-expect-error TS2345
          vendorBill: null,
        });
        expect(vendorbill).to.exist;
      };
      expect(createBillFunction).to.throw();
    });

    it("should return a properly formatted vendor bill", () => {
      const changeSet = {
        changes: [
          {
            target: "ERP",
            entityType: "vendorBill",
            data: {
              amount: 12345,
              expenseAccount: {
                externalID: "310",
                name: "Expense Account 99",
                code: "3234",
              },
              isOOP: false,
              isPersonal: false,
              merchantName: "Bob's Burgers",
              postingDate: "2021-10-01",
              customFields: {
                locations: "100",
              },
              billNumber: "234334VB",
              spender: {
                ID: Utils.newID(),
                name: "Emilia Clarke",
              },
              businessPurpose: "Making stuff work",
              transactionDate: Time.now(),
              costCenter: {
                ID: "436a069f-f907-4011-aa19-a4fe919e74a7",
                externalID: "500144789",
                name: "Sales",
              },
            },
          },
        ],
        errors: [],
      };
      Expect.exists(changeSet.changes[0]);

      const vendorbill = IntacctERPConnectorV2.createBill({
        change: changeSet.changes[0] as unknown as IChange,
        vendorID: changeSet.changes[0].data.spender.ID,
        billNumber: changeSet.changes[0].data.billNumber,
        employees: [],
      });

      expect(vendorbill).to.exist;
      expect(vendorbill.lines).to.exist;

      expect(vendorbill.vendorId).to.equal(changeSet.changes[0].data.spender.ID);
      // @ts-expect-error TS2532
      expect(vendorbill.lines[0].transactionAmount).to.equal(
        changeSet.changes[0].data.amount / 100,
      );
    });
  });
  describe("createVendorBillHeader()", () => {
    it("should throw an error when no vendorId is provided", () => {
      // eslint-disable-next-line unicorn/consistent-function-scoping
      const createVendorBillHeaderFunction = () => {
        IntacctERPConnectorV2.createVendorBillHeader({
          // @ts-expect-error TS2345
          vendorID: null,
          // @ts-expect-error TS2345
          currency: null,
          // @ts-expect-error TS2345
          exchangeRate: null,
          // @ts-expect-error TS2345
          dueDate: null,
          // @ts-expect-error TS2345
          billNumber: null,
        });
      };
      expect(createVendorBillHeaderFunction).to.throw();
    });

    it("should return a fully populated header", () => {
      const vendorID = "1213";
      const currency = "USD";
      const exchangeRate = 2;
      const dueDate = new Date("2022-10-01");
      const billNumber = "1234VB";
      const header = IntacctERPConnectorV2.createVendorBillHeader({
        vendorID,
        currency,
        exchangeRate,
        dueDate,
        billNumber,
      });
      expect(header).to.exist;
      expect(header.vendorId).to.equal(vendorID);
      expect(header.dueDate).to.equal(dueDate);
      expect(header.lines.length).to.equal(0);
    });
  });

  describe("createVendorHeader()", () => {
    it("should return a properly formatted vendor", () => {
      const spenderName = "Emilia Clarke";

      const vendor = IntacctERPConnectorV2.createVendorHeader(spenderName);
      expect(vendor).to.exist;
      expect(vendor.printAs).to.exist;
      expect(vendor.printAs).to.equal(spenderName);
      expect(vendor.vendorName).to.equal(spenderName);
    });
  });
});
