import { get, merge, set } from "lodash";
import { describe, expect, it } from "vitest";

import { BookingType, FlagSourceEnum, type IExpense } from "@core/center-sdk";
import { Utils } from "@core/common";
import { ConditionOperator } from "@core/rule-builder";
import { PolicyMapper, TravelPolicyFlagType, type BookingRule } from "@core/tmcs";

import type {
  IMongoTravelPolicy,
  IMongoTravelRuleGroups,
  ITravelPolicy,
  ITravelPolicyRuleGroup,
} from "../MongoTravelPolicy";
import { TravelExpensePolicies } from "../TravelExpensePolicies";
import { mockCtx as ctx } from "./setup-unit-tests";

const getMaxFlightBookingPriceByDurationRule = (value): BookingRule => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.MaxFlightBookingPriceByDuration, value);
};

const getHighestFlightCabinOvernightRule = (value: number) => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.HighestFlightCabinOvernight, value);
};

const getHighestFlightCabinByDurationInternationalRule = (value) => {
  return PolicyMapper.createFlagRule(
    TravelPolicyFlagType.HighestFlightCabinByDurationInternational,
    value,
  );
};

const getHighestFlightCabinByDurationDomesticRule = (value) => {
  return PolicyMapper.createFlagRule(
    TravelPolicyFlagType.HighestFlightCabinByDurationDomestic,
    value,
  );
};

const getValueFlightAdvanceBookingWindowRule = (value) => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.FlightAdvanceBookingWindow, value);
};

const getAllowedCarTypesRule = (values: string[] = ["ECONOMY", "PREMIUM"]) => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.AllowedCarTypes, values);
};

const getMaxPricePerNumberOfDays = (value) => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.MaxCarPricePerNumberOfDays, value);
};

const getMaxHotelPriceByLocation = (value: number): BookingRule => {
  return PolicyMapper.createFlagRule(TravelPolicyFlagType.MaxHotelPriceByLocation, value);
};

const getAirfareRuleGroup = ({
  maxPrice,
  cabinClassOvernight,
  cabinClassInternational,
  cabinClassDomestic,
  bookingWindow,
}: {
  bookingWindow: number;
  cabinClassDomestic: number;
  cabinClassInternational: number;
  cabinClassOvernight: number;
  maxPrice: number;
}): ITravelPolicyRuleGroup => ({
  ID: Utils.newID(),
  rules: [
    getMaxFlightBookingPriceByDurationRule(maxPrice),
    getHighestFlightCabinOvernightRule(cabinClassOvernight),
    getHighestFlightCabinByDurationInternationalRule(cabinClassInternational),
    getHighestFlightCabinByDurationDomesticRule(cabinClassDomestic),
    getValueFlightAdvanceBookingWindowRule(bookingWindow),
  ],
});

const getCarRentalRuleGroup = (maxPrice: number, allowedCarTypes: string[] = ["ECONOMY"]) => ({
  ID: Utils.newID(),
  name: "Car rental policy",
  rules: [getAllowedCarTypesRule(allowedCarTypes), getMaxPricePerNumberOfDays(maxPrice)],
  tmcType: "spotnana",
  type: "carRental",
});

const getHotelRuleGroup = (maxPrice: number) => ({
  ID: Utils.newID(),
  name: "Hotel policy",
  rules: [getMaxHotelPriceByLocation(maxPrice)],
  tmcType: "spotnana",
  type: "hotel",
});

const [marketing, sales] = [Utils.newID(), Utils.newID()]; // cosCenters
const [user1, user2] = [Utils.newID(), Utils.newID()]; // users

const defaultTravelPolicy: ITravelPolicy = {
  ID: Utils.newID(),
  conditions: [],
  sourceIDs: [],
  name: "DEFAULT",
  tmcType: "spotnana",
  type: "DEFAULT",
};

const travelPolicyForCostCenter: ITravelPolicy = {
  ID: "22aca138-a471-4f4e-991b-9c67387492ed",
  conditions: [
    {
      property: "costCenterID",
      operator: ConditionOperator.OF,
      value: [marketing, sales],
    },
    {
      property: "fields.travel.booking.ID",
      operator: ConditionOperator.EXISTS,
      value: true,
    },
  ],
  sourceIDs: [],
  name: "Travel policy for Marketing and Sales",
  tmcType: "spotnana",
  type: "GROUP",
};

const travelPolicyForUser: ITravelPolicy = {
  ID: "22aca138-a471-4f4e-991b-9c67387492ed",
  conditions: [
    {
      property: "userID",
      operator: ConditionOperator.OF,
      value: [user1, user2],
    },
    {
      property: "fields.travel.booking.ID",
      operator: ConditionOperator.EXISTS,
      value: true,
    },
  ],
  sourceIDs: [],
  name: "Travel policy for CTO and CEO",
  tmcType: "spotnana",
  type: "GROUP",
};

const getMockExpense = (
  isBooking = true,
  bookingType = BookingType.airfare,
  restFields?: Partial<IExpense>,
) => {
  const amount = get(restFields, "fields.forex.billingCurrency.amountRaw", 10000);
  const expense = {
    ID: Utils.newID(),
    amount,
    fields: {
      travel: {
        booking: {
          ID: Utils.newID(),
          isUnmanaged: true,
          type: bookingType,
        },
        isBooking,
      },
      forex: {
        billingCurrency: {
          amountRaw: amount,
        },
      },
    },
    userID: user1,
    costCenterID: marketing,
  };
  return merge(expense, restFields);
};

describe("Apply travel policy", function () {
  it("Should merge rules from different travel policies for airfare", function () {
    const maxPrice = 500;
    const maxCabinClassForOvernightFlights = 2;
    const maxCabinClassForInternationalFlights = 4;
    const maxCabinClassForDomesticFlights = 1;
    const minBookingWindow = 2;
    const checkValues = {
      [TravelPolicyFlagType.MaxFlightBookingPriceByDuration]: maxPrice,
      [TravelPolicyFlagType.HighestFlightCabinOvernight]: maxCabinClassForOvernightFlights,
      [TravelPolicyFlagType.HighestFlightCabinByDurationInternational]:
        maxCabinClassForInternationalFlights,
      [TravelPolicyFlagType.HighestFlightCabinByDurationDomestic]: maxCabinClassForDomesticFlights,
      [TravelPolicyFlagType.FlightAdvanceBookingWindow]: minBookingWindow,
    };
    const rules = TravelExpensePolicies.mergeRules(ctx, [
      getAirfareRuleGroup({
        maxPrice: 400,
        cabinClassOvernight: maxCabinClassForOvernightFlights,
        cabinClassInternational: 3,
        cabinClassDomestic: maxCabinClassForDomesticFlights,
        bookingWindow: 4,
      }),
      getAirfareRuleGroup({
        maxPrice,
        cabinClassOvernight: 1,
        cabinClassInternational: maxCabinClassForInternationalFlights,
        cabinClassDomestic: maxCabinClassForDomesticFlights,
        bookingWindow: minBookingWindow,
      }),
      getAirfareRuleGroup({
        maxPrice: 450,
        cabinClassOvernight: 1,
        cabinClassInternational: maxCabinClassForInternationalFlights,
        cabinClassDomestic: maxCabinClassForDomesticFlights,
        bookingWindow: 3,
      }),
    ]);
    rules.forEach((rule) => {
      // @ts-expect-error TS2532
      const ruleType = rule.actions[0].flag.type;
      const condWithLimit = rule.conditions.find((c) =>
        [ConditionOperator.LTE, ConditionOperator.GT].includes(c.operator),
      );
      // @ts-expect-error TS18048
      expect(condWithLimit.value).to.equal(checkValues[ruleType]);
    });
  });

  it("Should merge rules from different travel policies for hotel", function () {
    const maxPrice = 400;
    const checkValues = {
      [TravelPolicyFlagType.MaxHotelPriceByLocation]: maxPrice,
    };
    const rules = TravelExpensePolicies.mergeRules(ctx, [
      getHotelRuleGroup(400),
      getHotelRuleGroup(maxPrice),
      getHotelRuleGroup(350),
    ]);
    rules.forEach((rule) => {
      // @ts-expect-error TS2532
      const ruleType = rule.actions[0].flag.type;
      const condWithLimit = rule.conditions.find((c) =>
        [ConditionOperator.LTE, ConditionOperator.GT].includes(c.operator),
      );
      // @ts-expect-error TS18048
      expect(condWithLimit.value).to.equal(checkValues[ruleType]);
    });
  });

  it("Should merge rules from different travel policies for car rental", function () {
    const maxPrice = 230;
    const [ECONOMY, MINI, SUV, PREMIUM]: string[] = ["ECONOMY", "MINI", "SUV", "PREMIUM"];
    const checkValues = {
      [TravelPolicyFlagType.AllowedCarTypes]: [ECONOMY, MINI, SUV, PREMIUM],
      [TravelPolicyFlagType.MaxCarPricePerNumberOfDays]: maxPrice,
    };
    const rules = TravelExpensePolicies.mergeRules(ctx, [
      // @ts-expect-error TS2322
      getCarRentalRuleGroup(200, [ECONOMY]),
      // @ts-expect-error TS2322
      getCarRentalRuleGroup(maxPrice, [MINI]),
      // @ts-expect-error TS2322
      getCarRentalRuleGroup(120, [SUV, PREMIUM]),
      getCarRentalRuleGroup(190, []),
    ]);
    expect(rules.length).to.equal(2);
    rules.forEach((rule) => {
      const ruleType = rule.actions[0]?.flag.type;
      if (ruleType === TravelPolicyFlagType.AllowedCarTypes) {
        const condWithLimit = rule.conditions.find((c) =>
          [ConditionOperator.NOF].includes(c.operator),
        );
        // @ts-expect-error TS18048
        expect(condWithLimit.value).to.include.members(checkValues[ruleType]);
      }
      if (ruleType === TravelPolicyFlagType.MaxCarPricePerNumberOfDays) {
        const condWithLimit = rule.conditions.find((c) =>
          [ConditionOperator.GT].includes(c.operator),
        );
        // @ts-expect-error TS18048
        expect(condWithLimit.value).to.equal(checkValues[ruleType]);
      }
    });
  });

  it("Should remove travel related flags if policy isn't found", async function () {
    const mongoTravelPolicyMock: IMongoTravelPolicy = {
      getAll: () => Promise.resolve([]),
    };
    const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
      getAll: () => {
        return Promise.resolve([]);
      },
    };
    const flagID = Utils.newID();
    const expense = getMockExpense(true, BookingType.airfare, {
      flags: [
        {
          ID: flagID,
          description: "The maximum price of flight booking has been exceeded",
          group: {
            name: "Policy Violation",
            type: "policyViolation",
          },
          title: "Max price of flight booking",
          type: "maxFlightBookingPriceByDuration",
          source: FlagSourceEnum.travelPolicy,
        },
        {
          ID: Utils.newID(),
          description: "Expense Type Mismatch",
          group: {
            name: "Policy Violation",
            type: "policyViolation",
          },
          title: "Expense Type Mismatch",
          type: "amountExceedsPolicy",
          source: FlagSourceEnum.policy,
        },
      ],
    }) as IExpense;
    const travelExpensePolicy = new TravelExpensePolicies(
      mongoTravelPolicyMock,
      mongoTravelRuleGroups,
    );
    const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
      orgID: "mock_orgID",
      expense,
      changes: {},
    });
    expect(changes.removeFlag).to.exist;
    expect(changes.removeFlag.flagID.length).to.equal(1);
    expect(changes.removeFlag.flagID[0]).to.equal(flagID);
  });

  it("Should remove travel related flags when booking type become none", async function () {
    const mongoTravelPolicyMock: IMongoTravelPolicy = {
      getAll: () => Promise.resolve([]),
    };
    const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
      getAll: () => {
        return Promise.resolve([]);
      },
    };
    const flagID = Utils.newID();
    const expense = getMockExpense(true, BookingType.none, {
      flags: [
        {
          ID: flagID,
          description: "The maximum price of flight booking has been exceeded",
          group: {
            name: "Policy Violation",
            type: "policyViolation",
          },
          title: "Max price of flight booking",
          type: "maxFlightBookingPriceByDuration",
          source: FlagSourceEnum.travelPolicy,
        },
      ],
    }) as IExpense;
    const travelExpensePolicy = new TravelExpensePolicies(
      mongoTravelPolicyMock,
      mongoTravelRuleGroups,
    );
    const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
      orgID: "mock_orgID",
      expense,
      changes: {},
    });
    expect(changes.removeFlag).to.exist;
    expect(changes.removeFlag.flagID.length).to.equal(1);
    expect(changes.removeFlag.flagID[0]).to.equal(flagID);
  });

  it("Should remove travel related flags when booking type become misc", async function () {
    const mongoTravelPolicyMock: IMongoTravelPolicy = {
      getAll: () => Promise.resolve([]),
    };
    const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
      getAll: () => {
        return Promise.resolve([]);
      },
    };
    const flagID = Utils.newID();
    const expense = getMockExpense(true, BookingType.misc, {
      flags: [
        {
          ID: flagID,
          description: "The maximum price of flight booking has been exceeded",
          group: {
            name: "Policy Violation",
            type: "policyViolation",
          },
          title: "Max price of flight booking",
          type: "maxFlightBookingPriceByDuration",
          source: FlagSourceEnum.travelPolicy,
        },
      ],
    }) as IExpense;
    const travelExpensePolicy = new TravelExpensePolicies(
      mongoTravelPolicyMock,
      mongoTravelRuleGroups,
    );
    const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
      orgID: "mock_orgID",
      expense,
      changes: {},
    });
    expect(changes.removeFlag).to.exist;
    expect(changes.removeFlag.flagID.length).to.equal(1);
    expect(changes.removeFlag.flagID[0]).to.equal(flagID);
  });

  it("Should remove travel related flags when a expense is marked as a not a booking", async function () {
    const mongoTravelPolicyMock: IMongoTravelPolicy = {
      getAll: () => Promise.resolve([]),
    };
    const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
      getAll: () => {
        return Promise.resolve([]);
      },
    };
    const flagID = Utils.newID();
    const expense = getMockExpense(false, BookingType.airfare, {
      flags: [
        {
          ID: flagID,
          description: "The maximum price of flight booking has been exceeded",
          group: {
            name: "Policy Violation",
            type: "policyViolation",
          },
          title: "Max price of flight booking",
          type: "maxFlightBookingPriceByDuration",
          source: FlagSourceEnum.travelPolicy,
        },
      ],
    }) as IExpense;
    const travelExpensePolicy = new TravelExpensePolicies(
      mongoTravelPolicyMock,
      mongoTravelRuleGroups,
    );
    const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
      orgID: "mock_orgID",
      expense,
      changes: {},
    });
    expect(changes.removeFlag).to.exist;
    expect(changes.removeFlag.flagID.length).to.equal(1);
    expect(changes.removeFlag.flagID[0]).to.equal(flagID);
  });

  describe("Airfare rules", function () {
    it(`Should add ${TravelPolicyFlagType.MaxFlightBookingPriceByDuration} flag when amount rich threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 2,
              cabinClassInternational: 2,
              cabinClassDomestic: 2,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 501,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(
        TravelPolicyFlagType.MaxFlightBookingPriceByDuration,
      );
    });

    it(`Should remove ${TravelPolicyFlagType.MaxFlightBookingPriceByDuration} flag when an expense has the flag and amount is changed and now it does not rich threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const ruleGroups = getAirfareRuleGroup({
        maxPrice: 500,
        cabinClassOvernight: 2,
        cabinClassInternational: 2,
        cabinClassDomestic: 2,
        bookingWindow: 4,
      });
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([ruleGroups]);
        },
      };
      // @ts-expect-error TS2532
      const flagID = getMaxFlightBookingPriceByDurationRule(100).actions[0].flag.ID;
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
        },
        flags: [
          {
            ID: flagID,
            description: "The maximum price of flight booking has been exceeded",
            group: {
              name: "Policy Violation",
              type: "policyViolation",
            },
            title: "Max price of flight booking",
            type: "maxFlightBookingPriceByDuration",
            source: FlagSourceEnum.travelPolicy,
          },
        ],
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.removeFlag).to.exist;
      expect(changes.removeFlag.flagID.length).to.equal(1);
      expect(changes.removeFlag.flagID[0]).to.equal(flagID);
    });

    it(`Shouldn't add ${TravelPolicyFlagType.MaxFlightBookingPriceByDuration} flag when amount doesn't rich a threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 2,
              cabinClassInternational: 2,
              cabinClassDomestic: 2,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      let changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
      set(expense, "fields.forex.billingCurrency.amountRaw", 350);
      changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });

    it(`Should add ${TravelPolicyFlagType.HighestFlightCabinOvernight} flag when cabin class rich threshold for overnight flight`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 2,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 2,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 430,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 1,
                      isOvernight: false,
                    },
                    {
                      cabinClassLevel: 1,
                      isOvernight: false,
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      isOvernight: true,
                    },
                    {
                      cabinClassLevel: 3,
                      isOvernight: true,
                    },
                  ],
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(
        TravelPolicyFlagType.HighestFlightCabinOvernight,
      );
    });

    it(`Shouldn't add ${TravelPolicyFlagType.HighestFlightCabinOvernight} flag when cabin class doesn't rich a threshold for overnight flight`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 3,
              cabinClassInternational: 2,
              cabinClassDomestic: 2,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 431,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 2,
                      isOvernight: true,
                    },
                    {
                      cabinClassLevel: 2,
                      isOvernight: true,
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 2,
                      isOvernight: true,
                    },
                    {
                      cabinClassLevel: 2,
                      isOvernight: true,
                    },
                  ],
                },
              ],
              tmc: {
                hasTMC: false,
                tripID: null,
                bookingID: null,
                tmcName: null,
              },
              type: "airfare",
            },
          },
        },
      } as unknown as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });

    it(`Should add ${TravelPolicyFlagType.HighestFlightCabinByDurationInternational} flag when cabin class rich threshold for international flights`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 3,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 440,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "international",
                    },
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "international",
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 4,
                      isOvernight: false,
                      flightType: "international",
                    },
                    {
                      cabinClassLevel: 4,
                      isOvernight: false,
                      flightType: "international",
                    },
                  ],
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(
        TravelPolicyFlagType.HighestFlightCabinByDurationInternational,
      );
    });

    it(`Shouldn't add ${TravelPolicyFlagType.HighestFlightCabinByDurationInternational} flag when cabin class doesn't rich a threshold for international flights`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 1,
              cabinClassInternational: 3,
              cabinClassDomestic: 2,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 3,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "international",
                    },
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "international",
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 2,
                      isOvernight: false,
                      flightType: "international",
                    },
                    {
                      cabinClassLevel: 2,
                      isOvernight: false,
                      flightType: "international",
                    },
                  ],
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });

    it(`Should add ${TravelPolicyFlagType.HighestFlightCabinByDurationDomestic} flag when amount rich threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 432,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      flightType: "domestic",
                    },
                    {
                      cabinClassLevel: 3,
                      flightType: "domestic",
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                    {
                      cabinClassLevel: 3,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                  ],
                },
              ],
              tmc: {
                hasTMC: false,
                tripID: null,
                bookingID: null,
                tmcName: null,
              },
              type: "airfare",
            },
          },
        },
      } as unknown as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(
        TravelPolicyFlagType.HighestFlightCabinByDurationDomestic,
      );
    });

    it(`Shouldn't add ${TravelPolicyFlagType.HighestFlightCabinByDurationDomestic} flag when amount doesn't rich a threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 1,
              cabinClassInternational: 2,
              cabinClassDomestic: 2,
              bookingWindow: 4,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 2,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 2,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                    {
                      cabinClassLevel: 1,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                  ],
                },
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 1,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                    {
                      cabinClassLevel: 2,
                      isOvernight: false,
                      flightType: "domestic",
                    },
                  ],
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      let changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
      set(expense, "fields.forex.billingCurrency.amountRaw", 350);
      changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });

    it(`Should add ${TravelPolicyFlagType.MaxFlightBookingPriceByDuration}, ${TravelPolicyFlagType.FlightAdvanceBookingWindow}, ${TravelPolicyFlagType.HighestFlightCabinOvernight} and ${TravelPolicyFlagType.HighestFlightCabinByDurationDomestic} flags`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getAirfareRuleGroup({
              maxPrice: 500,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 7,
            }),
            getAirfareRuleGroup({
              maxPrice: 400,
              cabinClassOvernight: 1,
              cabinClassInternational: 1,
              cabinClassDomestic: 1,
              bookingWindow: 7,
            }),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 550,
            },
          },
          travel: {
            isTravelRelated: true,
            booking: {
              airfare: [
                {
                  flightLegs: [
                    {
                      cabinClassLevel: 3,
                      flightType: "domestic",
                      isOvernight: true,
                      bookingWindow: 5,
                    },
                    {
                      cabinClassLevel: 3,
                      flightType: "domestic",
                      isOvernight: true,
                      bookingWindow: 5,
                    },
                  ],
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag).to.have.lengthOf(4);
      const addedFlags = [
        TravelPolicyFlagType.MaxFlightBookingPriceByDuration,
        TravelPolicyFlagType.FlightAdvanceBookingWindow,
        TravelPolicyFlagType.HighestFlightCabinOvernight,
        TravelPolicyFlagType.HighestFlightCabinByDurationDomestic,
      ];
      changes.addFlag.flag.forEach((flag) => {
        expect(addedFlags).to.deep.include(flag.type);
      });
    });
  });

  describe("Car rental rules", function () {
    it(`Should add ${TravelPolicyFlagType.MaxCarPricePerNumberOfDays} flag when amount rich threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([getCarRentalRuleGroup(500), getCarRentalRuleGroup(400)]);
        },
      };
      const expense = getMockExpense(true, BookingType.vehicleRental, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 501,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(
        TravelPolicyFlagType.MaxCarPricePerNumberOfDays,
      );
    });

    it(`Shouldn't add ${TravelPolicyFlagType.MaxCarPricePerNumberOfDays} flag when amount doesn't rich a threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([getCarRentalRuleGroup(500), getCarRentalRuleGroup(400)]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      let changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
      set(expense, "fields.forex.billingCurrency.amountRaw", 350);
      changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });

    it(`Should add ${TravelPolicyFlagType.AllowedCarTypes} flag when car type is not allow`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getCarRentalRuleGroup(500, ["ECONOMY", "PREMIUM"]),
            getCarRentalRuleGroup(400, ["ECONOMY", "SUV"]),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.vehicleRental, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
          travel: {
            booking: {
              type: "vehicleRental",
              vehicleRental: [
                {
                  rentalClassType: "LUXURY",
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(TravelPolicyFlagType.AllowedCarTypes);
    });

    it(`Shouldn't add ${TravelPolicyFlagType.AllowedCarTypes} flag when car type is allowed`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([
            getCarRentalRuleGroup(500, ["ECONOMY", "PREMIUM"]),
            getCarRentalRuleGroup(400, ["ECONOMY", "LUXURY"]),
          ]);
        },
      };
      const expense = getMockExpense(true, BookingType.airfare, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
          travel: {
            booking: {
              type: "vehicleRental",
              vehicleRental: [
                {
                  rentalClassType: "LUXURY",
                },
              ],
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });
  });

  describe("Hotel rules", function () {
    it(`Should add ${TravelPolicyFlagType.MaxHotelPriceByLocation} flag when amount rich threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([getHotelRuleGroup(500), getHotelRuleGroup(400)]);
        },
      };
      const expense = getMockExpense(true, BookingType.hotel, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 501,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      const changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.exist;
      expect(changes.addFlag.flag.length).to.equal(1);
      expect(changes.addFlag.flag[0].type).to.equal(TravelPolicyFlagType.MaxHotelPriceByLocation);
    });

    it(`Shouldn't add ${TravelPolicyFlagType.MaxHotelPriceByLocation} flag when amount doesn't rich a threshold`, async function () {
      const mongoTravelPolicyMock: IMongoTravelPolicy = {
        getAll: () =>
          Promise.resolve([travelPolicyForUser, travelPolicyForCostCenter, defaultTravelPolicy]),
      };
      const mongoTravelRuleGroups: IMongoTravelRuleGroups = {
        getAll: () => {
          return Promise.resolve([getHotelRuleGroup(500), getHotelRuleGroup(400)]);
        },
      };
      const expense = getMockExpense(true, BookingType.hotel, {
        fields: {
          forex: {
            billingCurrency: {
              amountRaw: 450,
            },
          },
        },
      } as IExpense);
      const travelExpensePolicy = new TravelExpensePolicies(
        mongoTravelPolicyMock,
        mongoTravelRuleGroups,
      );
      let changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
      set(expense, "fields.forex.billingCurrency.amountRaw", 350);
      changes = await travelExpensePolicy.applyTravelPolicy(ctx, {
        orgID: "mock_orgID",
        expense: expense as IExpense,
        changes: {},
      });
      expect(changes.addFlag).to.undefined;
    });
  });
});
