import { isNil } from "lodash";

import { getCarClassName, getCarClassType } from "./carClassHelpers/carClassHelper";

export type IACRISSDetails = {
  category?: string;
  fuelAndAC?: string;
  transAndDrive?: string;
  type?: string;
};

export type ICarClassOptions = {
  code: string;
  name: string;
};

export default class CarRentalClassMapper {
  // Amadeus, Sabre, and others use industry standard ACRISS codes
  // https://www.acriss.org/car-codes/
  // Capturing that information here
  public static matrixACRISS: Record<string, Record<string, string>> = {
    category: {
      M: "Mini",
      N: "Mini Elite",
      E: "Economy",
      H: "Economy Elite",
      C: "Compact",
      D: "Compact Elite",
      I: "Intermediate",
      J: "Intermediate Elite",
      S: "Standard",
      R: "Standard Elite",
      F: "Fullsize",
      G: "Fullsize Elite",
      P: "Premium",
      U: "Premium Elite",
      L: "Luxury",
      W: "Luxury Elite",
      O: "Oversize",
      X: "Special",
    },
    type: {
      B: "2-3 Door",
      C: "2/4 Door",
      D: "4-5 door",
      W: "Wagon/Estate",
      V: "Passenger Van",
      L: "Limousine/Sedan",
      S: "Sport",
      T: "Convertible",
      F: "SUV",
      J: "Open Air All Terrain",
      X: "Special",
      P: "Pickup 2 door",
      Q: "Pickup 4 door",
      Z: "Special Offer Car",
      E: "Coupe",
      M: "Monospace",
      R: "Recreational Vehicle",
      H: "Motor Home",
      Y: "2 Wheel Vehicle",
      N: "Roadster",
      G: "Crossover",
      K: "Commercial Van/Truck",
    },
    transAndDrive: {
      M: "Manual Unspecified Drive",
      N: "Manual 4WD",
      C: "Manual AWD",
      A: "Auto Unspecified Drive",
      B: "Auto 4WD",
      D: "Auto AWD",
    },
    fuelAndAC: {
      R: "Unspecified Fuel/Power With Air",
      N: "Unspecified Fuel/Power Without Air",
      D: "Diesel Air",
      Q: "Diesel No Air",
      H: "Hybrid Air",
      I: "Hybrid Plug in Air",
      E: "Electric (Distance < 250mi/400km) Air",
      C: "Electric Plus (Distance ≥ 250mi/400km) Air",
      L: "LPG/Compressed Gas Air",
      S: "LPG/Compressed Gas No Air",
      A: "Hydrogen Air",
      B: "Hydrogen No Air",
      M: "Multi fuel/power Air",
      F: "Multi fuel/power No Air",
      V: "Gas Air",
      Z: "Gas No Air",
      U: "Ethanol Air",
      X: "Ethanol No Air",
    },
    // These options are needed to expand the list coming to the WEB (so that the user has more choice).
    additionalOptions: {
      SF: "Standard SUV",
      PF: "Premium SUV",
      LF: "Luxury SUV",
      SV: "Standard VAN",
      PV: "Premium VAN",
      LV: "Luxury VAN",
      MV: "Minivan",
      SP: "Pickup",
      SS: "Sports",
      SR: "Recreational vehicle",
    },
  };

  /**
   * National Language Acceptable per COMDATA docs.
   * 0001-Mini 0002-Subcompact 0003-Economy 0004-Compact 0005-Midsize 0006-Intermediate
   * 0007-Standard 0008-Full size 0009-Luxury 0010-Premium 0011-Minivan 0012-12 passenger van
   * 0013-Moving van 0014-15 passenger van 0015-Cargo van 0016-12 foot truck 0017-20 foot truck
   * 0018-24 foot truck
   * 0019-26 foot truck 0020-Moped 0021-Stretch 0022-Regular 0023-Unique 0024-Exotic
   * 0025-Small/medium truck 0026-Large truck 0027-Small SUV 0028-Medium SUV 0029-Large
   * SUV 0030-Exotic SUV 9999-Miscellaneous
   */
  public static matrixNational: Record<string, string> = {
    "0001": "Mini",
    "0002": "Subcompact",
    "0003": "Economy",
    "0004": "Compact",
    "0005": "Midsize",
    "0006": "Intermediate",
    "0007": "Standard",
    "0008": "Full size",
    "0009": "Luxury",
    "0010": "Premium",
    "0011": "Minivan",
    "0012": "12 passenger van",
    "0013": "Moving van",
    "0014": "15 passenger van",
    "0015": "Cargo van",
    "0016": "12 foot truck",
    "0017": "20 foot truck",
    "0018": "24 foot truck",
    "0019": "26 foot truck",
    "0020": "Moped",
    "0021": "Stretch",
    "0022": "Regular",
    "0023": "Unique",
    "0024": "Exotic",
    "0025": "Small/medium truck",
    "0026": "Large truck",
    "0027": "Small SUV",
    "0028": "Medium SUV",
    "0029": "Large SUV",
    "0030": "Exotic SUV",
    "9999": "Miscellaneous",
  };

  static getCarClassesList(): ICarClassOptions[] {
    const carClasses: ICarClassOptions[] = [];
    Object.keys({
      ...CarRentalClassMapper.matrixACRISS.category,
      ...CarRentalClassMapper.matrixACRISS.additionalOptions,
    }).forEach((code) =>
      carClasses.push({
        code,
        // @ts-expect-error TS2322
        name:
          // @ts-expect-error TS18048
          CarRentalClassMapper.matrixACRISS.category[code] ||
          // @ts-expect-error TS18048
          CarRentalClassMapper.matrixACRISS.additionalOptions[code],
      }),
    );
    return carClasses;
  }

  static isNational(code: string): boolean {
    return !!CarRentalClassMapper.matrixNational[code];
  }

  static isNA(code: string | null | undefined): boolean {
    if (isNil(code) || code.toLocaleLowerCase() === "n/a") {
      return true;
    }
    return false;
  }

  static getCarClass(code: string | null | undefined): string {
    if (CarRentalClassMapper.isNA(code) || isNil(code)) {
      return "N/A";
    }
    const carClass = getCarClassName(code);
    return carClass ?? "N/A";
  }

  static getCarClassType(code: string): string {
    if (CarRentalClassMapper.isNA(code)) {
      return "OTHER";
    }
    const carType = getCarClassType(code);
    return carType ?? "OTHER";
  }

  static getRentalDetails(code: string): IACRISSDetails {
    if (!code || CarRentalClassMapper.isNA(code)) {
      return {
        category: "N/A",
      };
    }

    if (CarRentalClassMapper.isNational(code)) {
      // national format doesn't provide addtional details
      return {
        category: CarRentalClassMapper.matrixNational[code],
      };
    }
    // ICAR => [categoryCode='I', typeCode='C', transAndDriveCode='A', fuelAndACCode='R']
    const [categoryCode, typeCode, transAndDriveCode, fuelAndACCode] = [...code.toUpperCase()];

    const { category, type, transAndDrive, fuelAndAC } = CarRentalClassMapper.matrixACRISS;

    return {
      // @ts-expect-error TS18048
      category: category[categoryCode] || "N/A",
      // @ts-expect-error TS18048
      type: type[typeCode],
      // @ts-expect-error TS18048
      transAndDrive: transAndDrive[transAndDriveCode],
      // @ts-expect-error TS18048
      fuelAndAC: fuelAndAC[fuelAndACCode],
    };
  }
}
