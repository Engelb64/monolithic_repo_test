import { describe, expect, it } from "vitest";

import { ReceiptTypes } from "@core/center-sdk";
import { chevronFuelItems, expediaItems, homeDepotItems, uspsItems } from "@core/fake-data";
import { multiFuelItemsInvalid, multiFuelItemsValid } from "@core/fake-data/src/ReceiptMocks";

import {
  hasDisallowedMerchant,
  hasGoodEnoughDescriptions,
  isValidFuelDescription,
} from "../preprocessor/helpers";

describe("PreprocessorService", () => {
  it("run ", () => {
    expect(isValidFuelDescription("UNL REG 86/87 OC")).toEqual(true);
    expect(isValidFuelDescription("DS LS")).toEqual(true);
    expect(isValidFuelDescription("D2 ULS DY NT")).toEqual(true);
    expect(isValidFuelDescription("UNL MID-88/89OC")).toEqual(true);
    expect(isValidFuelDescription("LIQ PROPANE GAS")).toEqual(true);
    expect(isValidFuelDescription(" ETUNLREG-86/87OC")).toEqual(true);
    expect(isValidFuelDescription("")).toEqual(false);
    expect(isValidFuelDescription("SALES TAX")).toEqual(false);
    expect(isValidFuelDescription("MISC OTHER")).toEqual(false);
    expect(isValidFuelDescription("OTHER MISCELLANEOUS TRANS")).toEqual(false);
  });

  it("hasGoodEnoughDescriptions", () => {
    const generalDescriptionQualityMatrix = [
      {
        items: homeDepotItems,
        isGoodEnough: true, // has valid desc
      },
      {
        items: expediaItems,
        isGoodEnough: false, // no valid description
      },
      {
        items: uspsItems,
        isGoodEnough: true, // has 1 invalid desc, but also has 1 valid one
      },
    ];

    generalDescriptionQualityMatrix.forEach((data) => {
      expect(hasGoodEnoughDescriptions(data.items, ReceiptTypes.GENERAL)).toEqual(
        data.isGoodEnough,
      );
    });

    const fuelDescriptionQualityMatrix = [
      {
        items: chevronFuelItems, // has 1 valid desc
        isGoodEnough: true,
      },
      {
        items: expediaItems,
        isGoodEnough: false, // no valid description
      },
      {
        items: uspsItems,
        isGoodEnough: false, // no valid fuel description
      },
      {
        items: multiFuelItemsValid,
        isGoodEnough: true,
      },
      {
        items: multiFuelItemsInvalid,
        isGoodEnough: false,
      },
    ];

    fuelDescriptionQualityMatrix.forEach((data) => {
      expect(hasGoodEnoughDescriptions(data.items, ReceiptTypes.FUEL)).toEqual(data.isGoodEnough);
    });
  });

  it("hasDisallowedMerchant", () => {
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "4722",
          name: "Spotnana",
          rawName: "SPOTNANA*9057471729504 877-903-0071  WA",
        },
        true,
      ),
    ).toEqual(true);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "4722",
          name: "Spotnana Trip Fee",
          rawName: "SPOTNANA F*9057471729504",
        },
        true,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "4121",
          name: "Uber",
          rawName: "UBER   * PENDING       SAN FRANCISCO",
        },
        false,
      ),
    ).toEqual(true);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "3058",
          name: "Delta",
          rawName: "DELTA AIR LI DL OEVPDF TULSA",
        },
        true,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "4121",
          name: "Lyft",
          rawName: "LYFT   *TEMP AUTH HOLD",
        },
        false,
      ),
    ).toEqual(true);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "3504",
          name: "Hilton",
          rawName: "HILTON ATLANTA",
        },
        false,
      ),
    ).toEqual(true);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5734",
          name: "Slack",
          rawName: "Slack Slack",
        },
        false,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5742",
          name: "Mario's Pizza",
          rawName: "Mario's Pizza ATLANTA",
        },
        false,
      ),
    ).toEqual(true);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5734",
          name: "CLAUDE.AI SUBSCRIPTION",
          rawName: "CLAUDE.AI SUBSCRIPTION SAN FRANCISCO CA",
        },
        false,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5111",
          name: "Staples.com",
          rawName: "STAPLES.COM            PUTNAM        CT",
        },
        false,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5200",
          name: "Lowe's",
          rawName: "LOWE'S #1591           PICO RIVERA   CA",
        },
        false,
      ),
    ).toEqual(false);
    expect(
      hasDisallowedMerchant(
        {
          categoryCode: "5200",
          name: "THE HOME DEPOT 1380",
          rawName: "THE HOME DEPOT 1380    MARTINEZ      CA",
        },
        false,
      ),
    ).toEqual(false);
  });
});
