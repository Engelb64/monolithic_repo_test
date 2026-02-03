import rawAirports from "./airports.json";
import { Countries } from "./Countries";

/**
 * This is supposed to be exported for use by scripts/travel/update-airports/
 * but ts-node and tsx only ever see it as `undefined`.
 *
 * Also, see the note about esbuild and lazy loading below.
 */
// const airportDataFile = path.resolve(__dirname, "airports.json");

/**
 * Normalized airport record.
 */
export type IAirport = {
  code: string;
  countryName: string;
  iso_country: string;
  name: string;
  municipality?: string;
};

/**
 * Map of IAirport, with the key being the airport's IATA code
 */
type TAirportsMap = Record<string, IAirport>;

/**
 * The properties used in the JSON data file.
 * Exported for use by scripts/travel/update-airports/
 */
export type TRawAirport = {
  iata_code: string;
  iso_country: string;
  name: string;
  municipality?: string;
};

export class Airports {
  private static airports: TAirportsMap;

  /**
   * Lazy load airportData.json to save memory in services that don't need this.
   * Also ensures that the airport code and countryName are available in each IAirport instance.
   */
  private static getAirportsMap(): TAirportsMap {
    if (!Airports.airports) {
      Airports.airports = {};

      // TODO: actually lazy load. Figure out how to prevent esbuild from excluding this file if we don't use `import`
      // const rawAirports = JSON.parse(readFileSync(airportDataFile, "utf8")) as TRawAirport[];

      const countryNames = Countries.getAllNamesByIsoCode();
      for (const airport of rawAirports) {
        if (!airport.iata_code || !airport.name) {
          continue;
        }

        const isoCountry = airport.iso_country.toUpperCase();
        const code = airport.iata_code.toUpperCase();

        Airports.airports[code] = {
          code,
          countryName: countryNames[isoCountry] ?? "",
          iso_country: isoCountry,
          municipality: airport.municipality,
          name: airport.name,
        };
      }
    }
    return Airports.airports;
  }

  /**
   * Performs a simple "contains" search for either the airport code or name.
   * Results are sorted by exact match on the code, followed by prefix matches,
   * and finally by internal substring matches.
   */
  static search(searchString: string): IAirport[] {
    const ucSearchString = searchString.toUpperCase();
    const airportsMap = Airports.getAirportsMap();
    const codeMatches: IAirport[] = [];
    const prefixMatches: IAirport[] = [];
    const otherMatches: IAirport[] = [];
    for (const airport of Object.values(airportsMap)) {
      if (airport.code == ucSearchString) {
        codeMatches.push(airport);
        continue;
      }
      let foundIndex = airport.code.indexOf(ucSearchString);
      if (foundIndex === 0) {
        prefixMatches.push(airport);
        continue;
      } else if (foundIndex > 0) {
        otherMatches.push(airport);
        continue;
      }
      // Convert name to upper case for case-insensitive matching against the search string
      foundIndex = airport.name.toUpperCase().indexOf(ucSearchString);
      if (foundIndex === 0) {
        prefixMatches.push(airport);
        continue;
      } else if (foundIndex > 0) {
        otherMatches.push(airport);
        continue;
      }
    }
    return [...codeMatches, ...prefixMatches, ...otherMatches];
  }

  static getByCode(airportCode: string): IAirport | undefined {
    const airportsByCode = Airports.getAirportsMap();
    return airportsByCode[airportCode.toUpperCase()];
  }

  static getAllCodes(): string[] {
    return Object.keys(Airports.getAirportsMap());
  }

  static getAll(): IAirport[] {
    return Object.values(Airports.getAirportsMap());
  }
}
