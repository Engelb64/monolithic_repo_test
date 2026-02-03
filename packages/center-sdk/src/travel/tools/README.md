# AirlineIndexer.ts:

This script creates an index of carrier code to the airline object.
Run with ``tsc AirlineIndexer.ts && node AirlineIndexer.js`.
A new file will be created in this folder, but you must copy it to the parent folder `src/travel/`

# AirlineDBAName:

This script extracts the "doing as business" alias of some airlines, which is helpful for MCC matching.
Run with `tsc AirlineDBAName.ts && node AirlineDBAName.js`

# MCC - Airline Matcher:

The following step produces the current `indexed_airlines.json`, in which it will try to find the MCC using fuzzy search using Fuse.js
(see https://fusejs.io/)

It goes through the existing airline MerchantCategoryCode, then using the merchant name, searches for possible matches in indexed_airlines.json.

## Steps

1. Run `AirlineIndexer.ts` to output the current `indexed_airlines.json`
2. In `service-exports/src/travel`, run `tsc MerchantCategoryCode.ts` so it compiles to a .js file, which is needed for step #3
3. Run `node AirlineMCCMapper.js` which injects the merchant category code (MCC) to `indexed_airlines.json`.

# `AirlineMCCMapper.js`

This outputs 3 files:

1. airlinesNoMCCReport.csv
2. mccWithNoAirlineMatches.csv
3. indexed_airlines.json - which should be copied on the parent folder (service-exports/src/travel)
