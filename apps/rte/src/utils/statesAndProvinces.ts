import statesAndProvinces from "./statesAndProvinces.json";

export const statesAndProvincesList = [
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "DC",
  "FL",
  "GA",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY",
  "AB",
  "BC",
  "MB",
  "NB",
  "NL",
  "NS",
  "NT",
  "NU",
  "ON",
  "PE",
  "QC",
  "SK",
  "YT",
] as const;
export type StatesAndProvincesEnum = typeof statesAndProvincesList;

export class StatesAndProvinces {
  public static getAllByCountryISOAlpha3Code(
    countryISOAlpha3Code: string,
  ): { label: string; value: StatesAndProvincesEnum }[] {
    return statesAndProvinces[countryISOAlpha3Code];
  }

  public static getLongFormToCode(
    countryISOAlpha3Code: string,
    longFormName: string,
  ): StatesAndProvincesEnum | "" {
    const isSupported = this.isValidCountry(countryISOAlpha3Code);
    if (!isSupported) {
      return "";
    }
    const states = statesAndProvinces[countryISOAlpha3Code];
    return (
      states.find((state) => state.name.toLowerCase() === longFormName.toLowerCase())?.code ?? ""
    );
  }

  public static getAllCodes(): string[] {
    const countries = Object.keys(statesAndProvinces);
    return countries.reduce((acc: string[], country) => {
      acc.push(...statesAndProvinces[country].map((state) => state.code));
      return acc;
    }, []);
  }

  public static isValidCountry(code: string): boolean {
    return code in statesAndProvinces;
  }
}
