import fs from "fs";

import type { IAirline, IIndexedAirlines } from "../Airlines";

// airline.accountCode is used for passenger flights and airline.prefixCode is used for cargo flights.
// As our research shows, accountCode = prefixCode for a given airline or some of them/both are null.
// accountCode and prefixCode shouldn't intersect between airlines (except nulls).
export class AirlineIndexer {
  public static indexAirlines(airlines: IAirline[]): IIndexedAirlines {
    const indexed: IIndexedAirlines = {
      airlines,
      index: {},
      mccIndex: {},
    };
    // AC29 usually uses carrierCode
    const keyByCarrierCode = (airline: IAirline, indexed: IIndexedAirlines, i: number) => {
      if (!airline.carrierCode) {
        // these probably aren't airlines, instead admin offices, but just keep in data
        return indexed;
      }
      // * on carrierCode isn't in AC29
      const key = airline.carrierCode.replace(/\*$/, "").toUpperCase();
      // even though this is a key, there are duplicates in data, so store in array
      if (indexed.index[key]) {
        if (airline.country === "UNITED STATES OF AMERICA") {
          // prefer US airline codes, per Michel
          // @ts-expect-error TS2532
          indexed.index[key].unshift(i);
        } else {
          // @ts-expect-error TS2532
          indexed.index[key].push(i);
        }
      } else {
        indexed.index[key] = [i];
      }
      return indexed;
    };
    // Michel has seen carrierPrefix used in data (though seems to be used for cargo flights)
    const keyByCarrierPrefix = (airline: IAirline, indexed: IIndexedAirlines, i: number) => {
      const key = airline.carrierPrefix;
      if (!key) {
        return indexed;
      }
      if (indexed.index[key]) {
        if (airline.country === "UNITED STATES OF AMERICA") {
          // prefer US airline codes, per Michel
          // @ts-expect-error TS2532
          indexed.index[key].unshift(i);
        } else {
          // @ts-expect-error TS2532
          indexed.index[key].push(i);
        }
      } else {
        indexed.index[key] = [i];
      }
      return indexed;
    };

    // accountCode used for passenger flights
    const keyByAccountCode = (airline: IAirline, indexed: IIndexedAirlines, i: number) => {
      const key = airline.accountCode;
      if (!key) {
        return indexed;
      }
      if (indexed.index[key]) {
        // @ts-expect-error TS2532
        if (indexed.index[key].includes(i)) {
          // no reason to double up
          return indexed;
        }
        if (airline.country === "UNITED STATES OF AMERICA") {
          // prefer US airline codes, per Michel
          // @ts-expect-error TS2532
          indexed.index[key].unshift(i);
        } else {
          // @ts-expect-error TS2532
          indexed.index[key].push(i);
        }
      } else {
        indexed.index[key] = [i];
      }
      return indexed;
    };

    // MCC
    const keyByMerchantCategoryCode = (airline: IAirline, indexed: IIndexedAirlines, i: number) => {
      const key = airline.mcc;
      if (!key) {
        return indexed;
      }
      if (indexed.mccIndex[key]) {
        // @ts-expect-error TS2532
        if (indexed.mccIndex[key].includes(i)) {
          // no reason to double up
          return indexed;
        }
      } else {
        indexed.mccIndex[key] = [i];
      }
      return indexed;
    };

    airlines.reduce((acc, airline, i) => {
      acc = keyByCarrierCode(airline, acc, i);
      acc = keyByCarrierPrefix(airline, acc, i);
      acc = keyByAccountCode(airline, acc, i);
      acc = keyByMerchantCategoryCode(airline, acc, i);
      return acc;
    }, indexed);
    return indexed;
  }
}
