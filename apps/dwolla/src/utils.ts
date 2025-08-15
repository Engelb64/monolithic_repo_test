// This method was poached from https://www.npmjs.com/package/validator
// and converted to TypeScript and modified to handle null | undefined as false instead of an error

import type { IContext } from "@core/common";

import type { IDwollaPayment, IHalLinks } from "./types";

const uuid = {
  1: /^[0-9A-F]{8}-[0-9A-F]{4}-1[0-9A-F]{3}-[0-9A-F]{4}-[0-9A-F]{12}$/i,
  2: /^[0-9A-F]{8}-[0-9A-F]{4}-2[0-9A-F]{3}-[0-9A-F]{4}-[0-9A-F]{12}$/i,
  3: /^[0-9A-F]{8}-[0-9A-F]{4}-3[0-9A-F]{3}-[0-9A-F]{4}-[0-9A-F]{12}$/i,
  4: /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i,
  5: /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i,
  all: /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i,
};

export function isUUID(input: string, version?: number) {
  if (input) {
    // @ts-expect-error TS2538
    const pattern = uuid[[undefined, null].includes(version) ? "all" : version];
    return !!pattern && pattern.test(input);
  }

  return false;
}

export function penniesToDollars(amountInPennies: number): string {
  const amountInDollars = amountInPennies * 0.01;
  return new Intl.NumberFormat("en-US", {
    style: "decimal",
    minimumFractionDigits: 2,
  }).format(amountInDollars);
}

export function getIdFromLink(links: IHalLinks, name: string): string {
  const ref = links[name]?.href;
  // @ts-expect-error TS2345
  return getIdFromPath(ref);
}

export function getIdFromPath(path: string) {
  // @ts-expect-error TS2322
  let id: string = null;
  if (path) {
    const url = new URL(path);
    // @ts-expect-error TS2322
    id = url.pathname.split("/").pop();
  }

  return id;
}

export const composeTransferMetaData = (
  expenseArray: IDwollaPayment[],
  ctx: IContext,
): Record<string, string> => {
  const chunkSize = 254; // max character length per row as defined by dwolla

  /** max expenses that will fit inside metadata object; based on each expense ID
	being 32 characters and metadata object capacity being 10 rows of 254 characters each. This
	includes the IDs, quotation marks, array brackets, and escape characters **/
  const maxExpenseIDsAllowed = 65;

  if (expenseArray.length > 65) {
    ctx.logger.warn(
      `The number of expense IDs exceeds the amount of space available to store as metadata. The maximum expense IDs that can be stored is 65.`,
    );
  }

  const expenseIDsArray = expenseArray.map((expense) => expense.ID);
  const truncatedExpenseIDsArray = expenseIDsArray.splice(0, maxExpenseIDsAllowed);
  const stringifiedExpenseIDsArray = JSON.stringify(truncatedExpenseIDsArray);

  const metaData = {};
  let row = 1;

  // Note - the order of the keys are not guaranteed to be in order. The function that constructs the
  // original array again will need to keep this in mind.
  for (let i = 0; i < stringifiedExpenseIDsArray.length; i += chunkSize) {
    metaData[row] = stringifiedExpenseIDsArray.slice(i, i + chunkSize);
    row++;

    if (row > 10) {
      break;
    }
  }

  return metaData;
};
