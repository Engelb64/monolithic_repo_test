import { writeFileSync } from "fs";
import path from "path";
import { promisify } from "util";
import parse from "csv-parse";
import { decode, encode } from "iconv-lite";

import type { TRawAirport } from "@core/center-sdk/src/travel/Airports";
import { createAxios } from "@core/common";

const parser = promisify(parse);

const downloadCSVData = async () => {
  // This file is referenced at https://ourairports.com/data/ so
  // you may need to update the URL if the source page ever changes.
  const response = await createAxios().get(
    "https://davidmegginson.github.io/ourairports-data/airports.csv",
  );
  if (response.status != 200 || response.headers["content-type"] !== "text/csv; charset=utf-8") {
    console.error("Invalid response trying to download CSV:", {
      status: response.status,
      statusText: response.statusText,
    });
  }
  return response.data;
};

const extractAirportsFromCSV = (records: Record<string, string>[]): TRawAirport[] => {
  // Record types that we don't want to include
  const excludedTypes = new Set(["heliport", "closed", "seaplane_base"]);

  const airports: Record<string, TRawAirport> = {};
  for (const row of records) {
    if (!row?.type || excludedTypes.has(row.type)) {
      continue;
    }

    // Skip airports without an IATA code
    if (!row.iata_code || row.iata_code === "no") {
      continue;
    }

    for (const requiredField of ["iata_code", "iso_country", "name"]) {
      if (!row[requiredField]) {
        const errorString = `Malformed row missing ${requiredField}`;
        console.error(errorString, row);
        // eslint-disable-next-line unicorn/no-process-exit
        process.exit(1);
      }
    }

    const code = row.iata_code.toUpperCase();
    const isoCountry = row.iso_country!.toUpperCase();

    const airport: TRawAirport = {
      iata_code: code,
      iso_country: isoCountry,
      name: row.name!,
      municipality: row.municipality || undefined,
      // Other properties are also available, should we need them in the future:
      // continent: row.continent,
      // elevation_ft: row.elevation_ft,
      // gps_code: row.gps_code,
      // home_link: row.home_link,
      // icao_code: row.icao_code,
      // id: row.id,
      // ident: row.ident,
      // iso_region: row.iso_region,
      // keywords: row.keywords,
      // latitude_deg: row.latitude_deg,
      // local_code: row.local_code,
      // longitude_deg: row.longitude_deg,
      // municipality: row.municipality,
      // scheduled_service: row.scheduled_service,
      // type: row.type,
      // wikipedia_link: row.wikipedia_link,
    };

    if (!airports[code]) {
      airports[code] = airport;
    } else if (isoCountry && isoCountry === "US") {
      // Override an existing entry if this new airport is in the US.
      // This attempts to account for a handful of international airports that have the same IATA code as US airports.
      console.log(`Airport with duplicate IATA Code: ${code}`, {
        original: airports[code],
        override: airport,
      });
      airports[code] = airport;
    }
  }

  return Object.values(airports).sort((a, b) => {
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
};

const main = async function () {
  const csvData = await downloadCSVData();

  // parse the CSV data into an array of objects
  const records = await parser(
    // @ts-expect-error TS2554
    encode(decode(Buffer.from(csvData), "utf8", { stripBOM: true }), "utf8"),
    {
      columns: true,
      trim: true,
      skip_empty_lines: true,
    },
  );

  const airports = extractAirportsFromCSV(records);

  // TODO: Fix this. It should be airportDataFile from @core/center-sdk/src/travel/Airports
  //       but ts-node only ever sees it as `undefined` due to some sort of module error.
  const airportDataFile = path.resolve(
    __dirname,
    "../../../packages/center-sdk/src/travel/airports.json",
  );

  writeFileSync(airportDataFile, JSON.stringify(airports, null, 2) + "\n");

  console.log(`Wrote ${airports.length} airports to ${airportDataFile}`);
};

if (require.main === module) {
  void main();
}
