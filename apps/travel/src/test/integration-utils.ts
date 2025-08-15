import { expect } from "vitest";

import { BookingType, type IExpense } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { fake } from "@core/fake-data";
import { MCCGroups, type MCC } from "@core/merchants-sdk";

import Expense from "./Expense";

export const createMerchant = (type?: BookingType) => {
  let merch;
  switch (type) {
    case BookingType.airfare:
      {
        const airlineObject = fake.travel.airline();
        merch = { ID: airlineObject.mcc, name: airlineObject.airlineName };
      }
      break;
    case BookingType.hotel:
      merch = fake.helpers.arrayElement(Object.values(MCCGroups.lodging.mccs));
      break;
    case BookingType.vehicleRental:
      merch = fake.helpers.arrayElement(Object.values(MCCGroups.carRentals.mccs));
      break;
    default:
      // NOTE: this may need to change as we get more sophisticated to binding trip context
      // as officially restaurants are 'possibly' travel related
      merch = { ID: "0000", name: "UNKNOWN MERCHANT" };
      break;
  }

  return {
    merchantName: merch.name,
    merchantNameAndLocation: merch.name,
    mcc: merch.ID,
  };
};

export const getRandomInRange = (min: number, max: number): number => {
  const floatRandom = Math.random();

  const difference = max - min;
  // random between 0 and the difference
  const random = Math.floor(Math.round(difference * floatRandom));
  const randomWithinRange = random + min;

  return randomWithinRange;
};

// synthesize a card expense
export const createExpense = async (
  ctx: IContext,
  merchantInfo,
  cardToken: string,
  defaultAmount?: number,
  defaultMin?: number,
  // eslint-disable-next-line max-params
): Promise<IExpense> => {
  let amount = defaultAmount;
  let min = defaultMin;
  if (!amount) {
    if (!min) {
      min = 0;
    }
    amount = getRandomInRange(min, 50000); // ~$0 - $500
  }

  const expense = await Expense.create(ctx, {
    ...merchantInfo,
    cardReferenceID: cardToken,
    amount,
    idMatchNumber: `UTL${fake.number.int({ min: 1000000, max: 9999999 })}`,
    approvalCode: String(fake.number.int({ min: 1, max: 9999 })),
    transactionType: "Posted",
  });
  // @ts-expect-error TS2322
  return expense;
};

// get an expense, retry until it is a travel state
export const getTravelExpense = async (expenseID, orgID, ctx) => {
  let i = 1;
  return Utils.retryWithDelay(
    async function () {
      console.log(`\nTry ${i++} for ${expenseID}\n`);
      const expense = await Expense.get(ctx, expenseID, orgID);
      expect(expense, "expense").to.exist;
      if (!expense.fields?.travel?.isTravelRelated) {
        // we'll give it a few more tries
        return null;
      }
      return expense;
    },
    true,
    50,
  );
};

export const getRandomMerchant = (
  bookingType: BookingType,
  merchantNameToExclude?: string,
): MCC => {
  let merchants: MCC[] = [];
  switch (bookingType) {
    case BookingType.airfare:
      merchants = Object.values(MCCGroups.airline.mccs);
      break;
    case BookingType.vehicleRental:
      merchants = Object.values(MCCGroups.carRentals.mccs);
      break;
    case BookingType.hotel:
      merchants = Object.values(MCCGroups.lodging.mccs);
      break;
  }
  if (merchantNameToExclude) {
    merchants = merchants.filter((e) => e.name !== merchantNameToExclude);
  }
  // @ts-expect-error TS2322 (can't detect that fake.number will return a valid index)
  return merchants[fake.number.int({ min: 0, max: merchants.length - 2 })];
};
