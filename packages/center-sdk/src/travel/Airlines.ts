import _ from "lodash";

import indexedAirlines from "./indexed_airlines.json";

export type IIndexedAirlines = {
  airlines: IAirline[];
  index: Record<string, number[]>;
  mccIndex: Record<string, number[]>;
};

export type IAirline = {
  airlineName: string;
  country: string;
  accountCode?: string | null;
  carrierCode?: string | null;
  carrierPrefix?: string | null;
  dba?: string; // doing business as
  mcc?: string;
};

export class Airlines {
  private static airlines: IIndexedAirlines;

  public static normalizeCarrierCode<T extends string | null>(code: T): T {
    if (!code) {
      return code;
    }
    let normalized = code.toUpperCase();
    // Trailing * on carrierCode (aka "controlled duplicate" https://en.wikipedia.org/wiki/Airline_codes)
    // isn't in AC29 and should have been stripped out of our data file.
    if (normalized.endsWith("*")) {
      normalized = normalized.slice(0, -1);
    }
    // Normalizing airfare carrierCodes that have 00 prefix in case it makes them non-valid
    // Note: '0A*' and '001' are valid codes. Also ensures codes are uppercase.
    normalized = normalized.replace(/^00([a-zA-Z]+)$/, "$1");
    // Do a little jig to keep typescript generics happy
    return normalized as T;
  }

  /** Lazy load indexed_airlines.json to save memory in services that don't need this */
  private static getIndexedAirlines(): IIndexedAirlines {
    if (!Airlines.airlines) {
      Airlines.airlines = indexedAirlines;
      Airlines.airlines.airlines.forEach((airline) => {
        if (airline.carrierCode) {
          airline.carrierCode = Airlines.normalizeCarrierCode(airline.carrierCode);
        }
      });
    }
    return Airlines.airlines;
  }

  static getByCode(carrierOrPrefixCode: string): IAirline {
    const airlines = Airlines.getIndexedAirlines();

    // The index uses a normalized carrier code.
    const code = Airlines.normalizeCarrierCode(carrierOrPrefixCode);

    // Even though carrierCode is a key, data has duplicates.
    // See AirlineIndexer.ts for rules to how indexing works
    // carrierCode and prefixCode are non-overlapping, so use same index for both
    const indexes = airlines.index[code];
    if (!indexes) {
      throw new Error(`Unknown Carrier Code or Prefix: '${code}'`);
    }

    // Return the first value with an mcc. This catches some scenarios like PL and PL* that map
    // to airlines with and without mcc codes.
    for (const idx of indexes) {
      // @ts-expect-error TS2532
      if (!_.isEmpty(airlines.airlines[idx].mcc)) {
        // @ts-expect-error TS2322
        return airlines.airlines[idx];
      }
    }
    // Otherwise, fall back to just using the first
    // @ts-expect-error TS2538
    return airlines.airlines[indexes[0]];
  }

  static getAirlineByMerchantCategoryCode(merchantCategoryCode: string | number): IAirline {
    const airlines = Airlines.getIndexedAirlines();

    const mcc =
      typeof merchantCategoryCode === "number"
        ? merchantCategoryCode.toString()
        : merchantCategoryCode;
    const empty: IAirline = {
      airlineName: "",
      country: "",
      mcc,
    };

    // Return empty for the generic/misc "AIR CARRIERS" MCC
    if (mcc === "4511") {
      return empty;
    }

    const index = airlines.mccIndex[mcc]?.[0];
    return index && airlines.airlines[index] ? airlines.airlines[index]! : empty;
  }

  static getAirlineNameByCode(carrierCode: string): string {
    const airline = Airlines.getByCode(carrierCode);

    return airline.airlineName;
  }

  static getAll(): IAirline[] {
    return Airlines.getIndexedAirlines().airlines;
  }
}
