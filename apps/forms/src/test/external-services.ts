import _ from "lodash";
import { expect } from "vitest";

import { BookingType, type IBooking } from "@core/center-sdk";
// import { ApiResponse } from '@core/service';
import { ApiResponse, RoleCode, Time, Utils, type IUser } from "@core/common";
import { Mocks } from "@core/test-utils";

import { CIDElasticClient } from "../Elastic";
import type { IExpense } from "../Types";

export class MockServiceRequest extends Mocks.ServiceRequest {
  send(): any {
    switch (this.resourcePath) {
      case "/v3.0/{userID}": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID);

        if (user) return user;
        else throw ApiResponse.notFound();
      }
      case "/v3.0/travelers": {
        const userID = this.queryParams.userid;
        const allUsers: IUser[] = Users.getAll();
        const user = allUsers.find((u) => u.ID === userID);
        let users: IUser[] = [];

        if (!this.ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
          if (user?.travelArrangerOf) {
            users = user?.travelArrangerOf as IUser[];
          }
        } else if (
          user?.roles?.includes(RoleCode.travelArranger) &&
          !_.isEmpty(user.travelArrangerOfInfo) &&
          user.travelArrangerOfInfo.users?.length
        ) {
          users = user.travelArrangerOfInfo.users as IUser[];
        }

        // if user has TM role, need to response with all the employees and guests of his org
        if (user?.roles?.includes(RoleCode.TM)) {
          const allOrgActiveUsers = allUsers.filter((u) => !u.archived);

          if (!_.isEmpty(allOrgActiveUsers)) {
            users = allOrgActiveUsers;
          }
        }

        users = users.map((u) => ({
          ...u,
          fullName: `${u.firstName} ${u.lastName}`,
        }));
        if (user) {
          const defaultTraveler = {
            ...user,
            fullName: `${user.firstName} ${user.lastName}`,
          };
          users.unshift(defaultTraveler);
        }
        return {
          items: _.uniqBy(users, "ID"),
          pagination: {},
        };
      }
      case "/v3.0/{userID}/private": {
        const { userID } = this.pathParams;
        const user = Users.getByID(userID);

        if (user) return user;
        else throw ApiResponse.notFound();
      }
      case "/v3.0/{userID}/travelarrangerusers": {
        return Users.travelArrangerUsers;
      }
      case "/v3.0/{expenseID}/private": {
        return Expenses.testParentExpense;
      }
      case "/v3.0/expensetypes": {
        return ExpenseTypes.getAll();
      }
      case "/v3.0/private":
      case "/v3.0":
        {
          // GET or POST?
          if (this.httpMethod == "GET") {
            if (this.lambdaFunctionName.includes("users")) {
              return Users.allUsers;
            } else if (this.lambdaFunctionName.includes("costcenters")) {
              if (this.queryParams.spenderid) {
                return CostCenters.getBySpenderId(this.queryParams.spenderid);
              }
              return CostCenters.getAll();
            } else if (this.lambdaFunctionName.includes("expenses")) {
              return { items: [] };
            } else if (this.lambdaFunctionName.includes("generalledger")) {
              return GeneralLedger.getAll();
            }
            throw `endpoint ${this.lambdaFunctionName} not handled - update MockServiceRequest`;
          }
        }
        break;
      case "/v3.0/bulk": {
        return ApiResponse.noContent();
      }
      case "/v3.0/rules": {
        return { ID: Utils.newID() };
      }
      case "/v3.0/{organizationID}": {
        return {
          shippingAddress: {
            country: "USA",
            state: "WA",
            city: "BELLEVUE",
            address2: "Suite 200",
            address1: "855 106th Ave NE",
            postalCode: "98004",
          },
          createdOn: "2020-01-16T00:34:14.700Z",
          programID: null,
          currencyCode: "CAD",
          travelPartners: [],
          cardPrograms: [],
          ID: "665",
          stakeholderID: null,
          name: "Center (credit)",
          kycAMLComplete: true,
          timeZone: "America/Chicago",
          status: "active",
        };
      }
      case "/v3.0/bulkcreate": {
        const { glAccounts } = this.body;

        return GeneralLedger.bulkCreate(glAccounts);
      }
      case "/v3.0/mockaction":
        throw ApiResponse.invalidRequest("Invalid request");
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

export class Users {
  static allUsers = [];
  static travelArrangerUsers = [];

  // eslint-disable-next-line max-params
  static create(
    lastName: string,
    firstName: string,
    roles: string[],
    costCenterIDs: string[],
    cards: any[],
    defaultApprover?: any,
  ) {
    const spender: any = {
      ID: Utils.newID(),
      orgID: "MOCK_ORG",
      lastName,
      firstName,
      costCenterIDs,
      roles,
      cards,
      toggles: [],
      hasToggle: (t) => _.includes(spender.toggles, t),
    };

    if (defaultApprover) {
      spender.defaultApprover = defaultApprover;
    }

    // @ts-expect-error TS2345
    Users.allUsers.push(spender);

    return spender;
  }

  static getByID(userID: string): IUser {
    // @ts-expect-error TS2339
    return _.find(Users.allUsers, (user) => {
      // @ts-expect-error TS2339
      return user.ID === userID;
    });
  }

  static getAllIDs() {
    return ["valid-user-id-1", "valid-user-id-2", "valid-user-id-3", "valid-user-id-4"];
  }

  static getAll() {
    return Users.allUsers;
  }
}

export class Expenses {
  static create(orgID: string): Partial<IExpense> {
    return {
      events: [],
      receiptAffidavit: {
        receiptAffidavitAvailable: false,
      },
      dateTime: Time.now(),
      isApproved: false,
      hasReceipts: false,
      status: "pendingSettlement",
      requiresAttention: true,
      transactionID: "460035045716763",
      isPersonal: false,
      // policyID: "988c39a2-81e7-4e40-be03-650f3c5299b4",
      isOOP: false,
      isTransactionSettled: false,
      orgID,
      expenseTypeID: "ffff58f4-d35d-48e4-b103-fea2f990a903",
      splits: [],
      ID: Utils.newID(),
      relatedTransactions: [
        {
          type: 0,
          amount: 209,
          id: "1061918",
        },
      ],

      // @ts-expect-error TS2322
      flags: null,
      hasSplits: false,
      merchant: {
        name: "CENTER ID",
        categoryCode: "5734",
        ID: "20d1b5b1-cd90-460d-85b4-8f67d6f72b75",
        rawName: "CENTER ID                BELLEVUE     WA",
      },

      // @ts-expect-error TS2322
      attendees: null,
      costCenterID: "88a4b4db-21eb-44e1-bc5c-01c723684eee",
      userID: "5c2f9efce8d4b10e77e2f5b1",
      userFullName: "Web Spender Five",
      userFirstName: "Web Spender",
      userLastName: "Five",

      // @ts-expect-error TS2322
      postedDateTime: null,
      amount: 209,
      isASplit: false,
      currencyCode: "USD",
      lastEventTimeStamp: "2020-02-04T01:16:58.596Z",
      approvals: [],
      costCenterName: "Spike",
      expenseTypeName: "Office Supplies",
      currentApprover: {
        user: {
          ID: "5c2f9f11f7c9b913e7830081",
          name: "SP 06 EA",
        },
      },
    };
  }

  static testParentExpense = {
    fields: {
      forex: {
        originatingCurrency: {
          name: "EUR",
          amountRaw: 5000,
        },
        exchangeRate: 0.743,
      },
    },
    customFields: {
      level2Data: {
        forex: {
          foreignCurrencyCode: "EUR",
          postedAmount: 5000,
          exchangeRate: 0.743,
        },
      },
    },
  };

  static testSplitForex = {
    dateTime: "2023-04-06T14:20:11.000Z",
    requiresAttention: true,
    splits: [],
    isMileage: false,
    isDraft: true,
    paymentType: "Reimbursable",
    hasReceiptAffidavit: false,
    policyID: "753e4efc-e614-4551-beab-c24ee3e47b01",
    hasSplits: false,
    ID: "8a3d25fb-9676-4b71-bf5d-1372ba8b97ee",
    amount: 2717,
    isPersonal: false,
    orgID: "e59a5cfd-3ac4-4737-8a0f-90554b4fced9",
    isASplit: true,
    receipt: true,
    isOOP: true,
    fields: {
      forex: {
        exchangeRate: 0.02717,
        billingCurrency: {
          name: "USD",
          symbol: "$",
          namePlural: "US Dollars",
          amountTotal: 2717,
          amountRaw: 2717,
          crossBorderFee: 0,
        },
        originatingCurrency: {
          name: "UAH",
          symbol: "₴",
          namePlural: "Ukrainian Hryvnias",
          amountTotal: 100000,
          amountRaw: 100000,
          crossBorderFee: 0,
        },
      },
    },
    currencyCode: "USD",
    status: "unsubmitted",
    parentID: "dc1ace57-7bbb-4d47-8bbf-d59d239db63b",
  };

  static testBookingExpense = {
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTravelRelated: true,
        booking: {
          ID: "00000",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
          type: "airfare",
          transaction: { hasLevel2: true },
        },
        travelerID: "1234",
      },
    },
    ID: "1d706e40",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
  };

  static testRailExpense: Partial<IExpense> = {
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTrip: true,
        booking: {
          airfare: [
            {
              issuingCarrierName: "Qeshm Air",
            },
          ],
          type: BookingType.rail,
          ID: "14a278b9",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
        } as IBooking,
        travelerID: "1234",
      },
    },
    ID: "1d706e40",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
    isOOP: false,
  };

  static testAirfareExpense: Partial<IExpense> = {
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTrip: true,
        booking: {
          airfare: [
            {
              passengerName: "Test",
              ticketNumber: "342423",
              issuingCarrier: "790",
              issueDate: "2023-09-06",
              issuingCarrierName: "Qeshm Air",
              flightLegs: [
                {
                  serviceClassCode: "Y",
                  departureDate: "2023-09-19",
                  arrivalDate: "2023-09-28",
                  arrivalTime: "17:40",
                  departureTime: "21:42",
                  originAirportCode: "LOZ",
                  destinationAirportCode: "50TN",
                  flightNumber: "4445532",
                  originAirportName: "London-Corbin Airport/Magee Field",
                  originAirportCountry: "United States",
                  serviceClassName: "Economy",
                  cabinClassLevel: 1,
                },
              ],
            },
          ],
          type: BookingType.airfare,
          ID: "14a278b9",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
          isUnmanaged: true,
        } as IBooking,
        travelerID: "1234",
      },
    },
    ID: "1d706e40",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
    isOOP: false,
    status: "unsubmitted",
  };

  static testOOPAirfare = {
    dateTime: "2023-05-23T23:35:01.000Z",
    fields: {
      travel: {
        booking: {
          airfare: [
            {
              passengerName: "Ritchie, Liliana",
              ticketNumber: "8809703746071",
            },
          ],
          tmc: {
            hasTMC: false,
          },
          type: "airfare",
          expenseID: "48d7ac17",
          isOOP: true,
          ID: "8e952915",
          isUnmanaged: false,
          sourceIDs: [
            {
              locked: true,
              sourceName: "level2",
            },
            {
              locked: true,
              sourceName: "test",
            },
          ],
          transaction: {
            hasLevel2: false,
            isSettled: true,
          },
        },
      },
    },
    isOOP: true,
    ID: "48d7ac17",
    merchant: {
      name: "South African Airway",
      categoryCode: "3236",
    },
    currencyCode: "USD",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
    status: "unsubmitted",
    hasTravelRelatedMerchant: true,
  };

  static testVehicleRentalExpense: Partial<IExpense> = {
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTrip: true,

        // @ts-expect-error TS2352
        booking: {
          transaction: {
            hasLevel2: true,
          },
          vehicleRental: [
            {
              checkoutDate: "2023-10-22",
              rentalAgreementNumber: "24B3438F-E2B6-49BE-B740-DC478D6C6CA2",
              customerServiceNumber: null,
              rentalLocationCity: "STAR ROAD",
              rentalLocationState: "NM",
              rentalLocationCountry: "USA",
              rentalLocationID: null,
              rentalClassID: "IC",
              rentalClassName: "Intermediate",
              rentalRateIndicator: null,
              rentalRate: null,
              renterName: "TOAD",
              programCode: null,
              returnCity: "STAR ROAD",
              returnState: "NM",
              returnCountry: "USA",
              returnDate: "2023-10-22",
              returnLocationID: null,
              totalMiles: null,
              rentalCompany: "MUSHROOM KINGDOM ENTERPRISES",
            },
          ],
          type: BookingType.vehicleRental,
          ID: "14a278b9",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
        } as IBooking,
        travelerID: "1234",
      },
    },
    ID: "1d706e40",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
    isOOP: false,
    status: "unsubmitted",
  };

  static testLodgingExpense: Partial<IExpense> = {
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTrip: true,

        // @ts-expect-error TS2352
        booking: {
          type: BookingType.hotel,
          ID: "87d982b79",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
          hotel: [
            {
              folioName: "Test",
              arrivalDate: null,
              departureDate: null,
              roomRate: null,
              roomTax: null,
              propertyPhoneNumber: null,
              customerServiceNumber: null,
              renterName: "Testio Test",
              merchantName: "NEW OTANI HOTELS",
              checkInDate: "2022-09-14",
              checkOutDate: "2022-09-16",
              checkInTime: null,
              checkOutTime: null,
              address: null,
            },
          ],
        } as IBooking,
        travelerID: "1234",
      },
    },
    ID: "7fb78797",
    costCenterID: "123",
    amount: 244,
    isASplit: false,
    costCenterName: "TestCC",
    isOOP: false,
    status: "unsubmitted",
  };

  static testNoneExpense = () => ({
    dateTime: "2022-09-13T18:15:21.000Z",
    fields: {
      travel: {
        isTrip: true,
        booking: {
          type: BookingType.none,
          ID: "87d982b79",
          isCredit: false,
          startDate: "2022-09-13T18:24:00.000Z",
        } as IBooking,
        travelerID: "1234",
      },
    },
    ID: "7fb78797",
    costCenterID: "123",
    amount: 244,
    isASplit: false,
    costCenterName: "TestCC",
    isOOP: false,
  });

  static testSpotnanaAirfare: any = {
    dateTime: "2023-05-23T23:35:01.000Z",
    fields: {
      travel: {
        booking: {
          airfare: [
            {
              passengerName: "Ritchie, Liliana",
              ticketNumber: "8809703746071",
            },
          ],
          tmc: {
            hasTMC: true,
            tmcName: "spotnana",
          },
          type: "airfare",
          expenseID: "48d7ac17",
          isOOP: false,
          ID: "8e952915",
          isUnmanaged: false,
          sourceIDs: [
            {
              locked: true,
              sourceName: "level2",
            },
            {
              locked: true,
              sourceName: "test",
            },
          ],
          transaction: {
            hasLevel2: false,
            isSettled: true,
          },
        },
      },
    },
    isOOP: false,
    ID: "48d7ac17",
    merchant: {
      name: "South African Airway",
      categoryCode: "3017",
    },
    currencyCode: "USD",
    costCenterID: "123",
    amount: 444,
    isASplit: false,
    costCenterName: "TestCC",
    status: "unsubmitted",
  };

  static testCarRental: any = {
    dateTime: "2023-06-13T21:51:12.000Z",
    fields: {
      travel: {
        booking: {
          tmc: {
            hasTMC: true,
            tmcName: "spotnana",
          },
          type: "vehicleRental",
          vehicleRental: [
            {
              rentalLocationID: null,
              returnState: "NH",
              rentalRate: null,
              programCode: null,
              rentalLocationCountry: "US",
              rentalLocationCity: "Brockton",
              totalMiles: null,
              returnCountry: "US",
              rentalClassID: "I",
              rentalAgreementNumber: "128ffa2d-c121-42ae-b879-a6430e4e38fe",
              rentalLocationState: "NC",
              rentalCompany: "TRIANGLE RENT A CAR",
              returnDate: "2023-04-09",
              checkoutDate: "2023-04-07",
              rentalRateIndicator: null,
              returnCity: "Pine Hills",
              renterName: "Koby Boyer",
              returnLocationID: null,
              rentalClassName: "Intermediate",
            },
          ],
          isUnmanaged: false,
          expenseID: "27f4945d",
          isOOP: false,
          ID: "7ec0b4f1",
          sourceIDs: [
            {
              locked: true,
              sourceName: "level2",
            },
            {
              locked: true,
              sourceName: "user",
            },
            {
              locked: false,
              sourceName: "spotnana",
            },
          ],
          transaction: {
            hasLevel2: false,
            isSettled: true,
          },
        },
      },
    },
    isOOP: false,
    ID: "27f4945d",
    merchant: {
      name: "Enterprise R-A-C",
      categoryCode: "3405",
    },
    costCenterID: "123",
    amount: 925,
    isASplit: false,
    currencyCode: "USD",
  };

  static testSubmittedWithL2: any = {
    ID: "6d55b2bc",
    isPersonal: false,
    isOOP: false,
    isMileage: false,
    isTransactionSettled: true,
    dateTime: "2023-08-01T15:10:15.000Z",
    postedDateTime: "2023-08-08T16:30:26.000Z",
    approvedDateTime: "2023-08-11T13:36:10.267Z",
    costCenterID: "123",
    costCenterName: "TestCC",
    exportInfo: null,
    merchant: {
      name: "SIXT Car Rental",
      categoryCode: "3355",
    },
    amount: 14879,
    status: "readyToPost",
    purpose: null,
    hasSplits: false,
    hasReceipts: true,
    flags: [],
    currencyCode: "USD",
    fields: {
      travel: {
        isTravelRelated: true,
        travelerID: "5678",
        booking: {
          ID: "86065050",
          type: "vehicleRental",
          isUnmanaged: false,
          platform: "External",
          sourceIDs: [
            {
              sourceName: "level2",
              locked: true,
            },
          ],
          tmc: {
            hasTMC: false,
            tmcName: null,
          },
          transaction: {
            hasLevel2: true,
            isSettled: true,
          },
          airfare: null,
          vehicleRental: [
            {
              checkoutDate: "2023-08-01",
              rentalAgreementNumber: "97027991",
              customerServiceNumber: "8889427498",
              rentalLocationCity: "Saint Paul",
              rentalLocationState: "MN",
              rentalLocationCountry: "USA",
              rentalLocationID: "MSP",
              rentalClassID: "PFAR",
              rentalClassName: "Premium SUV",
              rentalRateIndicator: "D",
              rentalRate: 45957,
              renterName: "CO ANN",
              programCode: null,
              returnCity: "Saint Paul",
              returnState: "MN",
              returnCountry: "USA",
              returnDate: "2023-08-05",
              returnLocationID: "MSP",
              totalMiles: null,
              rentalCompany: "SIXT_MINNNEAPOLIS AP",
            },
          ],
          hotel: null,
          expenseID: "6d55b2bc",
        },
      },
    },
    approvers: [
      {
        dateTime: "2023-08-11T13:36:10.267Z",
        status: "approved",
      },
    ],
  };

  static getTestExpenseWithBooking = (data): Partial<IExpense> => {
    const { bookingType, isOOP, hasLevel2, hasTMC, isUnmanaged } = data;
    const status = _.get(data, "status", "unsubmitted");
    // minor validation; these 2 data are mutually exclusive if bookingType is not unknown
    if (hasTMC && bookingType !== BookingType.unknown) expect(isUnmanaged).to.equal(false);
    if (isUnmanaged && bookingType !== BookingType.unknown) expect(hasTMC).to.equal(false);

    let bookingExpense;
    if (bookingType === BookingType.airfare) {
      bookingExpense = Expenses.testAirfareExpense;
    } else if (bookingType === BookingType.vehicleRental) {
      bookingExpense = Expenses.testVehicleRentalExpense;
    } else if (bookingType === BookingType.hotel) {
      bookingExpense = Expenses.testLodgingExpense;
    } else if (
      bookingType === BookingType.fee ||
      bookingType === BookingType.misc ||
      bookingType === BookingType.none ||
      bookingType === BookingType.unknown
    ) {
      bookingExpense = Expenses.testNoneExpense();
      if (bookingType !== BookingType.none) {
        _.set(bookingExpense, "fields.travel.booking.type", bookingType);
      }
    }

    _.set(bookingExpense, "fields.travel.booking.sourceIDs", []);
    if (hasLevel2) {
      bookingExpense.fields.travel.booking.sourceIDs.push({
        sourceName: "level2",
        locked: true,
      });
    }
    if (hasTMC) {
      bookingExpense.fields.travel.booking.sourceIDs.push({
        sourceName: "spotnana",
        // "locked": true, - expand this later depending on the match types
      });
    }
    _.set(bookingExpense, "isOOP", isOOP);
    _.set(bookingExpense, "fields.travel.booking.isUnmanaged", isUnmanaged);
    _.set(bookingExpense, "fields.travel.booking.tmc.hasTMC", hasTMC);
    _.set(bookingExpense, "fields.travel.booking.transaction.hasLevel2", hasLevel2);
    _.set(bookingExpense, "status", status);
    return bookingExpense;
  };
}

export class LocalElasticClient {
  static async CheckDockerInstalledOrRunning(ctx) {
    // const options = new Options(null, null);

    await CIDElasticClient.getInstance(ctx)

      // @ts-expect-error TS2345
      .WaitForReadyStatus(null)
      .catch(async () => {
        // ctx.logger.info("Cannot find ES running, checking Docker status");
      });
  }

  static async CreateIndex(indexName: string, ctx, mapping) {
    await this.CheckDockerInstalledOrRunning(ctx);
    const esClient = CIDElasticClient.getInstance(ctx);
    await esClient.DeleteIndex(indexName).catch(() => {
      // Ignoring, there might be no index
    });

    await esClient.CreateIndex(indexName, mapping);

    const settings = {
      refresh_interval: "250ms",
      max_inner_result_window: "100000",
    };
    await esClient.UpdateSettingsOn({ index: indexName, body: settings });
  }

  static async AddListItems({
    orgID,
    values,
    fieldID,
    ctx,
  }: {
    ctx;
    fieldID: string;
    orgID: string;
    values;
  }) {
    await CIDElasticClient.getInstance(ctx).PostListItems({ orgID, items: values, fieldID });
  }
}

export class ForeignCurrencyClient {
  static getAllCurrenciesList() {
    return [
      { code: "USD", ID: "1", symbol: "$" },
      { code: "CAD", ID: "2", symbol: "CA$" },
    ];
  }

  static getCurrencyBy() {
    return {
      exchangeRate: Math.PI,
    };
  }
}

export class CostCenters {
  static allCostCenters = [];

  static create(name: string, parentID?: string) {
    const costCenter = {
      ID: Utils.newID(),
      name,
      parentID,
      approvers: [],
      spenders: ["*"],
      archived: false,
    };

    // @ts-expect-error TS2345
    CostCenters.allCostCenters.push(costCenter);

    return costCenter;
  }

  static getAll() {
    return CostCenters.allCostCenters;
  }

  static getBySpenderId(spenderID: string) {
    // @ts-expect-error TS2339
    return CostCenters.getAll().filter((costCenter) => costCenter.spenders.includes(spenderID));
  }
}

export class ExpenseTypes {
  static allExpenseTypes = [];

  static create(name) {
    const et = {
      ID: Utils.newID(),
      name,
    };

    // @ts-expect-error TS2345
    ExpenseTypes.allExpenseTypes.push(et);

    return et.ID;
  }

  static getAll() {
    return ExpenseTypes.allExpenseTypes;
  }
}

export class GeneralLedger {
  static allGLAccounts = [];

  static bulkCreate(glAccounts) {
    const appliedChanges = [];
    const notAppliedChanges = [];
    glAccounts.forEach((glAccount) => {
      // @ts-expect-error TS2339
      if (this.allGLAccounts.some((gl) => gl.externalID === glAccount.externalID)) {
        // @ts-expect-error TS2345
        notAppliedChanges.push({
          ...glAccount,
          reason: "The specified ERP General Ledger account already synced.",
        });
      } else {
        // @ts-expect-error TS2345
        appliedChanges.push(glAccount);
      }
    });
    this.allGLAccounts.push(...appliedChanges);

    return { appliedChanges, notAppliedChanges };
  }

  static getAll() {
    return { items: this.allGLAccounts };
  }
}
