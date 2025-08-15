import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { ConditionsSource, Penalty, Rule } from "./consts";

// Penalty value be specfied by product team
export const VIOLATION_PENALTY: Penalty = {
  transactionDateTime: 100,
  "merchantData.name": 100,
  "merchantData.location": 100,
  firstName: 100,
  lastName: 100,
  amount: 100,
  last4: 100,
  description: 100,
  grossAmount: 100,
  quantity: 100,
  totalAmount: 100,
  hasDisallowedMerchant: 100,
  hasValidDescriptions: 100,
  "receiptData.fees.amount": 100,
  "receiptData.items": 100,
  "receiptData.items.price": 100,
  "receiptData.items.grossAmount": 100,
  "receiptData.items.quantity": 100,
  "receiptData.totalAmount": 100,
  "receiptData.items.description": 100,
  "receiptData.totalTaxAmount": 100,
  "fuelData.type": 100,
  "fuelData.amount": 100,
  "fuelData.quantity": 100,
  "fuelData.unitOfMeasure": 100,
  "fuelData.unitPrice": 100,
  "receiptData.forex.originatingCurrency.name": 100,
  "receiptData.forex.originatingCurrency.amountRaw": 100,
  "receiptData.forex.originatingCurrency.amountTotal": 100,
  "receiptData.forex.exchangeRate": 100,
  "level2Data.hotel": 100,
  "level2Data.rail": 100,
  "travelData.airfare.flightLegs.arrivalDate": 100,
  "travelData.airfare.flightLegs.arrivalTime": 100,
  "travelData.airfare.flightLegs.departureDate": 100,
  "travelData.airfare.flightLegs.departureTime": 100,
  "travelData.airfare.fees": 100,
  "travelData.airfare.issueDate": 100,
  "travelData.airfare.issuingCarrierName": 100,
  "travelData.airfare.flightLegs.serviceClassName": 100,
  "travelData.airfare.flightLegs.flightNumber": 100,
  "travelData.airfare.flightLegs.destinationAirportName": 100,
  "travelData.airfare.flightLegs.destinationAirportCode": 100,
  "travelData.airfare.flightLegs.originAirportName": 100,
  "travelData.airfare.flightLegs.originAirportCode": 100,
  "travelData.airfare.passengerName": 100,
  "travelData.vehicleRental.checkoutDate": 100,
  "travelData.vehicleRental.rentalAgreementNumber": 100,
  "travelData.vehicleRental.rentalCompany": 100,
  "travelData.vehicleRental.rentalLocationCity": 100,
  "travelData.vehicleRental.rentalLocationCountry": 100,
  "travelData.vehicleRental.rentalLocationState": 100,
  "travelData.vehicleRental.returnDate": 100,
  "travelData.vehicleRental.renterName": 100,
  "travelData.vehicleRental.returnCity": 100,
  "travelData.vehicleRental.returnCountry": 100,
  "travelData.vehicleRental.returnState": 100,
};

export const formulateRules = ({
  propertyToCheck,
  operator,
  prefix,
  value,
}: ConditionsSource): Rule => {
  const fieldToUse = prefix ? `${prefix}.${propertyToCheck}` : propertyToCheck;
  let descriptionToUse: string;
  let valueToUse;
  if (operator === ConditionOperator.LT) {
    valueToUse = value;
    descriptionToUse = `${fieldToUse} is less than ${value}`;
  } else if (operator === ConditionOperator.NOTEXISTS) {
    valueToUse = true;
    descriptionToUse = `${fieldToUse} does not exists`;
  } else if (operator === ConditionOperator.EXISTS) {
    valueToUse = true;
    descriptionToUse = `${fieldToUse} exists`;
  } else if (operator === ConditionOperator.NINOBJSOFLIST) {
    valueToUse = propertyToCheck;
    descriptionToUse = `${fieldToUse} does not exists`;
  } else if (operator === ConditionOperator.EQ) {
    valueToUse = value;
    descriptionToUse = `${fieldToUse}'s value is expected to be ${!value}`;
  } else if (operator === ConditionOperator.RX) {
    valueToUse = value;
    descriptionToUse = `${fieldToUse} contains RegExp ${value}`;
  } else {
    throw new Error(`${operator} operator not supported`);
  }
  return {
    description: descriptionToUse,
    actions: [
      {
        property: "complianceConfidenceLevel",
        operator: "decrease",
        value: VIOLATION_PENALTY[fieldToUse]!,
      },
    ],
    conditions: [
      {
        property: prefix ?? propertyToCheck,
        operator,
        value: valueToUse,
      },
    ],
    if: LogicalOperator.All,
  };
};

// if one of the fundamental rules is violated, the receipt is considered non-compliant right away
export const fundamentalConditions: ConditionsSource[] = [
  { propertyToCheck: "last4", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "transactionDateTime", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "merchantData.name", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "merchantData.location", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "firstName", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "lastName", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "receiptData.totalAmount", operator: ConditionOperator.NOTEXISTS },
  { propertyToCheck: "level2Data.hotel", operator: ConditionOperator.EXISTS },
  {
    propertyToCheck: "hasDisallowedMerchant",
    value: true,
    operator: ConditionOperator.EQ,
  },
];
// prefix: ConditionsSource[] =  receiptData.items
export const productsOrServicesConditions: ConditionsSource[] = [
  {
    propertyToCheck: "hasValidDescriptions",
    value: false,
    operator: ConditionOperator.EQ,
  },
  {
    prefix: "receiptData.items",
    propertyToCheck: "price",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "receiptData.items",
    propertyToCheck: "description",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "receiptData.items",
    propertyToCheck: "grossAmount",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "receiptData.items",
    propertyToCheck: "quantity",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    propertyToCheck: "receiptData.totalAmount",
    operator: ConditionOperator.LT,
    value: 0,
  },
];

export const forexConditions: ConditionsSource[] = [
  {
    propertyToCheck: "receiptData.forex.originatingCurrency.name",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "receiptData.forex.originatingCurrency.amountRaw",
    operator: ConditionOperator.LT,
    value: 0,
  },
  {
    propertyToCheck: "receiptData.forex.originatingCurrency.amountTotal",
    operator: ConditionOperator.LT,
    value: 0,
  },
  { propertyToCheck: "receiptData.forex.exchangeRate", operator: ConditionOperator.NOTEXISTS },
  { prefix: "receiptData.fees", propertyToCheck: "amount", operator: ConditionOperator.NOTEXISTS },
];

export const airfareConditions: ConditionsSource[] = [
  { propertyToCheck: "receiptData.totalTaxAmount", operator: ConditionOperator.LT, value: 0 },
  { propertyToCheck: "travelData.airfare.issueDate", operator: ConditionOperator.NOTEXISTS },
  {
    propertyToCheck: "travelData.airfare.issuingCarrierName",
    operator: ConditionOperator.NOTEXISTS,
  },
  // {
  //   prefix: "receiptData.fees",
  //   propertyToCheck: "amount",
  //   operator: ConditionOperator.NINOBJSOFLIST,
  // },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "arrivalDate",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "arrivalTime",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "departureDate",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "departureTime",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "serviceClassName",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "destinationAirportName",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "destinationAirportCode",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "originAirportName",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "originAirportCode",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    prefix: "travelData.airfare.flightLegs",
    propertyToCheck: "flightNumber",
    operator: ConditionOperator.NOTEXISTS,
  },
];

export const vehicleRentalConditions: ConditionsSource[] = [
  {
    propertyToCheck: "travelData.vehicleRental.checkoutDate",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.rentalAgreementNumber",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.rentalCompany",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.rentalLocationCity",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.rentalLocationCountry",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.rentalLocationState",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.returnDate",
    operator: ConditionOperator.NOTEXISTS,
  },
  { propertyToCheck: "travelData.vehicleRental.renterName", operator: ConditionOperator.NOTEXISTS },
  {
    propertyToCheck: "travelData.vehicleRental.returnCity",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.returnCountry",
    operator: ConditionOperator.NOTEXISTS,
  },
  {
    propertyToCheck: "travelData.vehicleRental.returnState",
    operator: ConditionOperator.NOTEXISTS,
  },
];

export const fuelConditions: ConditionsSource[] = [
  {
    propertyToCheck: "hasValidDescriptions",
    value: false,
    operator: ConditionOperator.EQ,
  },
  {
    prefix: "receiptData.items",
    propertyToCheck: "quantity",
    operator: ConditionOperator.NINOBJSOFLIST,
  },

  {
    prefix: "fuelData",
    propertyToCheck: "amount",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "fuelData",
    propertyToCheck: "type",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "fuelData",
    propertyToCheck: "unitPrice",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "fuelData",
    propertyToCheck: "unitOfMeasure",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
  {
    prefix: "fuelData",
    propertyToCheck: "quantity",
    operator: ConditionOperator.NINOBJSOFLIST,
  },
];
