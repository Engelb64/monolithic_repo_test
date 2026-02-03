import { AirlineServiceClassMapper, FlagSourceEnum } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { ConditionOperator, type ICondition } from "@core/rule-builder";

import {
  HighestCabinForDurationCabinEnum,
  HighestFlightCabinOvernightPropsCabinEnum,
  PolicyTypeEnum,
} from "../spotnana";
import { RulesConfig } from "./rulesConfig";
import {
  TravelPolicyFlagType,
  type BookingPolicy,
  type BookingRule,
  type CenterPolicy,
  type ExtendedPolicy as Policy,
} from "./types";

export class PolicyMapper {
  constructor() {}

  public getMapper(tmcClient = "spotnana") {
    const tmcMapper = {
      spotnana: this.mapSpotnanaPolicy,
      amadeus: null,
    } as any;
    if (!tmcMapper[tmcClient]) {
      return null;
    }
    return tmcMapper[tmcClient];
  }

  public mapPolicy(ctx: IContext, policy: Policy, tmcClient = "spotnana") {
    const mapper = this.getMapper(tmcClient);
    return mapper(ctx, policy, tmcClient);
  }

  public static extractOrgIDAndGetID(ctx: IContext, policy: Policy) {
    return { ID: policy.id, orgID: ctx.user.orgID };
  }

  mapSpotnanaPolicy(ctx: IContext, policy: Policy, tmcClient: string): CenterPolicy {
    const conditions = PolicyMapper.mapSpotnanaUserGroups(policy);
    const carRules = PolicyMapper.mapSpotnanaCarRules(ctx, policy, tmcClient);
    const hotelRules = PolicyMapper.mapSpotnanaHotelRules(ctx, policy, tmcClient);
    const airfareRules = PolicyMapper.mapSpotnanaAirfareRules(ctx, policy, tmcClient);
    return {
      ...PolicyMapper.extractOrgIDAndGetID(ctx, policy),
      name: policy.name,
      type: policy.type,
      tmcType: tmcClient,
      conditions,
      createdDateTime: Time.now(),
      updatedDateTime: policy?.updatedAt?.iso8601 || Time.now(),
      rules: [carRules, hotelRules, airfareRules],
    };
  }

  public static mapSpotnanaUserGroups(policy: Policy): ICondition[] {
    const userIds: string[] = policy.userGroups.reduce((_acc: string[], group) => {
      const _userIds = (group.userIds || []).map((user) => user.id);
      const acc = [..._acc, ..._userIds];
      return acc;
    }, []);

    const userCondition = {
      property: "userID",
      operator: ConditionOperator.OF,
      value: userIds,
    };

    const ccIds: string[] = policy.userGroups.reduce((_acc: string[], group) => {
      const costCenters = group.costCenters || [];
      const acc = [..._acc, ...costCenters];
      return acc;
    }, []);

    const CCCondition = {
      property: "costCenterID",
      operator: ConditionOperator.OF,
      value: ccIds,
    };

    const isBookingExistCondition = {
      property: "fields.travel.booking.ID",
      operator: ConditionOperator.EXISTS,
      value: true,
    };

    if (policy.type === PolicyTypeEnum.DEFAULT) {
      return [isBookingExistCondition];
    }

    return [userIds.length ? userCondition : CCCondition, isBookingExistCondition];
  }

  public static mapSpotnanaCarRules(
    ctx: IContext,
    policy: Policy,
    tmcClient: string,
  ): BookingPolicy {
    const types = policy.carPolicyRules?.allowedCarTypes?.allowedCarTypesProps
      ?.carTypes as string[];
    const rules: BookingRule[] = [];
    if (types) {
      rules.push(this.createFlagRule(TravelPolicyFlagType.AllowedCarTypes, types));
    }
    const maxPrice =
      policy.carPolicyRules?.maxCarPricePerNumberOfDays?.maxCarPricePerNumberOfDaysProps?.maxPrice
        ?.amount;
    if (maxPrice) {
      rules.push(
        this.createFlagRule(TravelPolicyFlagType.MaxCarPricePerNumberOfDays, maxPrice * 100),
      );
    }

    return {
      ...PolicyMapper.extractOrgIDAndGetID(ctx, policy),
      name: "Car Policy Rules",
      type: "carPolicyRules",
      tmcType: tmcClient,
      rules,
      createdDateTime: Time.now(),
      updatedDateTime: null,
    };
  }

  public static mapSpotnanaHotelRules(
    ctx: IContext,
    policy: Policy,
    tmcClient: string,
  ): BookingPolicy {
    const rules: BookingRule[] = [];

    const maxPrice =
      policy.hotelPolicyRules?.maxHotelPriceByLocation?.maxHotelPriceByLocationProps
        ?.maxDefaultPrice?.amount;
    if (maxPrice) {
      rules.push(this.createFlagRule(TravelPolicyFlagType.MaxHotelPriceByLocation, maxPrice * 100));
    }

    return {
      ...PolicyMapper.extractOrgIDAndGetID(ctx, policy),
      name: "Hotel Policy Rules",
      type: "hotelPolicyRules",
      tmcType: tmcClient,
      rules,
      createdDateTime: Time.now(),
      updatedDateTime: null,
    };
  }

  public static mapSpotnanaAirfareRules(
    ctx: IContext,
    policy: Policy,
    tmcClient: string,
  ): BookingPolicy {
    const rules: BookingRule[] = [];
    const durationList =
      policy.airPolicyRules?.maxFlightBookingPriceByDuration?.maxFlightBookingPriceByDurationProps
        ?.maxPricePerDurationList;
    // rule only for default settings
    if (durationList && durationList.length === 1) {
      rules.push(
        this.createFlagRule(
          TravelPolicyFlagType.MaxFlightBookingPriceByDuration,
          (durationList[0]?.maxPrice?.amount ?? 0) * 100,
        ),
      );
    }

    const bookingWindow =
      policy?.airPolicyRules?.flightAdvanceBookingWindow?.flightAdvanceBookingWindowProps
        ?.numDaysInAdvance;
    if (bookingWindow) {
      rules.push(
        this.createFlagRule(TravelPolicyFlagType.FlightAdvanceBookingWindow, bookingWindow),
      );
    }

    const overNightCabin =
      policy?.airPolicyRules?.highestFlightCabinOvernight?.highestFlightCabinOvernightProps?.cabin;
    if (
      overNightCabin &&
      overNightCabin !== HighestFlightCabinOvernightPropsCabinEnum.UNKNOWN_CABIN
    ) {
      const maxCabinClassLevel =
        AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass(overNightCabin);
      rules.push(
        this.createFlagRule(TravelPolicyFlagType.HighestFlightCabinOvernight, maxCabinClassLevel),
      );
    }

    const internationalCabinList =
      policy?.airPolicyRules?.highestFlightCabinByDurationInternational
        ?.highestFlightCabinByDurationProps?.highestCabinForDurationList;
    const internationalCabin =
      internationalCabinList?.length === 1 ? internationalCabinList[0] : null;
    if (
      internationalCabin &&
      internationalCabin.cabin !== HighestCabinForDurationCabinEnum.UNKNOWN_CABIN
    ) {
      const maxCabinClassLevel = AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass(
        internationalCabin.cabin,
      );
      rules.push(
        this.createFlagRule(
          TravelPolicyFlagType.HighestFlightCabinByDurationInternational,
          maxCabinClassLevel,
        ),
      );
    }

    const domesticCabinList =
      policy?.airPolicyRules?.highestFlightCabinByDurationDomestic
        ?.highestFlightCabinByDurationProps?.highestCabinForDurationList;
    const domesticCabin = domesticCabinList?.length === 1 ? domesticCabinList[0] : null;
    if (domesticCabin && domesticCabin.cabin !== HighestCabinForDurationCabinEnum.UNKNOWN_CABIN) {
      const maxCabinClassLevel = AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass(
        domesticCabin.cabin,
      );
      rules.push(
        this.createFlagRule(
          TravelPolicyFlagType.HighestFlightCabinByDurationDomestic,
          maxCabinClassLevel,
        ),
      );
    }

    return {
      ...PolicyMapper.extractOrgIDAndGetID(ctx, policy),
      name: "Airfare Policy Rules",
      type: "airPolicyRules",
      tmcType: tmcClient,
      rules,
      createdDateTime: Time.now(),
      updatedDateTime: null,
    };
  }

  static createFlagRule(type: TravelPolicyFlagType, value: ICondition["value"]): BookingRule {
    return {
      actions: [
        {
          flag: {
            ID: RulesConfig[type].ID,
            description: RulesConfig[type].flagDescription,
            group: {
              name: "Policy Violation",
              type: "policyViolation",
            },
            title: RulesConfig[type].title,
            type,
            source: FlagSourceEnum.travelPolicy,
          },
          operator: "flagExpense",
        },
      ],
      conditions: RulesConfig[type].getConditions(value),
      description: RulesConfig[type].title,
      if: "all",
    };
  }
}
