import { describe, expect, it } from "vitest";

import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { ConditionsSource } from "../consts";
import {
  airfareConditions,
  forexConditions,
  formulateRules,
  fuelConditions,
  fundamentalConditions,
  productsOrServicesConditions,
  vehicleRentalConditions,
  VIOLATION_PENALTY,
} from "../rulesConditions";
import {
  AIRFARE_RULES,
  FOREX_RULES,
  FUEL_RULES,
  PRODUCTS_OR_SERVICES_RULES,
  SHARED_RULES,
  VEHICLE_RENTAL_RULES,
} from "../rulesLists";

describe("Rules", () => {
  it("formulateRules - no prefix", () => {
    expect(
      formulateRules({ propertyToCheck: "amount", operator: ConditionOperator.NOTEXISTS }),
    ).toEqual({
      description: "amount does not exists",
      actions: [
        {
          operator: "decrease",
          property: "complianceConfidenceLevel",
          value: VIOLATION_PENALTY["amount"],
        },
      ],
      conditions: [
        {
          property: "amount",
          operator: ConditionOperator.NOTEXISTS,
          value: true,
        },
      ],
      if: LogicalOperator.All,
    });
  });
  it("formulateRules - with prefix", () => {
    expect(
      formulateRules({
        propertyToCheck: "description",
        operator: ConditionOperator.NINOBJSOFLIST,
        prefix: "receiptData.items",
      }),
    ).toEqual({
      description: "receiptData.items.description does not exists",
      actions: [
        {
          operator: "decrease",
          property: "complianceConfidenceLevel",
          value: VIOLATION_PENALTY["receiptData.items.description"],
        },
      ],
      conditions: [
        {
          property: "receiptData.items",
          operator: ConditionOperator.NINOBJSOFLIST,
          value: "description",
        },
      ],
      if: LogicalOperator.All,
    });
  });
  it("formulateRules - with and without prefix", () => {
    const conditions: ConditionsSource[] = [
      {
        prefix: "receiptData.items",
        propertyToCheck: "description",
        operator: ConditionOperator.NINOBJSOFLIST,
      },
      { propertyToCheck: "amount", operator: ConditionOperator.NOTEXISTS },
      {
        propertyToCheck: "hasDisallowedMerchant",
        value: true,
        operator: ConditionOperator.EQ,
      },
    ];
    const result = conditions.map((condition) => formulateRules(condition));
    expect(result).toEqual([
      {
        description: "receiptData.items.description does not exists",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["receiptData.items.description"],
          },
        ],
        conditions: [
          {
            property: "receiptData.items",
            operator: ConditionOperator.NINOBJSOFLIST,
            value: "description",
          },
        ],
        if: LogicalOperator.All,
      },
      {
        description: "amount does not exists",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["amount"],
          },
        ],
        conditions: [
          {
            property: "amount",
            operator: ConditionOperator.NOTEXISTS,
            value: true,
          },
        ],
        if: LogicalOperator.All,
      },
      {
        description: "hasDisallowedMerchant's value is expected to be false",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["hasDisallowedMerchant"],
          },
        ],
        conditions: [
          {
            property: "hasDisallowedMerchant",
            operator: ConditionOperator.EQ,
            value: true,
          },
        ],
        if: LogicalOperator.All,
      },
    ]);
  });
  it("formulateRules - mixed operator", () => {
    const conditions: ConditionsSource[] = [
      {
        prefix: "receiptData.items",
        propertyToCheck: "description",
        operator: ConditionOperator.NINOBJSOFLIST,
      },
      { propertyToCheck: "amount", operator: ConditionOperator.LT, value: 0 },
      { propertyToCheck: "amount", operator: ConditionOperator.NOTEXISTS },
      { propertyToCheck: "hasValidDescriptions", operator: ConditionOperator.EQ, value: false },
    ];
    const result = conditions.map((condition) => formulateRules(condition));
    expect(result).toEqual([
      {
        description: "receiptData.items.description does not exists",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["receiptData.items.description"],
          },
        ],
        conditions: [
          {
            property: "receiptData.items",
            operator: ConditionOperator.NINOBJSOFLIST,
            value: "description",
          },
        ],
        if: LogicalOperator.All,
      },
      {
        description: "amount is less than 0",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["amount"],
          },
        ],
        conditions: [
          {
            property: "amount",
            operator: ConditionOperator.LT,
            value: 0,
          },
        ],
        if: LogicalOperator.All,
      },
      {
        description: "amount does not exists",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["amount"],
          },
        ],
        conditions: [
          {
            property: "amount",
            operator: ConditionOperator.NOTEXISTS,
            value: true,
          },
        ],
        if: LogicalOperator.All,
      },
      {
        description: "hasValidDescriptions's value is expected to be true",
        actions: [
          {
            operator: "decrease",
            property: "complianceConfidenceLevel",
            value: VIOLATION_PENALTY["hasValidDescriptions"],
          },
        ],
        conditions: [
          {
            property: "hasValidDescriptions",
            operator: ConditionOperator.EQ,
            value: false,
          },
        ],
        if: LogicalOperator.All,
      },
    ]);
  });
  it("Rules creation should come from rules list ", () => {
    expect(SHARED_RULES.length).toEqual(fundamentalConditions.length);
    expect(PRODUCTS_OR_SERVICES_RULES.length).toEqual(productsOrServicesConditions.length);
    expect(FOREX_RULES.length).toEqual(forexConditions.length);
    expect(AIRFARE_RULES.length).toEqual(airfareConditions.length);
    expect(VEHICLE_RENTAL_RULES.length).toEqual(vehicleRentalConditions.length);
    expect(FUEL_RULES.length).toEqual(fuelConditions.length);
  });
  it("All propertyToCheck fields have a violation penalty value", () => {
    const allFields = [
      ...fundamentalConditions,
      ...productsOrServicesConditions,
      ...forexConditions,
      ...airfareConditions,
      ...vehicleRentalConditions,
      ...fuelConditions,
    ];
    const allFieldsWithPenalty = allFields.map((field) => {
      const fieldToUse = field.prefix
        ? `${field.prefix}.${field.propertyToCheck}`
        : field.propertyToCheck;
      return VIOLATION_PENALTY[fieldToUse];
    });
    expect(
      allFieldsWithPenalty.every((penalty) => {
        return !!penalty;
      }),
    ).toEqual(true);
  });
});
