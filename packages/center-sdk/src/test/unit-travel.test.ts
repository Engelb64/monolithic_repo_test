import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  Airlines,
  AirlineServiceClassMapper,
  Airports,
  CarRentalClassMapper,
  FlightType,
  TravelDataUtils,
} from "../travel";
import * as rawAirlines from "../travel/indexed_airlines.json";

describe("Travel", () => {
  describe("Airlines", () => {
    // To whomever sees this test break: indexed_airlines.json contains sorted and manually-assigned
    // index values. If you change/reorder anything within it, you could break all of our airline
    // code matching.
    // TODO: Replace all of this in https://centerid.atlassian.net/browse/CV3-21542
    it("indexed_airlines.json has not changed", () => {
      expect(rawAirlines.airlines).to.have.lengthOf(1103);

      const hash = createHash("md5").update("../travel/indexed_airlines.json").digest("hex");
      expect(hash).to.equal("d675241dafef693901b040dce276483c");
    });

    it("should get and normalize airlines", () => {
      // Confirm the raw data still contains the asterisk
      const [rawAirlinesIndex] = rawAirlines.index["IX"];
      if (!rawAirlinesIndex) {
        throw "An expected value was not found";
      }
      const airIndiaCharters = rawAirlines.airlines[rawAirlinesIndex];
      if (!airIndiaCharters) {
        throw "An expected value was not found";
      }
      expect(airIndiaCharters.airlineName).to.equal("Air India Charters Limited");
      expect(airIndiaCharters.carrierCode, "raw carrierCode should have asterisk").to.equal("IX*");

      // This is a known example with carrier code "IX*" in the data file
      const airIndia = Airlines.getByCode("IX");

      expect(airIndia.airlineName).to.equal("Air India Charters Limited");
      expect(airIndia.carrierCode, "carrierCode should not have asterisk").to.equal("IX");
    });
  });

  describe("Airports", () => {
    it("airport codes in data file should be upper case", () => {
      const allCodes = Airports.getAllCodes();
      for (const code of allCodes) {
        expect(code, "airport code should be upper case").to.be.equal(code.toUpperCase());
      }
    });
    it("search sorts as expected", () => {
      // SeaTac airport includes a good select of exact-match, prefix matches, and internal matches
      const search = "sea";
      const ucSearch = search.toUpperCase();
      const results = Airports.search(search);
      expect(results.length).toBeGreaterThan(1);
      let codeIdx = -1;
      let prefixIdx = -1;
      let otherIdx = -1;
      for (let i = 0, l = results.length; i < l; i++) {
        const airport = results[i]!;
        if (airport.code === ucSearch) {
          expect(codeIdx, "should only have one exact match for code").toBeLessThan(0);
          codeIdx = i;
        } else if (
          airport.code.startsWith(ucSearch) ||
          airport.name.toUpperCase().startsWith(ucSearch)
        ) {
          // We want the last prefix match
          prefixIdx = i;
        } else if (
          airport.code.includes(ucSearch) ||
          airport.name.toUpperCase().includes(ucSearch)
        ) {
          // We want the first "includes" match
          if (otherIdx < 0) {
            otherIdx = i;
          }
        } else {
          expect(airport, "Bad data: invalid match returned").toBeUndefined();
        }
      }
      expect(codeIdx, "exact-match on code should be the first result").toBe(0);
      expect(prefixIdx, "prefix match should be after code match").toBeGreaterThan(0);
      expect(otherIdx, "lowest quality matches should start after prefix matches").toBe(
        prefixIdx + 1,
      );
    });
  });

  describe("TravelDataUtils", () => {
    it("should have a static class", () => {
      expect(TravelDataUtils).not.to.be.undefined;
    });

    it("should get airlines by carrier code", () => {
      const airline = TravelDataUtils.getAirlineByCode("AA");
      expect(airline).to.deep.equal({
        airlineName: "American Airlines Inc.",
        country: "UNITED STATES OF AMERICA",
        carrierCode: "AA",
        accountCode: "001",
        carrierPrefix: "001",
        mcc: "3001",
      });
    });

    it("should get airlines by carrier code with multiple possibilities", () => {
      const airline = TravelDataUtils.getAirlineByCode("PL");
      // This should be the one with MCC, not "Southern Air Charter Co., Limited"
      expect(airline).to.deep.equal({
        accountCode: null,
        airlineName: "AeroPeru",
        carrierCode: "PL",
        carrierPrefix: "PLI",
        country: "Peru",
        mcc: "3285",
      });
    });

    it("Get airline that has accountCode", () => {
      const airline = TravelDataUtils.getAirlineByCode("999");
      expect(airline).to.deep.equal({
        airlineName: "Air China",
        country: "People's Republic of China",
        carrierCode: "CA",
        accountCode: "999",
        carrierPrefix: null,
        mcc: "3261",
      });
    });

    it("should get airlines by prefix code", () => {
      const airline = TravelDataUtils.getAirlineByCode("001");
      expect(airline).to.deep.equal({
        airlineName: "American Airlines Inc.",
        country: "UNITED STATES OF AMERICA",
        carrierCode: "AA",
        accountCode: "001",
        carrierPrefix: "001",
        mcc: "3001",
      });
    });

    it("should get airline name by carrier code", () => {
      const airlineName = TravelDataUtils.getAirlineNameByCode("AA");
      expect(airlineName).to.deep.equal("American Airlines Inc.");
    });

    it("should get airline name by accountCode", () => {
      const airlineName = TravelDataUtils.getAirlineNameByCode("001");
      expect(airlineName).to.deep.equal("American Airlines Inc.");
    });

    it("should prefer US companies when conflict", () => {
      const airline = TravelDataUtils.getAirlineByCode("2I");
      expect(airline).to.deep.equal({
        airlineName: "21 Air LLC",
        country: "UNITED STATES OF AMERICA",
        carrierCode: "2I",
        accountCode: null,
        carrierPrefix: "681",
      });
    });

    it("should throw if cant find airline", () => {
      let airline;
      try {
        airline = TravelDataUtils.getAirlineByCode("ZZ");
      } catch (error) {
        expect(error).to.exist;
      }
      expect(airline).not.to.exist;
    });

    it("should throw if cant find airline to fine name", () => {
      let airlineName;
      try {
        airlineName = TravelDataUtils.getAirlineNameByCode("ZZ");
      } catch (error) {
        expect(error).to.exist;
      }
      expect(airlineName).not.to.exist;
    });

    it("should get airlines by merchant category code (MCC)", () => {
      let airline = TravelDataUtils.getAirlineNameByMerchantCategoryCode("3058");
      expect(airline).to.deep.equal({
        airlineName: "Delta",
        country: "UNITED STATES OF AMERICA",
        carrierCode: "DL",
        accountCode: "006",
        carrierPrefix: "006",
        mcc: "3058",
      });
      // can handle numbers too
      airline = TravelDataUtils.getAirlineNameByMerchantCategoryCode(3001);
      expect(airline).to.deep.equal({
        airlineName: "American Airlines Inc.",
        country: "UNITED STATES OF AMERICA",
        carrierCode: "AA",
        accountCode: "001",
        carrierPrefix: "001",
        mcc: "3001",
      });
      // Ensure that looking up by the "generic airline" MCC does not match a real airline
      airline = TravelDataUtils.getAirlineNameByMerchantCategoryCode(4511);
      expect(
        airline,
        "mcc 4511 for unclassified airline should not return a real airline",
      ).to.deep.equal({
        airlineName: "",
        country: "",
        mcc: "4511",
      });
    });
  });

  describe("CarRentalClassMapper", () => {
    const map: Record<string, string> = {
      C: "Compact",
      I: "Intermediate",
      S: "Standard",
      F: "Fullsize",
      L: "Luxury",
    };

    it("should get common car classes", () => {
      for (const key in map) {
        expect(CarRentalClassMapper.getCarClass(key)).to.be.equal(map[key]);
      }
    });

    it("should get class regardless of casing", () => {
      expect(CarRentalClassMapper.getCarClass("i")).to.be.equal(map["I"]);
    });

    it("should handle if passed more than category", () => {
      expect(CarRentalClassMapper.getCarClass("ICAR")).to.be.equal(map["I"]);
    });

    it("should handle if passed more than category regardless of casing", () => {
      expect(CarRentalClassMapper.getCarClass("icar")).to.be.equal(map["I"]);
    });

    it("should be able to provide additional details", () => {
      const details = CarRentalClassMapper.getRentalDetails("ICAR");
      expect(details.category).to.be.equal(map["I"]);
      expect(details.type).to.exist;
      expect(details.transAndDrive).to.exist;
      expect(details.fuelAndAC).to.exist;
    });

    it("should not fail if only looking up category when getting details", () => {
      const details = CarRentalClassMapper.getRentalDetails("I");
      expect(details.category).to.be.equal(map["I"]);
      expect(details.type).not.to.exist;
      expect(details.transAndDrive).not.to.exist;
      expect(details.fuelAndAC).not.to.exist;
    });

    it("should omit info on details it cannot resolve", () => {
      const details = CarRentalClassMapper.getRentalDetails("ICPR");
      expect(details.category).to.be.equal(map["I"]);
      expect(details.type).to.exist;
      expect(details.transAndDrive).not.to.exist;
      expect(details.fuelAndAC).to.exist;
    });

    it("should maintain N/A as N/A in getRentalDetails", () => {
      const details = CarRentalClassMapper.getRentalDetails("N/A");
      // N would usually be Mini Elite
      expect(details.category).not.to.be.equal("Mini Elite");
      expect(details.category).to.be.equal("N/A");
      // A in transAndDrive position would usually be Auto Unspecified Drive
      expect(details.transAndDrive).not.to.be.equal("Auto Unspecified Drive");
      expect(details.transAndDrive).not.to.exist;
    });

    it("should maintain N/A as N/A in getCarClass", () => {
      // N/A seen in sample data, account for it
      const cls = CarRentalClassMapper.getCarClass("N/A");
      expect(cls).not.to.be.equal("Mini Elite");
      expect(cls).to.be.equal("N/A");
    });

    it("should return N/A if given empty string", () => {
      const cls = CarRentalClassMapper.getCarClass("");
      expect(cls).to.be.equal("N/A");
    });

    it("should return national car type", () => {
      const carType = CarRentalClassMapper.getCarClassType("0022");
      expect(carType).to.be.equal("STANDARD");
    });

    it("should return MINIVAN if car type is MV", () => {
      const carType = CarRentalClassMapper.getCarClassType("MV");
      expect(carType).to.be.equal("MINIVAN");
    });

    it("should return PICKUP if car type is AQ", () => {
      const carType = CarRentalClassMapper.getCarClassType("AQ");
      expect(carType).to.be.equal("PICKUP");
    });

    it("should return MID_SIZE if car type is J", () => {
      const carType = CarRentalClassMapper.getCarClassType("J");
      expect(carType).to.be.equal("MID_SIZE");
    });

    it("should return MINI if car type is MAJJ", () => {
      const carType = CarRentalClassMapper.getCarClassType("MAJJ");
      expect(carType).to.be.equal("MINI");
    });

    it("should return OTHER if car type is N/A", () => {
      const carType = CarRentalClassMapper.getCarClassType("N/A");
      expect(carType).to.be.equal("OTHER");
    });

    it("should return OTHER car type if given empty string", () => {
      const carType = CarRentalClassMapper.getCarClassType("");
      expect(carType).to.be.equal("OTHER");
    });
  });

  describe("AirlineServiceClassMapper", () => {
    it("should always fallback to lowest common denominator set if it does not recognize airline code", () => {
      expect(
        AirlineServiceClassMapper.getCabinClassName("E", "NOT_VALID_AIRLINE_CODE"),
      ).to.be.equal("Premium Economy");
    });

    it("should handle lowercase input", () => {
      expect(AirlineServiceClassMapper.getCabinClassName("e", "AA")).to.be.equal("Premium Economy");
    });

    it("should not throw on bad input", () => {
      expect(AirlineServiceClassMapper.getCabinClassName("~", "AA")).to.be.equal("N/A");
    });

    it("should be able to be called without airport code, assuming will use lowest common denominator", () => {
      expect(AirlineServiceClassMapper.getCabinClassName("E")).to.be.equal("Premium Economy");
    });

    it("getClassLevel - should return level of airfare cabin class", () => {
      expect(AirlineServiceClassMapper.getClassLevel("First")).to.be.equal(4);
      expect(AirlineServiceClassMapper.getClassLevel("Business")).to.be.equal(3);
      expect(AirlineServiceClassMapper.getClassLevel("Premium Economy")).to.be.equal(2);
      expect(AirlineServiceClassMapper.getClassLevel("Economy")).to.be.equal(1);
      expect(AirlineServiceClassMapper.getClassLevel("Invalid Cabin Class")).to.be.equal(0);
    });

    it("getClassLevelBySpotnanaCabinClass - should return level of airfare by spotnana enum", () => {
      expect(AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass("FIRST")).to.be.equal(4);
      expect(AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass("BUSINESS")).to.be.equal(
        3,
      );
      expect(
        AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass("PREMIUM_ECONOMY"),
      ).to.be.equal(2);
      expect(AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass("ECONOMY")).to.be.equal(1);
      expect(
        AirlineServiceClassMapper.getClassLevelBySpotnanaCabinClass("UNKNOWN_CABIN"),
      ).to.be.equal(0);
    });

    it("getFlightType - should return flight type based on arrival/departure country", () => {
      expect(AirlineServiceClassMapper.getFlightType("", "")).to.be.equal(FlightType.unknown);
      expect(AirlineServiceClassMapper.getFlightType("Country 1", "")).to.be.equal(
        FlightType.unknown,
      );
      expect(AirlineServiceClassMapper.getFlightType("", "Country 2")).to.be.equal(
        FlightType.unknown,
      );
      expect(AirlineServiceClassMapper.getFlightType("Country 1", "Country 2")).to.be.equal(
        FlightType.international,
      );
      expect(AirlineServiceClassMapper.getFlightType("Country", "Country")).to.be.equal(
        FlightType.domestic,
      );
    });

    it("getIsOvernightFlight - should recognize whether the flight is over night", () => {
      const departureOne = "2023-07-29 18:00";
      const arrivalOne = "2023-07-30 05:20";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureOne, arrivalOne)).to.be.false;

      const departureTwo = "2023-07-29 18:25";
      const arrivalTwo = "2023-07-30 08:13";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureTwo, arrivalTwo)).to.be.true;

      const departureThree = "2023-07-30 05:30";
      const arrivalThree = "2023-07-30 08:13";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureThree, arrivalThree)).to.be
        .false;

      const departureFour = " 05:30";
      const arrivalFour = "2023-07-30 08:13";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureFour, arrivalFour)).to.be
        .false;

      const departureFive = "2023-07-30 05:30";
      const arrivalFive = "invalid";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureFive, arrivalFive)).to.be
        .false;

      const departureSix = "2023-07-29";
      const arrivalSix = "2023-07-30 08:13";
      expect(AirlineServiceClassMapper.getIsOvernightFlight(departureSix, arrivalSix)).to.be.false;
    });

    it("getBookingWindow - should return booking window", () => {
      const departure = "2023-07-29";
      const created = "2023-07-20T14:31:33.000Z";
      expect(AirlineServiceClassMapper.getBookingWindow(departure, created)).to.be.equal(9);

      const departureInvalid = "invalid date";
      const createdValid = "2023-07-20T14:31:33.000Z";
      expect(
        AirlineServiceClassMapper.getBookingWindow(departureInvalid, createdValid),
      ).to.be.equal(null);
    });
  });
});
