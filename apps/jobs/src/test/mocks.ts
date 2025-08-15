import { Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

export class UnitTestRequest extends Mocks.ServiceRequest {
  send() {
    this.ctx.logger.info("Sending mock REST request to " + this.resourcePath + "...");

    switch (this.resourcePath) {
      case "/v3.0/search/{orgID}/private":
      case "/v3.0": {
        return Promise.resolve({
          items: [
            {
              costCenterName: "Company",
              receiptAffidavit: {
                receiptAffidavitAvailable: false,
              },
              dateTime: "2019-09-11T20:35:06.000Z",
              isApproved: false,
              hasReceipts: false,
              status: "submitted",
              requiresAttention: true,
              transactionID: "589254741067453",
              isPersonal: false,
              updatedDateTime: "2019-09-12T16:29:09.886Z",
              isTransactionSettled: true,
              expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
              splits: [],
              ID: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
              relatedTransactions: [
                {
                  type: 0,
                  amount: 770,
                  id: "1004728",
                },
                {
                  amount: 875,
                  id: "1005125",
                  type: 3,
                  responseCode: "00",
                },
              ],
              flags: null,
              hasSplits: false,
              merchant: {
                name: "JUJUBEET  WA SQ",
                categoryCode: "5814",
                ID: "7cf3c679-2b85-481d-9fd3-e0c84b4ab658",
                rawName: "JUJUBEET  WA SQ          BELLEVUE     WA",
              },
              expenseTypeName: "Dining & Meals",
              attendees: null,
              costCenterID: "545f15a1-6cee-4888-959d-d00ad2407335",
              userID: "5c79df28a702b82ea30c628f",
              userFullName: "Bernie Sanders",
              userFirstName: "Bernie",
              userLastName: "Sanders",
              postedDateTime: "2019-09-12T16:28:25.000Z",
              amount: 875,
              isASplit: false,
              currencyCode: "USD",
              approvals: [],
            },
            {
              costCenterName: "Company",
              receiptAffidavit: {
                receiptAffidavitAvailable: false,
              },
              dateTime: "2019-08-29T19:59:39.000Z",
              isApproved: false,
              hasReceipts: false,
              status: "submitted",
              requiresAttention: true,
              transactionID: "389241719780576",
              isPersonal: false,
              updatedDateTime: "2019-09-09T18:09:27.661Z",
              policyID: "3a0673e1-3039-471c-91c3-07a24606530e",
              isTransactionSettled: true,
              expenseTypeID: "ad305a52-37e8-4a8e-969d-4585060e96bc",
              splits: [],
              ID: "ded82d31-0e5c-4785-b246-8cc405343166",
              areSplitsInDraft: true,
              relatedTransactions: [
                {
                  type: 0,
                  amount: 120,
                  id: "1002517",
                },
                {
                  amount: 120,
                  id: "1002586",
                  type: 3,
                  responseCode: "00",
                },
              ],
              flags: null,
              hasSplits: true,
              merchant: {
                name: "CENTER ID",
                categoryCode: "5734",
                ID: "20d1b5b1-cd90-460d-85b4-8f67d6f72b75",
                rawName: "CENTER ID                BELLEVUE     WA",
              },
              expenseTypeName: "Software Licenses",
              attendees: null,
              costCenterID: "545f15a1-6cee-4888-959d-d00ad2407335",
              userID: "5c79df28a702b82ea30c628f",
              userFullName: "Bernie Sanders",
              userFirstName: "Bernie",
              userLastName: "Sanders",
              postedDateTime: "2019-08-30T03:36:47.000Z",
              amount: 120,
              isASplit: false,
              currencyCode: "USD",
              approvals: [],
            },
          ],
        });
      }
      case "/v3.0/{expenseID}/status": {
        return Promise.resolve(null);
      }
      case "/v3.0/{userID}/private": {
        return this.pathParams.userID === "INVALID"
          ? Promise.resolve()
          : Promise.resolve({
              ID: Utils.newID(),
              orgID: "UNITTESTORG",
              emailAddress: "test@test.com",
              firstName: "Karen",
              lastName: "Krackalackin",
              loginID: "test@test.com",
              billingAddress: {
                address: "user billing",
                city: "tightsqueeze",
                country: "USA",
                state: "VA",
                postalCode: "123456",
              },
              cards: [
                {
                  ID: "1",
                  cardReferenceID: "110510964645", //"9110510978207"
                },
              ],
            });
      }
      case "/v3.0/changeset": {
        return Promise.resolve(null);
      }
      case "/v3.0/syncjob": {
        return Promise.resolve(null);
      }
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}
