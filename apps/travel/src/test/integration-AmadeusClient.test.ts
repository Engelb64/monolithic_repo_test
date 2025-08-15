import _ from "lodash";
import { DateTime } from "luxon";
import { describe, it } from "vitest";

import type { ILevel2Flight } from "@core/center-sdk";
import { Mocks } from "@core/test-utils";

import AmadeusClient from "../AmadeusClient";
import type { IAmadeusCredentials } from "../interfaces/IAmadeus";
import OpenAPI from "../swagger.json";

const ctx = Mocks.getMockContext({
  service: "travel-test",
  params: { IsIntegrationTest: true, OpenAPI },
});
_.set(ctx, "config.region", "us-west-2");

ctx.env = "test";
ctx.params!.IsIntegrationTest = true;
ctx.params!.AmadeusClient = AmadeusClient;

async function getAmadeusCredentials(): Promise<IAmadeusCredentials> {
  // TRAV-1564: Amadeus' test environment has been unstable, so let's just use
  // the production API and not let *their* downtime impact our test results.
  return await AmadeusClient.getCredentials(ctx, true);
}

/**
 * Mocks enough of an ILevel2Flight to exercise the Amadeus API.
 */
function getMockFlightLeg(leg: {
  carrierCode?: string;
  departureTime?: string;
  flightNumber?: string;
  travelDate?: string;
}): ILevel2Flight {
  return {
    destinationAirportCode: "BUF",
    fare: 0,
    originAirportCode: "AUS",
    travelDate: leg.travelDate,
    carrierCode: leg.carrierCode,
    fee: 0,
    fareBasisCode: "V8AHZNN1/ALVI",
    stopOverCode: "O",
    serviceClassCode: "C",
    flightNumber: leg.flightNumber,
    arrivalTime: "01:00",
    departureTime: leg.departureTime,
  };
}

describe("AmadeusClient", { retry: 2 }, () => {
  it("should exist", ({ expect }) => {
    expect(AmadeusClient).to.exist;
  });

  it("should be able to get a secret", async ({ expect }) => {
    const creds = await getAmadeusCredentials();
    expect(creds).to.exist;
  });

  it("should expose key to look up secret, in case caller needs permissions", ({ expect }) => {
    expect(AmadeusClient.SECRETS_KEY).to.exist;
    expect(AmadeusClient.SECRETS_KEY.startsWith("amadeus.client")).to.be.true;
  });
  // TODO figure out a good way to test flighLookup... needs to be in future, so...

  // TEST some other functionality
  it("should be able to lookup airlines", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    const data = await client.lookupAirline("AA");
    expect(data).to.exist;
    expect(data).to.be.an("array").of.length(1);

    // @ts-expect-error TS2532
    expect(data[0].commonName).to.equal("AMERICAN AIRLINES");
  });

  it("should be able to lookup airlines", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    const data = await client.lookupAirline(["AA", "UA"]);
    expect(data).to.exist;
    expect(data).to.be.an("array").of.length(2);

    // @ts-expect-error TS2532
    expect(data[0].commonName).to.equal("AMERICAN AIRLINES");
    // @ts-expect-error TS2532
    expect(data[1].commonName).to.equal("UNITED AIRLINES");
  });

  it("should return and empty set if cannot find airline", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    const data = await client.lookupAirline("42");
    expect(data).to.exist;
    expect(data).to.be.an("array").of.length(0);
  });

  it("should lookup airports", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    const data = await client.lookupAirport("sea");
    expect(data).to.exist;
    expect(data.name).to.equal("SEATTLE TACOMA INTL");
  });

  it("should throw if no matching airport", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    expect(async () => await client.lookupAirport("sss")).to.throw;
  });

  it("should lookup flight info (direct access)", async ({ expect }) => {
    const client = new AmadeusClient(await getAmadeusCredentials());
    // We only need one check to succeed but flights can be cancelled, so let's
    // check a week worth of Southwest's very busy daily flights from LAX to LAS.
    const carrierCode = "WN"; // Southwest
    const flightNumbers = ["1286", "1329", "1645", "1915"];
    const departureDates = [];
    const now = DateTime.now();
    for (let today = now.weekday, count = 1; count <= 5; count++) {
      departureDates.push(
        // @ts-expect-error TS2345
        now.plus({ days: today + count > 5 ? count + 2 : count }).toFormat("yyyy-MM-dd"),
      );
    }

    let success = false;
    for (const departureDate of departureDates) {
      for (const flightNumber of flightNumbers) {
        const data = await client.lookupFlightInfo(carrierCode, flightNumber, departureDate);
        if (_.isEmpty(data)) {
          // Something weird with this flight. On to the next one.
          continue;
        }
        expect(data).to.exist;
        expect(data).to.have.lengthOf(1);
        // @ts-expect-error TS2532
        expect(data[0].type).to.equal("DatedFlight");
        // @ts-expect-error TS2532
        expect(data[0].scheduledDepartureDate.split("T")[0]).to.equal(departureDate);
        // @ts-expect-error TS2532
        expect(data[0].flightDesignator).to.deep.equal({
          carrierCode,
          flightNumber: Number.parseInt(flightNumber),
        });
        // This test only needs one successful match
        success = true;
        break;
      }
      if (success) {
        break;
      }
    }
    expect(success, "At least one flight must have been found").to.be.true;
  });

  it("should lookup flight info by level2Airfare", async ({ expect }) => {
    // We only need one check to succeed but flights can be cancelled, so let's
    // check a week worth of Southwest's very busy daily flights from LAX to LAS.
    const carrierCode = "WN"; // Southwest
    const flightNumbers = ["1286", "1329", "1645", "1915"];
    const departureDates: string[] = [];
    const now: DateTime = DateTime.now();
    for (let today = now.weekday, count = 1; count <= 5; count++) {
      departureDates.push(
        now.plus({ days: today + count > 5 ? count + 2 : count }).toFormat("yyyy-MM-dd"),
      );
    }

    let success = false;
    for (const departureDate of departureDates) {
      for (const flightNumber of flightNumbers) {
        const data = await AmadeusClient.flightLookup(ctx, {
          flightLegs: [
            {
              carrierCode,
              flightNumber,
              travelDate: departureDate,
            },
          ],
        });
        if (_.isEmpty(data)) {
          // Something weird with this flight. On to the next one.
          continue;
        }
        const key = `${carrierCode}-${flightNumber}-${departureDate}`;

        expect(data[key]).to.have.lengthOf(1);
        expect(data?.[key]?.[0]?.type).to.equal("DatedFlight");
        expect(data?.[key]?.[0]?.scheduledDepartureDate).to.equal(departureDate);
        expect(data?.[key]?.[0]?.flightDesignator).to.deep.equal({
          carrierCode,
          flightNumber: Number.parseInt(flightNumber),
        });
        // This test only needs one successful match
        success = true;
        break;
      }
      if (success) {
        break;
      }
    }
    expect(success, "At least one flight must have been found").to.be.true;
  });

  it("should validate amadeus params if all the data is valid - no flight time", ({ expect }) => {
    const flightDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const flight = getMockFlightLeg({
      carrierCode: "AA",
      flightNumber: "3624",
      travelDate: flightDate.toISOString().slice(0, 10),
    });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.true;
  });

  it("should validate amadeus params if all the data is valid - same day", ({ expect }) => {
    const flightDate = new Date(Date.now() + 10 * 60 * 1000);
    const flight = getMockFlightLeg({
      carrierCode: "DL",
      flightNumber: "2910",
      travelDate: flightDate.toISOString().slice(0, 10),
      departureTime: flightDate.toISOString().slice(11),
    });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.true;
  });

  it("shouldn't validate amadeus params if carrierCode is missing", ({ expect }) => {
    const flightDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const flight = getMockFlightLeg({
      flightNumber: "3624",
      travelDate: flightDate.toISOString().slice(0, 10),
      departureTime: flightDate.toISOString().slice(11),
    });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.false;
  });

  it("shouldn't validate amadeus params if flightNumber is missing", ({ expect }) => {
    const flightDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const flight = getMockFlightLeg({
      carrierCode: "DL",
      travelDate: flightDate.toISOString().slice(0, 10),
      departureTime: flightDate.toISOString().slice(11),
    });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.false;
  });

  it("shouldn't validate amadeus params if flightNumber has more than 4 chars", ({ expect }) => {
    const flightDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const flight = getMockFlightLeg({
      carrierCode: "DL",
      flightNumber: "10000",
      travelDate: flightDate.toISOString().slice(0, 10),
      departureTime: flightDate.toISOString().slice(11),
    });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.false;
  });

  it("shouldn't validate amadeus params if travelDate is missing", ({ expect }) => {
    const flight = getMockFlightLeg({ carrierCode: "DL", flightNumber: "2222" });
    const validParams = AmadeusClient.areValidAmadeusParams(flight);
    expect(validParams).to.exist;
    expect(validParams).to.be.false;
  });
});
