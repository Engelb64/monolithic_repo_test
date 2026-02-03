import fs from "fs";
import Fuse from "fuse.js";

import airlineList from "../indexed_airlines.json";
import MCCList from "../MerchantCategoryCode";

/* Notes: Current implementation results in matches: 126, noMatch: 57;
With >10 false negatives, and some 30~ false positives
Some of the false positive results are airlines that have ceased operations
*/
const THRESHOLD = 0.4;
const cleanUpTable = {
  // False Negatives -- airline exists in indexed_airlines.json, but did not match with the current implementation
  "KOREAN AIRLINES": "KE",
  "BRAATHENS S.A.F.E. (": "TF",
  "AIR PANAMA INTERNATI": "7P",
  // False Positives - a match was found but it's not the "right" one
  AEROFLOT: "SU",
  "EMIRATES AIRLINES": "EK",
  "OLYMPIC AIRWAYS": "OA",
  "GOL AIRLINES GOL": "G3",
  "TACA INTERNATIONAL": "TA",
  "GOL AIRLINES GOL": "G3",
  "TAM AIRLINES TAM": "JJ",
  "AIR LANKA": "UL",
  "VIRGIN AIR": "",
  "AIR ASTANA": "KC",
  "INDIAN AIRLINES": "AI",
  "COMMAND AIRWAYS": "MC", // maybe
  "AIR CARRIERS": "20", // maybe
  "VIRGIN AIR": "VA", // not really sure;
  "CANADIAN AIRLINES": "RV",
  "AIR ARABIA AIRLINE": "3L",
  "ROYAL DUTCH AIRLINES": "KL", // merchant name is very different
  "LAN AIRLINES": "LA", // very different
  "TAN AIRLINES": "JJ",
  TRANSAERO: "KO",
  LIAT: "",
  "VLM AIRLINES ": "",
  // The following merchants are out of business:
  "ADRIA AIRWAYS": "",
  "AERO PERU": "",
  "AIR BERLIN": "",
  "AIR INTER": "",
  "AIR JAMAICA": "",
  "AIR LITTORAL": "",
  "AIR ZAIRE": "",
  "AIRTRAN AIRWAYS": "",
  "ALM ANTILEAN AIRLINE": "",
  "ANSETT AIRLINES": "",
  "DBA AIRLINES": "",
  "GUYANA AIRWAYS": "",
  "HAVASU AIRLINES": "",
  "ISLAND AIRLINES": "",
  "MIDWEST EXPRESS AIRL": "",
  "NATION AIR": "",
  "NIGERIA AIRWAYS": "",
  "NORTHWEST AIRLINES": "",
  "TRANSPORTES AEROS MI": "",
  "VANGUARD AIRLINES": "",
};

(async () => {
  const summary = { matches: 0, noMatch: 0 };
  const result = [["Merchant Name", "isMatched", "Results..."]];
  try {
    const newIndexedAirlinesWithMCC = Object.assign({}, airlineList);
    const noMatches = [];
    const options = {
      // isCaseSensitive: false,
      includeScore: true,
      shouldSort: true,
      includeMatches: false,
      // findAllMatches: false,
      minMatchCharLength: 4,
      location: 0,
      threshold: THRESHOLD,
      distance: 1,
      useExtendedSearch: false,
      // ignoreLocation: false,
      // ignoreFieldNorm: false,
      // fieldNormWeight: 1,
      keys: ["dba", "airlineName"],
    };
    const searchableList = airlineList.airlines;
    const fuse = new Fuse(searchableList, options);

    for (const line of MCCList.airlineMCCs) {
      const pattern = line[1].split("-")[0];
      let mccMatchResult = [];

      const data = fuse.search(pattern);
      // console.log(data[0]?.score, data[0]?.item?.score < 0.3,`

      // `)
      // we only take the first result
      let match = data[0]?.score < THRESHOLD ? data[0]?.item?.carrierCode : null;
      if (match) match = match.replace("*", ""); // remove * that AITA added
      const shouldBeCleanedUp = typeof cleanUpTable[pattern] === "string"; // considers empty ""
      const knownIndex = airlineList.index[match];

      if (match) {
        if (knownIndex && knownIndex[0]) {
          // insert MCC to airline object
          newIndexedAirlinesWithMCC.airlines[knownIndex[0]].mcc = line[0];
          summary.matches += 1;
          const otherResults = data
            .slice(0, 4)
            .map((d) => `${d.item.airlineName} - ${JSON.stringify(d.score).slice(0, 5)}`);
          mccMatchResult.push(pattern, true, otherResults);
        }
      } else {
        const possibleMatches = data.map((hit) => {
          return [`${hit.item.airlineName}/${hit.item.carrierCode}/${hit.score}`];
        });
        noMatches.push([line[0], line[1], ...possibleMatches]);
        const otherResults = data
          .slice(0, 4)
          .map((d) => `${d.item.airlineName} -  ${JSON.stringify(d.score).slice(0, 5)}`);
        mccMatchResult.push(pattern, false, otherResults);

        summary.noMatch += 1;
      }

      if (shouldBeCleanedUp) {
        // Find the right airline if it exists in shouldBeCleanedUp
        const susCarrierCode = cleanUpTable[pattern];
        let susAirlineIndex = airlineList.index[susCarrierCode];
        const susAirline = newIndexedAirlinesWithMCC.airlines[susAirlineIndex];
        if (susAirlineIndex && susAirlineIndex.length > 1) {
          susAirlineIndex = airlineList.index[susCarrierCode][0];
        }
        if (susCarrierCode && susAirline) {
          mccMatchResult = [pattern, "cleanedUP", susAirline.airlineName];
          console.log(susCarrierCode && susAirline);
          susAirline.mcc = line[0];
          // overwrite log
        }
        // else {
        // 	// scrub MCC
        // 	delete susAirline.mcc;
        // }
        // TODO Scrub bad data
      }

      result.push(mccMatchResult);
    }
    console.log("Outputting files...");
    await fs.writeFile(
      "indexed_airlines.json",
      JSON.stringify(newIndexedAirlinesWithMCC, null, "\t"),
      (err) => {
        if (err) throw err;
      },
    );

    console.log("Creating a report of airlines without MCC");
    const noMCCs = [];
    // add headers
    noMCCs.push(Object.keys(newIndexedAirlinesWithMCC.airlines[0]));
    newIndexedAirlinesWithMCC.airlines.forEach((e) => {
      if (!e.mcc) {
        noMCCs.push(Object.values(e));
      }
    });
    var csv = noMCCs
      .map(function (d) {
        return JSON.stringify(d);
      })
      .join("\n")
      .replace(/(^\[)|(\]$)/gm, "");
    await fs.writeFile("airlinesNoMCCReport.csv", csv, (err) => {
      if (err) throw err;
    });

    var csv2 = noMatches
      .map(function (d) {
        return JSON.stringify(d);
      })
      .join("\n")
      .replace(/(^\[)|(\]$)/gm, "");
    await fs.writeFile("mccWithNoAirlineMatches.csv", csv2, (err) => {
      if (err) throw err;
    });

    var csv3 = result
      .map(function (d) {
        return JSON.stringify(d);
      })
      .join("\n")
      .replace(/(^\[)|(\]$)/gm, "");
    await fs.writeFile("airlineMCCMappingResult.csv", csv3, (err) => {
      if (err) throw err;
    });
    console.log(summary);
  } catch (err) {
    console.log("Error!");
    console.log();
    console.log(err);
    console.log();
  }
})();
