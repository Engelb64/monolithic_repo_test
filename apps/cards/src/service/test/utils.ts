import type { SNSEvent } from "aws-lambda";
import _ from "lodash";

import {
  CardBehavior,
  CardFormat,
  CardProgramType,
  CardStatus,
  type ICard,
  type ICardEntry,
} from "@core/cards-sdk";
import type { ICardStatusEventEnvelope, ICardTransactionEventEnvelope } from "@core/comdata";
import { Utils, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import type { i2cMsg } from "@core/processor-client";
import { Mocks, type IApiCaller } from "@core/test-utils";

import { CARDS_TABLE_NAME, Service } from "../service";

const testEvents = {
  Organizations: [
    {
      key: "f252fde2-fefd-413f-b12b-952ea5e55449",
      fiscalYearStartDate: "2017-01-01T16:00:00-08:00",
      name: "January Second1",
      ID: "f252fde2-fefd-413f-b12b-952ea5e55449",
      currencyCode: "USD",
      orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
      programID: null,
      stakeholderID: null,
      kycAMLComplete: false,
      cardPrograms: [
        {
          name: "Center ID Debit",
          bankSetup: {
            name: null,
            error: null,
            infoEntered: false,
            pennyTransfersVerified: false,
          },
          active: false,
          ID: "0eadbbf5-c580-49c8-b99a-9558f63679c6",
          programID: "0200",
          issueCards: false,
          stakeholderID: "januaf252d",
          shippingAddress: {
            address: "123 Main Street",
            city: "Oahu",
            state: "HI",
            postalCode: "99999",
            country: "USA",
          },
        },
        {
          ID: "MY_PAUSED_DEBIT_PROGRAM",
          active: true,
          issueCards: false,
          name: "Second Debit Program (can't issue cards)",
          programID: "DEBIT2",
          stakeholderID: "orgid",
          masterFundingAccountReferenceID: "316000008516",
        },
        {
          ID: "MY_INACTIVE_CREDIT_PROGRAM",
          active: false,
          issueCards: true,
          name: "My Debit Program",
          programID: "CREDIT2",
          stakeholderID: "orgid",
          masterFundingAccountReferenceID: "316000008516",
        },
        {
          ID: "MY_ACTIVE_CREDIT_PROGRAM",
          active: true,
          issueCards: true,
          name: "My Credit Program",
          programID: "CREDIT1",
          stakeholderID: "orgid",
          masterFundingAccountReferenceID: "316000008516",
          comdataID: {
            accountCode: "creditAccount",
            customerID: "creditCustomer",
          },
        },
        {
          ID: "MY_ACTIVE_DEBIT_PROGRAM",
          active: true,
          issueCards: true,
          name: "My Debit Program",
          programID: "0200",
          stakeholderID: "orgid",
          bankAccountReferenceID: "some-id",
          masterFundingAccountReferenceID: "316000008516",
          shippingAddress: {
            country: "USA",
            address: "855 106th Ave NE, #100",
            state: "WA",
            city: "Bellevue",
            postalCode: "98004",
          },
        },
      ],
      shippingAddress: {
        address1: "one street over",
        city: "nowheresville",
        country: "ABC",
        state: "OH",
        postalCode: "HOHOHO",
      },
    },
    {
      key: "f252fde2-fefd-413f-b12b-952325e55449",
      fiscalYearStartDate: "2017-01-01T16:00:03-08:00",
      name: "November Rain",
      ID: "f252fde2-fefd-413f-b12b-952325e55449",
      currencyCode: "USD",
      orgID: "f252fde2-fefd-413f-b12b-952325e55449",
      programID: null,
      stakeholderID: null,
      kycAMLComplete: false,
      cardPrograms: [
        {
          name: "Center ID Debit",
          ID: "b67683ee-1e47-47bb-8475-ba6eebbea9f7",
          bankSetup: {
            name: null,
            error: null,
            infoEntered: false,
            pennyTransfersVerified: false,
          },
          active: false,
          programID: "0200",
          issueCards: false,
          stakeholderID: "nov2d",
          shippingAddress: {
            address: "321 Main Street",
            city: "Fargo",
            state: "TX",
            postalCode: "11111",
            country: "USA",
          },
        },
      ],
    },
  ],
};

export class MockServiceRequest extends Mocks.ServiceRequest {
  static sentRequests:
    | Record<string, { method: string; path: string; body?: unknown }[]>
    | undefined;

  send() {
    if (MockServiceRequest.sentRequests) {
      let r = MockServiceRequest.sentRequests[this.lambdaFunctionName];
      if (!r) {
        r = [];
        MockServiceRequest.sentRequests[this.lambdaFunctionName] = r;
      }
      r.push({ method: this.httpMethod, path: this.resourcePath, body: this.body });
    }
    this.ctx.logger.info("Sending mock REST request to " + this.resourcePath + "...");

    if (this.lambdaFunctionName === "emails-v3-0-dev:mock") {
      switch (this.resourcePath) {
        case "/v3.0/locked-card-email/private":
          return Promise.resolve();
      }
    }

    if (this.lambdaFunctionName === "users-v3-0-dev:mock") {
      switch (this.resourcePath) {
        case "/v3.0":
        case "/v3.0/private":
          return Promise.resolve({
            items: [
              {
                ID: "12345",
                firstName: "John",
                lastName: "Doe",
              },
              {
                ID: "54321",
                firstName: "Jane",
                lastName: "Doe",
              },
              {
                ID: this.ctx.user.ID,
                firstName: this.ctx.user.firstName,
                lastName: this.ctx.user.lastName,
              },
            ],
          });
      }
    }

    if (this.lambdaFunctionName === "event-scheduler-v3-0-dev:mock") {
      return Promise.resolve();
    }

    switch (this.resourcePath) {
      case "/v3.0/locked-card-email/private":
        return Promise.resolve();
      case "/v3.0": {
        return Promise.resolve([
          {
            ID: "0200",
            name: "Debit (active, issuing cards)",
            type: CardProgramType.debit,
            active: true,
            issueCards: true,
            startingNumbers: "601999020",
          },
          {
            ID: "DEBIT2",
            name: "Debit (active, not issuing cards)",
            type: CardProgramType.debit,
            active: true,
            issueCards: false,
            startingNumbers: "601999020",
          },
          {
            ID: "CREDIT1",
            name: "Credit",
            type: CardProgramType.credit,
            active: true,
            issueCards: true,
            startingNumbers: "601999020",
          },
          {
            ID: "CREDIT2",
            name: "Credit",
            type: CardProgramType.credit,
            active: false,
            issueCards: true,
            startingNumbers: "601999020",
          },
        ]);
      }
      case "/v3.0/{userID}/private": // intentional fall-through
      case "/users/{userID}": {
        if (this.pathParams.userID === "INVALID") {
          return Promise.resolve();
        } else if (this.pathParams.userID === "2") {
          return Promise.resolve({
            ID: Utils.newID().replace(/-/g, ""),
            orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
            emailAddress: "unit@testfirstname.com",
            firstName: "TEST_FIRST_NAME",
            lastName: "TEST LAST NAME",
            loginID: "unit@testfirstname.com",
            billingAddress: {
              address: "user billing",
              city: "tightsqueeze",
              country: "USA",
              state: "VA",
              postalCode: "123456",
            },
            cards: [
              {
                ID: "2",
                cardReferenceID: "110510964645",
              },
            ],
          });
        } else if (this.pathParams.userID === "3") {
          return Promise.resolve({
            ID: Utils.newID().replace(/-/g, ""),
            orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
            emailAddress: "unit@testlastname.com",
            firstName: "TEST FIRST NAME",
            lastName: "TEST.LAST & NAME",
            loginID: "unit@testlastname.com",
            billingAddress: {
              address: "user billing",
              city: "tightsqueeze",
              country: "USA",
              state: "VA",
              postalCode: "123456",
            },
            cards: [
              {
                ID: "2",
                cardReferenceID: "110510964645",
              },
            ],
          });
        } else {
          return Promise.resolve({
            ID: Utils.newID().replace(/-/g, ""),
            orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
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
      }
      case "/v3.0/{userID}/cards": {
        // new card response
        const newCard = {
          ID: Utils.newID(),
          cardReferenceID: Utils.newID(),
          description: this.body.description,
          deviceID: this.body.deviceID,
          last4: this.body.last4,
          programID: this.body.programID,
          status: this.body.status,
          type: this.body.type,
        };
        return Promise.resolve(newCard);
      }
      case "/v3.0/{userID}/cards/{cardID}": {
        return Promise.resolve();
      }
      case "/v3.0/{organizationID}/private": // intentional fall-through
      case "/v3.0/{organizationID}": {
        const org = testEvents.Organizations?.find((organization) => {
          return organization.ID == this.pathParams.organizationID;
        });

        return Promise.resolve(
          org ?? {
            ID: this.pathParams.organizationID,
            stakeholderID: "fake-stake",
            shippingAddress: {
              address1: "one street over",
              city: "nowheresville",
              country: "ABC",
              state: "OH",
              postalCode: "HOHOHO",
            },
            cardPrograms: [
              {
                ID: "MY_PAUSED_DEBIT_PROGRAM",
                active: true,
                issueCards: false,
                name: "Second Debit Program (can't issue cards)",
                programID: "DEBIT2",
                stakeholderID: "orgid",
                masterFundingAccountReferenceID: "316000008516",
              },
              {
                ID: "MY_INACTIVE_CREDIT_PROGRAM",
                active: false,
                issueCards: true,
                name: "My Debit Program",
                programID: "CREDIT2",
                stakeholderID: "orgid",
                masterFundingAccountReferenceID: "316000008516",
              },
              {
                ID: "MY_ACTIVE_CREDIT_PROGRAM",
                active: true,
                issueCards: true,
                name: "My Credit Program",
                programID: "CREDIT1",
                stakeholderID: "orgid",
                masterFundingAccountReferenceID: "316000008516",
                comdataID: {
                  accountCode: "creditAccount",
                  customerID: "creditCustomer",
                },
              },
              {
                ID: "MY_ACTIVE_FLEET_PROGRAM",
                active: true,
                issueCards: true,
                name: "My Fleet Program",
                programID: "CREDIT3",
                stakeholderID: "orgid",
                masterFundingAccountReferenceID: "316000008516",
                comdataID: {
                  accountCode: "creditAccount",
                  customerID: "fleetCustomer",
                },
              },
              {
                ID: "MY_ACTIVE_DEBIT_PROGRAM",
                active: true,
                issueCards: true,
                name: "My Debit Program",
                programID: "0200",
                stakeholderID: "orgid",
                bankAccountReferenceID: "some-id",
                masterFundingAccountReferenceID: "316000008516",
                shippingAddress: {
                  country: "USA",
                  address: "855 106th Ave NE, #100",
                  state: "WA",
                  city: "Bellevue",
                  postalCode: "98004",
                },
                // fixme: add new
              },
            ],
          },
        );
      }

      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

/** Just an arbitrary "older" date so we can have some "old" closedAt cards for tests */
const closedAtOld = "2023-07-27T20:11:51.051Z";

/** A newer date so we can test get-cards with the excludeclosedbefore parameter */
export const closedAtRecent = new Date(
  new Date(closedAtOld).getTime() + 24 * 60 * 60 * 1000,
).toISOString();

export const getTestCards = (ctx: IContext): ICardEntry[] => [
  {
    ID: "13154267-23c2-46c8-a7c6-6637fcaaeab9",
    cardReferenceID: "RC2FHUBH1P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 888,
    limitProfile: "002",
    isLimitProfileLocked: true,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "dbc0bd9b-a36b-4fd0-b86b-c98950891fc5",
    cardReferenceID: "RC2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 888,
    limitProfile: "012",
    isLimitProfileLocked: false,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "cedfd6e9-26ac-481e-8ff4-2efe9ac0d98a",
    cardReferenceID: "RC3FHUBH3P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_FLEET_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 888,
    limitProfile: "010",
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "fleetCustomer",
    },
    balance: 888,
  },
  {
    ID: "f44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "RX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "f55026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "R33FHUBH2P",
    cardFormat: CardFormat.physical,
    cardBehavior: CardBehavior.singleTransaction,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    isPendingClose: true,
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "a44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "AX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    isActive: false,
    statusCode: CardStatus.Inactive,
    lockInfo: { isAdminLocked: true },
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "b44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "BX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "c44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "CX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    isActive: true,
    statusCode: CardStatus.Inactive,
    lockInfo: {
      isAdminLocked: false,
    },
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "d44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "DX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "e44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "EX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Inactive,
    isActive: true,
    lockInfo: { isAdminLocked: true },
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "aaa026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "AAAFHUBH2P",
    cardFormat: CardFormat.virtual,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Inactive,
    isActive: false,
    lockInfo: { isAdminLocked: true },
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "g44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "GX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Inactive,
    isActive: true,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    ID: "fea846b2-1c1c-4b3c-a26d-83e59f89e739",
    cardReferenceID: "QX2FZDBH2P",
    cardFormat: CardFormat.virtual,
    cardBehavior: CardBehavior.singleTransaction,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    isActive: true,
    isPendingClose: false,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },

  {
    ID: "v44026be-7d15-4e8d-affa-ea7f5c06a7a9",
    cardReferenceID: "VX2FHUBH2P",
    cardFormat: CardFormat.physical,
    orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
    cardholderID: "597927259140d272a115f11f",
    last4: "7344",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    type: CardProgramType.credit,
    statusCode: CardStatus.Inactive,
    limit: 888,
    timeStamp: "2023-11-01T20:47:29.414Z",
    firstName: "Karen",
    lastName: "Krackalackin",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "TEST-creditCustomer",
    },
    balance: 888,
  },
  {
    cardholderID: "59792727497425796a8136a3",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "110511853817",
    ID: "8faf8762-fedc-4582-110511853817",
    last4: "1234",
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2017-07-27T19:58:02.137Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    limit: 500000,
  },
  {
    cardholderID: "5979272713f40b08485e8e92",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854081",
    ID: "fedc-8faf8762-4582-110511854081",
    last4: "1234",
    orgID: "abc123",
    timeStamp: "2017-07-27T20:11:42.670Z",
    type: CardProgramType.debit,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: ctx.user.ID,
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854111",
    ID: "4582-8faf8762-fedc-110511854082",
    last4: "1234",
    orgID: ctx.user.orgID,
    timeStamp: "2017-07-27T21:10:42.670Z",
    type: CardProgramType.debit,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: ctx.user.ID,
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854222",
    ID: "110511854083-8faf8762-fedc-4588",
    last4: "1234",
    orgID: ctx.user.orgID,
    timeStamp: "2017-07-27T21:10:42.670Z",
    type: CardProgramType.mfa,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: ctx.user.ID,
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854589",
    ID: "110511854083-8faf8762-fedc-4589",
    last4: "1234",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: ctx.user.orgID,
    timeStamp: "2017-07-27T21:10:42.670Z",
    type: CardProgramType.debit,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: "5979298813f40b08485e8f87",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854549",
    ID: "8faf8762-4582-110511854549-fedc",
    last4: "1234",
    orgID: "abc123",
    timeStamp: "2017-07-27T20:19:54.309Z",
    type: CardProgramType.debit,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: "597927259140d272a115f11f",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854333",
    ID: "8faf8762-fedc-110511854130-4582",
    last4: "1234",
    orgID: "abc123",
    timeStamp: "2017-07-27T20:11:51.051Z",
    type: CardProgramType.debit,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: "597927259140d272a115f11f",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "110511854444",
    ID: "8faf8762-jaberwocky-11051185413",
    last4: "1234",
    orgID: "abc123",
    timeStamp: "2017-07-27T20:11:51.051Z",
    type: CardProgramType.mfa,
    statusCode: CardStatus.Open,
    limit: 0,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "1234567890",
    ID: "8faf8762-fedc-188",
    last4: "4321",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Stolen,
    limit: 100,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
    cardReferenceID: "1234567891",
    ID: "8faf8762-fedc-289",
    last4: "5736",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Closed,
    closedAt: closedAtOld,
    limit: 200,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "110511854130",
    ID: "8faf8762-fedc-110511854130",
    last4: "1234",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2017-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Open,
    limit: 100,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "1234567111",
    ID: "8faf8762-fedc-88",
    last4: "4321",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Stolen,
    limit: 100,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "1234567222",
    ID: "8faf8762-fedc-89",
    last4: "5736",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Closed,
    closedAt: closedAtRecent,
    limit: 200,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bc",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "1234567333",
    ID: "8faf8762-fedc-90",
    last4: "9486",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.Closed,
    closedAt: closedAtRecent,
    limit: 1000,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bd",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "1234567444",
    ID: "8faf8762-fedc-91",
    last4: "5736",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 5000,
  },
  {
    cardholderID: "5e221bc16c6b430f13d735bd",
    cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
    cardReferenceID: "1234567555",
    ID: "8faf8762-fedc-92",
    last4: "9486",
    comdataID: {
      accountCode: "creditAccount",
      customerID: "creditCustomer",
    },
    orgID: "f252fde2-fefd-413f-b12b-952325e55449",
    timeStamp: "2023-07-27T20:11:51.051Z",
    type: CardProgramType.credit,
    statusCode: CardStatus.IssuedInactive,
    limit: 3490,
  },
];

export const createTestCardApprovalRequest = async (callAPI: IApiCaller) => {
  const response = await callAPI<{ ID: string }>({
    httpMethod: "POST",
    url: "/v3.0/requests",
    queryParams: {
      orgID: "641073bab1d1729bf90fbbc5",
    },
    body: {
      requestor: "12345",
      cardInfo: {
        billingCity: "San Francisco",
        billingState: "CA",
        billingCountry: "US",
        billingZipOrPostalCode: "94105",
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
        userID: "12345",
        shippingMethod: "standard",
        limit: 1000,
        address: {
          address: "123 Main St",
          city: "San Francisco",
          state: "CA",
          postalCode: "94105",
          country: "US",
        },
      },
    },
  });

  if (!response.body?.ID) {
    throw new Error("Failed to create test card approval request");
  }

  return response.body.ID;
};

export const formatSNSEvent = (
  event: i2cMsg.INotifyEventAdvance | ICardTransactionEventEnvelope | ICardStatusEventEnvelope,
  topicARN = "arn:aws:sns:us-west-2:563373298995:i2c-notification",
) => {
  return {
    key: "333333",
    data: { userID: "12345" },
    Records: [
      {
        Sns: {
          TopicArn: topicARN,
          Subject: (event as i2cMsg.INotifyEventAdvance)?.Transaction?.TransactionType ?? null,
          Message: JSON.stringify(event),
        },
      },
    ],
  } as unknown as SNSEvent;
};

export const getCardEntry = async (
  ctx: IContext,
  cardReferenceID: string,
): Promise<ICardEntry | undefined> => {
  const [card] = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
    key: {
      cardReferenceID,
    },
  });
  return card;
};

export const getCardByID = async (
  ctx: IContext,
  cardID: string,
  { format = true }: { format?: boolean } = {},
) => {
  const data = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
    indexName: "ID-index",
    key: {
      ID: cardID,
    },
  });

  const card = data?.find((entry) => entry.ID === cardID);

  if (!card) {
    throw new Error(`Card with ID ${cardID} not found`);
  }

  return format ? Service.formatCardEntryForReturn(card) : (card as unknown as ICard);
};

export const seedTestCards = async (ctx: IContext, testCards?: ICardEntry[]) => {
  const chunks = _.chain(testCards || getTestCards(ctx))
    .map((card) => ({
      tableName: CARDS_TABLE_NAME,
      itemToPut: card,
    }))
    .chunk(25)
    .value();

  for (const chunk of chunks) {
    await getDBClient(ctx).write(...chunk);
  }
};
