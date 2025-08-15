import _ from "lodash";
import { expect } from "vitest";

import { CardStatus } from "@core/cards-sdk";
import { BookingType, type IMerchant, type IOrganization, type TMCName } from "@core/center-sdk";
import {
  CIDError,
  ITravelArrangerUserTypes,
  Utils,
  type IContext,
  type IUser,
  type IUserReference,
  type RoleCode,
} from "@core/common";
import { fake } from "@core/fake-data";
import type { LambdaApi } from "@core/service";
import { QueueType } from "@core/sqs";
import { Mocks, MockSQSClient } from "@core/test-utils";
import { getMockContext, LambdaContext } from "@core/test-utils/src/Mocks";
import type { SpotnanaProcessOrgResponse } from "@core/tmcs";

import { API } from "../api";
import type { Booking } from "../Booking";
import type { IAmadeusCredentials, IFlightInfo } from "../interfaces/IAmadeus";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import spotnanaUserListResponse from "./spotnanaData/userListResponse.json";

export const { UnitTestRequest, ServiceRequest } = Mocks;

export class MockSQS {
  public static queuedMessages: any[] = [];

  // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
  async send(message: any, dedupID?: string): Promise<void> {
    MockSQS.queuedMessages.push(message);
  }
}

export const TMCTripDetailsSyncClient = new MockSQSClient({
  type: QueueType.TMCTripDetails,
  name: "tmc-trips-details-sync-processor",
});
export const TMCTripDetailsSyncDLQClient = new MockSQSClient({
  type: QueueType.TMCTripDetailsSyncDLQ,
  name: "tmc-trips-details-sync-dlq",
});
export const TMCReceiptSQSClient = new MockSQSClient({
  type: QueueType.TMCReceipt,
  name: "tmc-receipt",
});
export const TMCOrgTripSyncClient = new MockSQSClient({
  type: QueueType.TMCOrgTripSync,
  name: "tmc-trips-org-sync-processor",
});
export const TMCOrgTripSyncDLQClient = new MockSQSClient({
  type: QueueType.TMCOrgTripSyncDLQ,
  name: "tmc-trips-org-sync-dlq",
});
export const TMCOrgTravelPoliciesSyncClient = new MockSQSClient({
  type: QueueType.TMCOrgTravelPoliciesSync,
  name: "tmc-travel-policies-org-sync-processor",
});
export const TMCOrgTravelPoliciesSyncDLQClient = new MockSQSClient({
  type: QueueType.TMCOrgTravelPoliciesSyncDLQ,
  name: "tmc-travel-policies-org-sync-dlq",
});
export const TMCUserDLQSQSClient = new MockSQSClient({
  type: QueueType.TMCUserDLQ,
  name: "tmc-userchange-dlq.fifo",
});
export const TasksSQSClient = new MockSQSClient({
  type: QueueType.TravelTasks,
  name: "travel-tasks",
});
export const TMCUserDLQSQS = new MockSQS();
export const ExpenseSQSClient = new MockSQS();

// helper to clean up bookings
export const cleanupBookingsUtils = async (ctx, bookingSourceIDs, bookingIDs) => {
  const mongoBooking = new MongoBooking(ctx);
  const mongoBookingSource = new MongoBookingSource(ctx);
  for (const ID of bookingSourceIDs) {
    try {
      await mongoBookingSource.deleteBookingSource(ID);
    } catch (e) {
      console.log(`Failed to cleanup bookingSource ${ID}`, e);
    }
  }
  for (const ID of bookingIDs) {
    try {
      await mongoBooking.deleteBooking(ID);
    } catch (e) {
      console.log(`Failed to cleanup bookingSource ${ID}`, e);
    }
  }
  return;
};

const propertyMapper = (f: Record<string, unknown>): unknown => f.property || f.name || "undefined";

/*
	Parses response from POST /v3.0/expense/evaluation and converts to field maps based on sections.
	Note: this is copied verbatim from forms/.../test/utils.ts and really should be moved to service-exports.
*/
export const getFieldsMap = (body) => {
  const {
    ["Expense Details"]: expenseDetailsSection,
    ["Trip Details"]: travelDetailsSection,
    ...parent
  } = _.keyBy(body?.fields || [], propertyMapper);

  const expenseDetailsSectionFieldsMap = _.keyBy(
    expenseDetailsSection?.fields || [],
    propertyMapper,
  );

  const { ["Booking"]: bookingDetailsSection, ...travelDetailsSectionFieldsMap } = _.keyBy(
    travelDetailsSection?.fields || [],
    propertyMapper,
  );

  const {
    ["Airfare"]: airfareSection,
    ["Car rental"]: carSection,
    ["Lodging"]: lodgingSection,
    ...bookingDetailsSectionFieldsMap
  } = _.keyBy(bookingDetailsSection?.fields || [], propertyMapper);

  return {
    expenseDetails: expenseDetailsSectionFieldsMap,
    tripDetails: travelDetailsSectionFieldsMap,
    bookingDetails: bookingDetailsSectionFieldsMap,
    airfareDetails: _.keyBy(airfareSection?.fields || [], propertyMapper),
    carDetails: _.keyBy(carSection?.fields || [], propertyMapper),
    lodgingDetails: _.keyBy(lodgingSection?.fields || [], propertyMapper),
    parent,
  };
};

export const cascadeDeleteBooking = async (
  booking: Booking,
  hardDelete: boolean,
  mongoBooking: MongoBooking,
  mongoBookingSource: MongoBookingSource,
  // eslint-disable-next-line max-params
): Promise<string[]> => {
  const sourceIDs: string[] = [];
  if (mongoBooking && mongoBookingSource && booking?.ID) {
    for (const source of booking?.sourceIDs ?? []) {
      if (source?.sourceID?.ID) {
        await mongoBookingSource.deleteBookingSource(
          source.sourceID.ID,
          hardDelete,
          "integration test bookingSource",
        );
        sourceIDs.push(source.sourceID.ID);
      }
    }
    await mongoBooking.deleteBooking(booking.ID, hardDelete, "integration test booking");
  }
  return sourceIDs;
};

const organizationNode = {
  organizationNode: {
    legalEntityNodes: [
      {
        legalEntity: {
          id: {
            id: "457bf940-5345-4d10-a59c-4b437f5e8ebd",
          },
        },
        offices: {},
      },
    ],
    organization: {
      id: {
        id: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
      },
      name: "test",
    },
  },
};

export const userCard = {
  ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
  cardReferenceID: "216000083027",
  orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
  cardholderID: "5bd20e8ebab6306950eadf86",
  last4: "1111",
  expirationYYMM: "4002", // Fix this before 2040!
  cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
  type: "debit",
  statusCode: CardStatus.Open,
  limit: 500,
};

export const travelerCard = {
  ID: "a419eeb0-1305-4687-b448-e2412ac1117d",
  cardReferenceID: "216000083028",
  orgID: "959cda07-d971-4bbe-818a-916e6112c84c",
  cardholderID: "5bd20e8ebab6306950eadf87",
  last4: "2222",
  expirationYYMM: "4001", // Fix this before 2040!
  cardProgramInstanceID: "70a337c9-99fd-43dc-a61d-4173343b9919",
  type: "debit",
  statusCode: CardStatus.Open,
  limit: 500,
};

// We'll need some IDs to ensure consistency for the actual UUID values for fake merchant IDs.
export const fakeAirfareMerchantID = fake.cid.ID();
export const fakeAirfareMCC = "3001"; // American Airlines
export const fakeAirfareCarrierCode = "AA";
export const fakeHotelMerchantID = fake.cid.ID();
export const fakeHotelMCC = "3614"; // AmericInn
export const fakeVehicleMerchantID = fake.cid.ID();
export const fakeVehicleMCC = "3357"; // Hertz

export class MockServiceRequest extends ServiceRequest {
  async send(): Promise<any> {
    let failure: CIDError | null = null;
    const [serviceName] = this.lambdaFunctionName.split("-");
    switch (serviceName) {
      case "users": {
        switch (this.resourcePath) {
          case "/v3.0/ssoinfo/{email}/private":
            return {
              /* this is only called with raw API call and needs a proper wrapper/mock */
            };
          case "/v3.0/{userID}/private": {
            return {
              lastName: "Manager",
              cards: [
                {
                  ID: "9bc40c27-1238-4caa-aed4-1f5581fcda04",
                },
              ],
              loginID: "fm@firstcredit.domain",
              roles: ["SP", "FM"],
              employeeID: null,
              defaultCostCenter: {
                name: "Groot",
                ID: "2bc241ee-61a0-4982-8dd8-bbf2d9100e3c",
              },
              orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
              insightsViewerOf: {
                costCenters: [],
              },
              integrationInfo: {
                spotnana: {
                  externalID:
                    // @ts-expect-error TS2339
                    SimpleSpotnanaMock.allUsers.at(-1)?.userOrgId.userId.id || "mock-user-id",
                },
              },
              pushDeviceTokens: {},
              emailVerified: false,
              firstName: "Finance",
              emailAddress: "fm@firstcredit.domain",
              billingAddress: {
                country: "USA",
                address: "123 Street",
                state: "WA",
                address2: "2",
                city: "Bellevue",
                postalCode: "97000",
              },
              defaultApprover: {
                ruleID: "5df95f74f3f8c70eb8d41b3b-da",
              },
              ID: "5df95f74f3f8c70eb8d41b3b",
              costCenters: [
                {
                  name: "Groot",
                  ID: "2bc241ee-61a0-4982-8dd8-bbf2d9100e3c",
                },
              ],
              toggles: [],
              delegateOf: null,
            };
          }
        }
        break;
      }
      case "travel": {
        switch (this.resourcePath) {
          case "/v3.0/bookings/{bookingID}/receipt/private":
            // This endpoint is called directly in api.ts and needs to be moved to a mockable class
            return {};
          case "/v3.0/tmc/users": {
            const localCtx = getMockContext({
              service: this.ctx.service,
              useLogger: false,
              params: _.cloneDeep(this.ctx.params)!,
            });
            // @ts-expect-error TS2322
            localCtx.user.orgID = _.get(this, "body.orgID");
            const request = {
              httpMethod: this.httpMethod,
              url: this.resourcePath,
              pathParams: this.pathParams,
              queryParams: this.queryParams,
              body: this.body,
            };

            const api = new API(localCtx.params!);
            return await UnitTestRequest.callAPI(api, request, localCtx);
          }
          case "/v3.0/tmc/costcenters/sync": {
            const localCtx = getMockContext({
              service: this.ctx.service,
              useLogger: false,
              params: _.cloneDeep(this.ctx.params)!,
            });
            //probably also fails
            const request = {
              httpMethod: this.httpMethod,
              url: this.resourcePath,
              pathParams: this.pathParams,
              queryParams: this.queryParams,
              body: this.body,
            };
            const api = new API(localCtx.params!);
            return await UnitTestRequest.callAPI(api, request, localCtx);
          }
        }
        break;
      }
      case "organizations": {
        switch (this.resourcePath) {
          case "/v3.0/{organizationID}": {
            const org = {
              shippingAddress: {
                country: "USA",
                state: "WA",
                city: "BELLEVUE",
                address2: "Suite 200",
                address1: "855 106th Ave NE",
                postalCode: "98004",
              },
              createdOn: "2019-12-17T21:10:54.736Z",
              programID: null,
              currencyCode: "USD",
              cardPrograms: [],
              stakeholderID: null,
              name: "First Credit",
              kycAMLComplete: true,
              timeZone: "America/Los_Angeles",
              dwollaInfo: {
                customerID: "ae94e53b-5d82-4d26-af87-8bc26b18e9e8",
                fundingSources: [],
              },
              partnerFields: {
                spotnana: {
                  name: "spotnana",
                  icon: "spotnana",
                  ssoLink:
                    "https://stage-app.spotnana.com/flights?idp=center-idp&tmcId=ce951449-45b9-4d9a-b1ce-a69868df3a0e",
                  label: "Spotnana",
                  orgID: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
                  legalEntityID: "457bf940-5345-4d10-a59c-4b437f5e8ebd",
                },
              },
              ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
              status: "active",
              googleApiKey: "AIzaSyBlHUXghtKeN2k5FMxwYWonudi1eURmyOQ",
            };

            if (this.pathParams.organizationID === "no-partner-fields") {
              // @ts-expect-error TS2790
              delete org.partnerFields;
            }
            return org;
          }
        }
        break;
      }
      case "expenses": {
        switch (this.resourcePath) {
          case "/v3.0/trips/private": {
            const response = this.body.tripsIds.reduce((acc, id) => {
              acc[id] = {
                ID: id,
                statuses: ["submitted"],
                expenseCount: 1,
                spent: 500,
                bookingTypes: ["airfare"],
              };
              return acc;
            }, {});
            return response;
          }
        }
        break;
      }
      case "cards": {
        switch (this.resourcePath) {
          case "/v3.0/search": {
            const response = { items: [userCard] };
            return response;
          }
        }
        break;
      }
      case "costcenters": {
        switch (this.resourcePath) {
          case "/v3.0": {
            return [
              { ID: "ID0", name: "cc-name0", parentID: null },
              { ID: "ID", name: "cc-name", parentID: "ID0" },
            ];
          }
        }
        break;
      }
      case "utils": {
        switch (this.resourcePath) {
          case "/v3.0/toggles/{toggleID}/{orgID}": {
            return;
          }
        }
        break;
      }
      case "merchants": {
        switch (this.resourcePath) {
          case "/v3.0": {
            return;
          }
          case "/v3.0/{merchantID}/private": {
            let merchant: IMerchant;
            switch (this.pathParams.merchantID) {
              case fakeAirfareMerchantID:
                merchant = fake.merchant.merchant({
                  searchable: true,
                  mcc: fakeAirfareMCC,
                  bookingType: BookingType.airfare,
                });
                merchant.ID = fakeAirfareMerchantID;
                _.set(merchant, "airfare.0.IATA", fakeAirfareCarrierCode);
                return merchant;
              case fakeHotelMerchantID:
                merchant = fake.merchant.merchant({
                  searchable: true,
                  mcc: fakeHotelMCC,
                  bookingType: BookingType.hotel,
                });
                merchant.ID = fakeHotelMerchantID;
                return merchant;
              case fakeVehicleMerchantID:
                merchant = fake.merchant.merchant({
                  searchable: true,
                  mcc: fakeVehicleMCC,
                  bookingType: BookingType.vehicleRental,
                });
                merchant.ID = fakeVehicleMerchantID;
                return merchant;
            }
            failure = new CIDError(
              `Mock API not implemented for ${this.httpMethod}:${this.resourcePath} in ${this.lambdaFunctionName} with merchantID ${this.pathParams.merchantID}`,
            );
            break;
          }
        }
        break;
      }
    }

    if (!failure) {
      failure = new CIDError(
        `Mock API not implemented for ${this.httpMethod}:${this.resourcePath} in ${this.lambdaFunctionName}`,
      );
    }
    // Scream loudly at the user for misusing this method. Unfortunately, there isn't really anything
    // more we can do here because calling expect() seems to silently be ignored, and even calling
    // process.exit(1) instead of throwing the error below doesn't stop vitest from running. As it is,
    // throwing the error will often get swallowed by our app's internal error handling. So ... be noisy.
    console.error("!!!-----------------------------------------------------------!!!");
    console.error(expect.getState().currentTestName);
    console.error(failure.message);
    console.error("!!!-----------------------------------------------------------!!!");
    throw failure;
  }
}

export class SNS {
  static messageId = 0;

  // eslint-disable-next-line max-params
  static async sendMessage(api, message, eventSource = "aws:sns", arn?: string): Promise<any> {
    SNS.messageId++;
    const record: any = {
      Sns: {
        MessageId: SNS.messageId.toString(),
        Message: message,
        TopicArn: arn,
      },
    };
    if (eventSource) {
      record.EventSource = eventSource;
    }
    const SNSEvent = { Records: [record] };
    return await api.invoke(SNSEvent, LambdaContext);
  }
}

export class EventBus {
  // eslint-disable-next-line max-params
  static async mockEvent(
    api: LambdaApi,
    entityType: string,
    eventType: string,
    orgID: string,
    data: any,
    changes: string[] = [],
  ): Promise<void> {
    if (data.orgID && data.orgID != orgID) {
      throw new Error("mock event data.orgID doesn't match provided orgID");
    }
    const attachEvent: any = {
      entityType,
      eventType,
      key: orgID,
      data,
    };
    if (changes?.length > 0) {
      attachEvent.changes = changes;
    }
    const topicArn = `arn:aws:sns:us-west-2:555555555555:eventbus-${entityType}-${eventType}-dev`;
    await SNS.sendMessage(api, attachEvent, "aws:sns", topicArn);
  }
}

export class Users {
  static create(
    userInfo: {
      cards: IUser["cards"];
      firstName: IUser["firstName"];
      lastName: IUser["lastName"];
      roles: (RoleCode | string)[];
      ID?: IUser["ID"];
      defaultApprover?: IUser["defaultApprover"];
      orgID?: IUser["orgID"];
    },
    travelArrangerOfIDs?: string[], // we only need ID for tests
  ): IUser {
    const user: Partial<IUser> = {
      ...userInfo,
      ID: userInfo?.ID || fake.cid.ID(),
      orgID: userInfo?.orgID || fake.cid.ID(),
      toggles: [],
      hasToggle: (t) => _.includes(user.toggles, t),

      // Needed for unit-tmc-organization.test.ts
      emailAddress: spotnanaUserListResponse?.[0]?.userBasicInfo.email,
    };

    if (travelArrangerOfIDs && travelArrangerOfIDs.length > 0) {
      // I don't know why I need to double-nest the array but vitest complains about "map is not a function" if I don't.
      user.travelArrangerOf = [...travelArrangerOfIDs].map<IUserReference>((id) => {
        return { firstName: "", lastName: "", ID: id };
      });
      user.travelArrangerOfInfo = {
        userType: ITravelArrangerUserTypes.SelectedUsers,
        users: user.travelArrangerOf,
      };
    }

    // This isn't actually IUser but it's good enough for our unit tests
    return user as IUser;
  }
}

export class SimpleSpotnanaMock {
  static allUsers = [];
  static allOrgs = [];
  static legalEntities = [];
  static offices = [];
  static updatedOrgs = [];

  static org;
  static orgName;

  static createTMCClient(
    ctx: IContext,
    orgTMCName: TMCName,
    org: IOrganization,
    // secretsManager?: unknown,
  ) {
    this.org = org;
    this.orgName = orgTMCName;

    return this;
  }

  static createUser(user) {
    const spotnanaUserID = Utils.newID();
    _.set(user, "userOrgId.userId.id", spotnanaUserID);

    // @ts-expect-error TS2345
    SimpleSpotnanaMock.allUsers.push(user);

    return Promise.resolve(spotnanaUserID);
  }

  static deleteUser(userID: string) {
    // @ts-expect-error TS2339
    _.remove(SimpleSpotnanaMock.allUsers, (user) => user.userOrgId.userId.id === userID);

    return Promise.resolve();
  }

  static processOrg(org): Promise<SpotnanaProcessOrgResponse> {
    const spotnanaOrgID = Utils.newID();

    _.set(org, "partnerFields.spotnana.orgID", spotnanaOrgID);

    let employeeCount = 0;
    if (this.orgName === "existingTMCOrgID") {
      employeeCount = 2;
    } else {
      // @ts-expect-error TS2345
      SimpleSpotnanaMock.allOrgs.push(org);
    }

    return Promise.resolve({
      tmcOrgId: spotnanaOrgID,
      employeeCount,
      data: {
        partnerFields: {
          spotnana: {
            name: this.orgName,
            orgID: "spotnanaOrgID",
            legalEntityID: "legalEntityID",
            officeID: "officeID",
            spotnanaData: null,
          },
        },
      },
    });
  }

  static createLegalEntity() {
    const legalEntityID = Utils.newID();

    const obj = { legalEntityId: { id: legalEntityID } };

    // @ts-expect-error TS2345
    SimpleSpotnanaMock.legalEntities.push(obj);

    return Promise.resolve(obj);
  }

  static createOffice() {
    const obj = { id: Utils.newID() };
    // @ts-expect-error TS2345
    SimpleSpotnanaMock.offices.push(obj);
    return Promise.resolve(obj);
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  static async getOrganizationByID(spotnanaOrgID) {
    if (spotnanaOrgID) {
      return organizationNode;
    }

    throw new Error("Throw test error");
  }

  static getSpotnanaOrganizationByID(orgID) {
    const orgs = [
      {
        id: "orgID",
        partnerFields: {
          spotnana: {
            orgID: "spotnanaOrgID",
          },
        },
      },
    ];

    return orgs.find((item) => item.id === orgID);
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  static async updateOrganization(org) {
    if (!org.partnerFields?.spotnana?.orgID) {
      throw new Error("Spotnana orgID can not be empty");
    }

    const orgWithSpotnanaData = SimpleSpotnanaMock.getSpotnanaOrganizationByID(
      org.partnerFields?.spotnana?.orgID as string,
    );

    if (!orgWithSpotnanaData) {
      throw new Error(
        `Organization with ID ${org.partnerFields?.spotnana?.orgID} does not exist in spotnana`,
      );
    }
    // @ts-expect-error TS2345
    SimpleSpotnanaMock.updatedOrgs.push(orgWithSpotnanaData);
    return {
      data: orgWithSpotnanaData,
      tmcOrgId: orgWithSpotnanaData?.partnerFields?.spotnana?.orgID,
    };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  static async getUsersList(_orgID: string) {
    return spotnanaUserListResponse;
  }
}

export class TMCClientMock {
  // eslint-disable-next-line @typescript-eslint/require-await
  static getOrganizationByID = async (spotnanaOrgID) => {
    if (spotnanaOrgID) {
      return organizationNode;
    }

    throw new Error("Throw test error");
  };

  static createTMCClient = () => {
    return {
      getOrganizationByID: TMCClientMock.getOrganizationByID,
    };
  };
}

export class AmadeusMock {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static async getCredentials(ctx: IContext): Promise<IAmadeusCredentials> {
    return Promise.resolve({
      clientId: "someID",
      clientSecret: "someSecret",
      hostname: "test",
    });
  }

  public async lookupFlightInfo(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    carrierCode: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    flightNumber: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    travelDate: string,
  ): Promise<IFlightInfo[]> {
    return Promise.resolve([]);
  }

  public static async flightLookup(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    ctx: IContext,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    details: {
      flightLegs: { carrierCode: string; flightNumber: string; travelDate: string }[];
    },
  ): Promise<Record<string, IFlightInfo[]> | null> {
    return Promise.resolve(null);
  }
}
