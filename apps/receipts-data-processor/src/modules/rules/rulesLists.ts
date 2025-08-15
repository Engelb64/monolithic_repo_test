import { ReceiptTypes } from "@core/center-sdk";

import { Rule } from "./consts";
import {
  airfareConditions,
  forexConditions,
  formulateRules,
  fuelConditions,
  fundamentalConditions,
  productsOrServicesConditions,
  vehicleRentalConditions,
} from "./rulesConditions";

// See Detailed Requirement on https://centerid.atlassian.net/wiki/spaces/PM/pages/586776708/Smart+Receipts+fka+Receipt+Automation
export const SHARED_RULES: Rule[] = fundamentalConditions.map((condition) =>
  formulateRules(condition),
);

export const PRODUCTS_OR_SERVICES_RULES = productsOrServicesConditions.map((condition) =>
  formulateRules(condition),
);

export const FOREX_RULES = forexConditions.map((condition) => formulateRules(condition));

export const AIRFARE_RULES = airfareConditions.map((condition) => formulateRules(condition));

export const VEHICLE_RENTAL_RULES = vehicleRentalConditions.map((condition) =>
  formulateRules(condition),
);

export const FUEL_RULES = fuelConditions.map((condition) => formulateRules(condition));

export const RULES_MAP = {
  [ReceiptTypes.GENERAL]: [...SHARED_RULES, ...PRODUCTS_OR_SERVICES_RULES],
  [ReceiptTypes.FUEL]: [...SHARED_RULES, ...FUEL_RULES],
  [ReceiptTypes.AIRFARE]: [...SHARED_RULES, ...AIRFARE_RULES],
  [ReceiptTypes.VEHICLE_RENTAL]: [...SHARED_RULES, ...VEHICLE_RENTAL_RULES],
  [ReceiptTypes.FOREX]: [...FOREX_RULES],
} as const;
