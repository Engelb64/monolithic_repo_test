import { cloneDeep, get, isNull, last, maxBy, minBy } from "lodash";

import { BookingType, FlagSourceEnum, type IBatchEvent, type IExpense } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import {
  ConditionOperator,
  Conditions,
  LogicalOperator,
  type ICondition,
  type IEvaluation,
} from "@core/rule-builder";
import { TravelPolicyFlagType, type BookingRule } from "@core/tmcs";

import { Actions } from "./Actions";
import type {
  IMongoTravelPolicy,
  IMongoTravelRuleGroups,
  ITravelPolicyRuleGroup,
} from "./MongoTravelPolicy";

const BookingTypeToTravelPolicyMapper = {
  [TravelPolicyFlagType.FlightAdvanceBookingWindow]: BookingType.airfare,
  [TravelPolicyFlagType.HighestFlightCabinByDurationDomestic]: BookingType.airfare,
  [TravelPolicyFlagType.HighestFlightCabinByDurationInternational]: BookingType.airfare,
  [TravelPolicyFlagType.HighestFlightCabinOvernight]: BookingType.airfare,
  [TravelPolicyFlagType.MaxFlightBookingPriceByDuration]: BookingType.airfare,
  [TravelPolicyFlagType.AllowedCarTypes]: BookingType.vehicleRental,
  [TravelPolicyFlagType.MaxCarPricePerNumberOfDays]: BookingType.vehicleRental,
  [TravelPolicyFlagType.MaxHotelPriceByLocation]: BookingType.hotel,
};

export class TravelExpensePolicies {
  constructor(
    private mongoTravelPolicy: IMongoTravelPolicy,
    private mongoTravelRuleGroups: IMongoTravelRuleGroups,
  ) {}

  async getTravelPolicies() {
    return this.mongoTravelPolicy.getAll();
  }

  removeFlagsOfNotUsedType(flags, bookingType: BookingType, changes) {
    const notUsedFlags = flags.filter(
      (flag) =>
        flag?.source === "travelPolicy" &&
        BookingTypeToTravelPolicyMapper[flag.type] !== bookingType,
    );

    if (notUsedFlags.length) {
      notUsedFlags.forEach((flag) => {
        if (changes.removeFlag) {
          changes.removeFlag.flagID.push(flag.ID);
        } else {
          changes.removeFlag = {
            flagID: [flag.ID],
          };
        }
      });
    }
  }

  static modifyHotelRule(expense: IExpense, rule: IEvaluation): void {
    const isMaxHotelPriceByLocation =
      rule.actions?.[0]?.flag?.type === TravelPolicyFlagType.MaxHotelPriceByLocation;
    const hotelBooking = expense?.fields?.travel?.booking?.hotel?.[0];
    if (isMaxHotelPriceByLocation && hotelBooking?.checkInDate && hotelBooking?.checkOutDate) {
      const checkInDate = Time.DateTime.fromFormat(hotelBooking?.checkInDate, "yyyy-MM-dd");
      const checkOutDate = Time.DateTime.fromFormat(hotelBooking?.checkOutDate, "yyyy-MM-dd");
      if (checkInDate.isValid && checkOutDate.isValid) {
        const diffDays = checkOutDate.diff(checkInDate, "days").days;

        if (typeof diffDays === "number" && diffDays && rule.conditions?.[0]?.value) {
          rule.conditions[0].value = Number(rule.conditions[0].value) * diffDays;
        }
      }
    }
  }

  async applyTravelPolicy(
    ctx: IContext,
    {
      orgID,
      expense,
      changes,
    }: {
      changes: IBatchEvent;
      expense: IExpense;
      orgID: string;
    },
  ) {
    const booking = expense?.fields?.travel?.booking;
    const validTypes = [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel];
    if (
      (expense?.fields?.travel?.isBooking ||
        (isNull(expense?.fields?.travel?.isBooking) && !expense.isOOP)) &&
      booking?.isUnmanaged &&
      booking.type &&
      validTypes.includes(booking?.type)
    ) {
      this.removeFlagsOfNotUsedType(expense.flags || [], booking.type, changes);
      ctx.logger.verbose(`Try to apply travel policy for ${expense.ID}`);
      const allPolicies = await this.getTravelPolicies();
      ctx.logger.verbose(`Have been found ${allPolicies.length} policies.`);
      const defaultPolicy = allPolicies.find((p) => p.type === "DEFAULT");
      const customPolicies = allPolicies.filter((p) => p.type !== "DEFAULT");

      const appliedPolicies = customPolicies.filter((p) =>
        // @ts-expect-error TS2322
        Conditions.match(expense, { conditions: p.conditions, if: LogicalOperator.All }),
      );
      if (appliedPolicies.length === 0) {
        ctx.logger.verbose("Can't apply any custom travel policies.");
      }
      if (!defaultPolicy) {
        ctx.logger.verbose("Haven't been found default travel policy.");
      }
      if (appliedPolicies.length || defaultPolicy) {
        // @ts-expect-error TS2345
        appliedPolicies.push(defaultPolicy);
        ctx.logger.verbose(`Have been found ${appliedPolicies.length} applied policies.`);
        const appliedPolicyIDs = appliedPolicies.map((item) => item.ID);
        ctx.logger.verbose(
          `Find rule group by ${appliedPolicyIDs.join(",")} policyIDs and type ${booking.type}`,
        );
        const ruleGroups = await this.mongoTravelRuleGroups.getAll({
          policyIDs: appliedPolicyIDs,
          type: booking.type,
        });
        const mergedRules = TravelExpensePolicies.mergeRules(ctx, ruleGroups);
        for (const rule of mergedRules) {
          const checkArr = rule.conditions.some((cond) => cond.property.includes("[*]."));
          if (checkArr) {
            const splitConditions = rule.conditions
              .map((cond) => cond.property.split("[*]."))
              .filter((p) => p.length > 1);
            // @ts-expect-error TS2532
            const isPropsFromSameObj = splitConditions[0].slice(0, -1).every((prop, index) => {
              return splitConditions.every((cond) => cond[index] === prop);
            });
            if (!isPropsFromSameObj) {
              ctx.logger.warn(
                `Checking conditions in different nested objects is not supported. The rule ${rule.description} can't be applied`,
              );
              continue;
            }
            const combinedRules = [];
            // @ts-expect-error TS2532
            if (splitConditions[0].length > 3) {
              ctx.logger.warn("Three levels of arrays is not supported yet");
              continue;
            }
            const [firstCondition] = splitConditions;
            const [firstProperty, secondProperty, lastProperty] = firstCondition ?? [];
            if (lastProperty) {
              const travelFields = get(expense, firstProperty!);
              if (!travelFields || !Array.isArray(travelFields)) continue;
              travelFields.forEach((_booking, index) => {
                const value = get(expense, [firstProperty, index, secondProperty].join("."));
                if (!Array.isArray(value)) {
                  return;
                }
                for (let i = 0; i < value.length; i++) {
                  const updatedRule = cloneDeep(rule);
                  updatedRule.conditions.forEach((cond, condIndex) => {
                    cond.property = `${firstProperty}.${index}.${secondProperty}.${i}.${last(
                      splitConditions[condIndex],
                    )}`;
                  });
                  // @ts-expect-error TS2345
                  combinedRules.push(updatedRule);
                }
              });
            } else {
              const travelFields = get(expense, firstProperty!);
              if (!Array.isArray(travelFields)) {
                continue;
              }
              for (let i = 0; i < travelFields.length; i++) {
                const updatedRule = cloneDeep(rule);
                updatedRule.conditions.forEach((cond) => {
                  cond.property = cond.property.replace("[*]", `.${i}`);
                });
                // @ts-expect-error TS2345
                combinedRules.push(updatedRule);
              }
            }
            if (combinedRules.length) {
              const appliedRule = combinedRules.find((combinedRule) =>
                Conditions.match(expense, combinedRule as IEvaluation),
              ) as unknown as IEvaluation;
              if (appliedRule) {
                ctx.logger.verbose(`Conditions match for ${expense.ID}. Executing actions...`, {
                  actions: appliedRule.actions,
                });

                await Actions.execute(ctx, {
                  orgID,
                  entity: expense!,
                  actions: appliedRule.actions!,
                  changes,
                });
              } else {
                ctx.logger.verbose("Conditions do not match. Actions will not be executed.");
                TravelExpensePolicies.removedFlagFromExpenseByRule(
                  expense,
                  // @ts-expect-error TS2345
                  combinedRules[0],
                  changes,
                );
              }
            }
          } else {
            ctx.logger.verbose("Try to apply simple rule");
            TravelExpensePolicies.modifyHotelRule(expense, rule as IEvaluation);
            if (Conditions.match(expense, rule as IEvaluation)) {
              ctx.logger.verbose(`Conditions match for ${expense.ID}. Executing actions...`, {
                actions: rule.actions,
              });

              await Actions.execute(ctx, {
                orgID,
                entity: expense,
                actions: rule.actions!,
                changes,
              });
            } else {
              ctx.logger.verbose("Conditions do not match. Actions will not be executed.");
              TravelExpensePolicies.removedFlagFromExpenseByRule(expense, rule, changes);
            }
          }
        }
      } else {
        ctx.logger.verbose("Removing travel flags due to travel policies haven't been found");
        TravelExpensePolicies.removeTravelFlagsBySource(expense, changes);
      }
    } else if (expense.flags?.length) {
      ctx.logger.verbose("Removing travel flags because the expense doesn't related to travel");
      TravelExpensePolicies.removeTravelFlagsBySource(expense, changes);
    }
    return changes;
  }

  static mergeRules(ctx: IContext, ruleGroups: ITravelPolicyRuleGroup[]): BookingRule[] {
    const appliedRules: BookingRule[] = [];
    const mapRulesToType: Record<string, BookingRule[]> = {};
    ruleGroups.forEach((ruleGroup) => {
      ruleGroup.rules.forEach((rule) => {
        rule.actions.forEach((action) => {
          if (!mapRulesToType[action.flag.type]) {
            mapRulesToType[action.flag.type] = [];
          }
          mapRulesToType[action.flag.type]!.push(rule);
        });
      });
    });
    for (const type in mapRulesToType) {
      let rule: BookingRule;
      let cond: ICondition;
      let values: Set<string>;
      switch (type as TravelPolicyFlagType) {
        case TravelPolicyFlagType.AllowedCarTypes:
          rule = structuredClone(mapRulesToType[type]![0])!;
          cond = rule.conditions.find(({ operator }) => operator === ConditionOperator.NOF)!;
          values = new Set(cond.value as string[]);
          for (let i = 1; i < mapRulesToType[type]!.length; i++) {
            const c = mapRulesToType[type]![i]?.conditions.find(
              (a) => a.operator === ConditionOperator.NOF,
            );
            (c?.value as string[]).forEach((v) => values.add(v));
          }
          cond.value = [...values];
          appliedRules.push(rule);
          break;
        case TravelPolicyFlagType.MaxCarPricePerNumberOfDays:
        case TravelPolicyFlagType.MaxHotelPriceByLocation:
        case TravelPolicyFlagType.MaxFlightBookingPriceByDuration:
        case TravelPolicyFlagType.HighestFlightCabinByDurationDomestic:
        case TravelPolicyFlagType.HighestFlightCabinOvernight:
        case TravelPolicyFlagType.HighestFlightCabinByDurationInternational:
          rule = maxBy(mapRulesToType[type], (r) => {
            cond = r.conditions.find((a) => a.operator === ConditionOperator.GT)!;
            return cond?.value;
          })!;
          appliedRules.push(rule);
          break;
        case TravelPolicyFlagType.FlightAdvanceBookingWindow:
          rule = minBy(mapRulesToType[type], (r) => {
            cond = r.conditions.find((a) => a.operator === ConditionOperator.LTE)!;
            return cond?.value;
          })!;
          appliedRules.push(rule);
          break;
        default:
          ctx.logger.warn(`Have been found invalid rule type: ${type}`);
      }
    }

    return appliedRules;
  }

  static removeTravelFlagsBySource(expense: Partial<IExpense>, changes) {
    const removedTravelFlagIDs = [];
    // @ts-expect-error TS18048
    expense?.flags.forEach((flag) => {
      if (flag.source === FlagSourceEnum.travelPolicy) {
        if (changes.removeFlag) {
          changes.removeFlag.flagID.push(flag.ID);
        } else {
          changes.removeFlag = {
            flagID: [flag.ID],
          };
        }
        // @ts-expect-error TS2345
        removedTravelFlagIDs.push(flag.ID);
      }
    });
    if (removedTravelFlagIDs.length) {
      // @ts-expect-error TS18048
      expense.flags = expense.flags.filter((f) => removedTravelFlagIDs.includes(f.ID));
    }
  }

  static removedFlagFromExpenseByRule(expense: Partial<IExpense>, rule: BookingRule, changes) {
    if (!expense?.flags?.length) {
      return;
    }
    const removedTravelFlagIDs = [];
    expense?.flags.forEach((expenseFlag) => {
      rule.actions.forEach(({ flag }) => {
        if (flag.ID === expenseFlag.ID) {
          if (changes.removeFlag) {
            changes.removeFlag.flagID.push(flag.ID);
          } else {
            changes.removeFlag = {
              flagID: [flag.ID],
            };
          }
          // @ts-expect-error TS2345
          removedTravelFlagIDs.push(flag.ID);
        }
      });
    });
  }
}
