import { type ClientRequest } from "node:http";
import https, { type RequestOptions } from "node:https";
import Amadeus from "amadeus";
import { SecretsManager } from "aws-sdk";
import { ProxyAgent } from "proxy-agent";

import { Airlines, type IFlightDetails, type ILevel2Flight } from "@core/center-sdk";
import { Time, type IContext } from "@core/common";

import type {
  IAmadeusAirlines,
  IAmadeusCredentials,
  IAmadeusLocation,
  IFlightInfo,
} from "./interfaces/IAmadeus";

// https://github.com/amadeus4dev/amadeus-code-examples
export default class AmadeusClient {
  // Key to look up secret, it is callers responsibility to pass credentials
  // see constructor
  public static readonly SECRETS_KEY: string = "amadeus.client";

  static credentials: IAmadeusCredentials;

  private client: any;

  constructor(creds: IAmadeusCredentials) {
    const proxyUrl =
      process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy;
    const amadeusHttpClient = proxyUrl
      ? {
          request: (config: RequestOptions): ClientRequest => {
            const agent = new ProxyAgent();
            return https.request({
              ...config,
              agent,
            });
          },
        }
      : undefined;

    this.client = new Amadeus({ ...creds, http: amadeusHttpClient });
  }

  public static async getCredentials(
    ctx: IContext,
    useProdCredentials = false,
  ): Promise<IAmadeusCredentials> {
    if (!AmadeusClient.credentials) {
      let key = AmadeusClient.SECRETS_KEY;
      if (!useProdCredentials && ctx.env?.toLocaleLowerCase() !== "prod") {
        key += ".test";
      }
      const secretManager = new SecretsManager({ region: ctx.config.region });
      const params = { SecretId: key };
      const secretValue = await secretManager.getSecretValue(params).promise();
      const secret: string = secretValue.SecretString!;
      AmadeusClient.credentials = JSON.parse(secret);
    }
    return AmadeusClient.credentials;
  }

  // https://developers.amadeus.com/self-service/category/air/api-doc/on-demand-flight-status
  // "What's the current status of my flight?"
  public async lookupFlightInfo(
    carrierCodeInput: string,
    flightNumber: string,
    travelDate: string,
  ): Promise<IFlightInfo[]> {
    // NOTE: MQ (American Eagle/Envoy) flights can be looked up via AA and need to be included here
    // There seems to be a fair number of MQ flights
    let carrierCode = carrierCodeInput === "MQ" ? "AA" : carrierCodeInput;
    carrierCode = Airlines.normalizeCarrierCode(carrierCode);

    const response = await this.client.schedule.flights.get({
      carrierCode,
      flightNumber,
      scheduledDepartureDate: travelDate,
    });

    // This should return an empty array, or an array with a single flight.
    if (!response.data?.length || !response.data[0]) {
      return [];
    }
    return [
      {
        ...response.data[0],
        // The API now seems to occasionally return a full ISO date string, so let's strip that out:
        scheduledDepartureDate: response.data[0].scheduledDepartureDate.slice(0, 10),
      },
    ];
  }

  // https://developers.amadeus.com/self-service/category/air/api-doc/airline-code-lookup
  // "What is the name of the airline with the given IATA code EK?"
  async lookupAirline(carrierCode: string | string[]): Promise<IAmadeusAirlines> {
    const resp = await this.client.referenceData.airlines.get({
      airlineCodes: Array.isArray(carrierCode) ? carrierCode.join(",") : carrierCode,
    });

    return resp.data;
  }

  // https://developers.amadeus.com/self-service/category/air/api-doc/airport-and-city-search/api-reference
  async lookupAirport(airportCode: string): Promise<IAmadeusLocation> {
    // airports perfixed with A
    const locID = "A" + airportCode.toUpperCase();
    const resp = await this.client.referenceData.location(locID).get();
    return resp.data;
  }

  static areValidAmadeusParams(flight: ILevel2Flight) {
    if (
      !(
        flight.carrierCode &&
        flight.flightNumber &&
        flight.flightNumber.length < 5 &&
        flight.travelDate
      )
    )
      return false;

    const dateNow = Time.normalizeDateTime(new Date().toISOString());
    const dateTravel = flight.departureTime
      ? Time.normalizeDateTime(`${flight.travelDate} ${flight.departureTime}`)
      : Time.normalizeDate(flight.travelDate);

    // we might possibly exclude some legitimate flight times if we receive the level2 data on short notice
    // @ts-expect-error TS18047
    return dateNow < dateTravel;
  }

  static async flightLookup(
    ctx: IContext,
    details: { flightLegs: { carrierCode: string; flightNumber: string; travelDate: string }[] },
  ): Promise<Record<string, IFlightInfo[]> | null> {
    // @ts-expect-error TS18048
    const creds = await ctx.params.AmadeusClient.getCredentials(ctx);
    // @ts-expect-error TS18048
    const amadeusClient: AmadeusClient = new ctx.params.AmadeusClient(creds);
    const flights = details.flightLegs.reduce((map, leg) => {
      // flights can have multiple hops, we don't need to lookup same flight multiple times
      map.set(`${leg.carrierCode}-${leg.flightNumber}-${leg.travelDate}`, leg);
      return map;
    }, new Map<string, Partial<IFlightDetails>>());

    const flightInfoMap: Record<string, IFlightInfo[]> = {};
    let hasData = false;
    for (const [key, flight] of flights) {
      try {
        if (AmadeusClient.areValidAmadeusParams(flight)) {
          const flightInfo = await amadeusClient.lookupFlightInfo(
            // @ts-expect-error TS2345
            flight.carrierCode,
            flight.flightNumber,
            flight.travelDate,
          );

          if (flightInfo.length > 0) {
            // when we can`t find a flight, it just returns empty array
            hasData = true;
            flightInfoMap[key] = flightInfo;
          }
        }
      } catch (err) {
        // log and continue, this isn't fatal
        ctx.logger.warn("Unable to query amadeus", err);
      }
    }

    return hasData ? flightInfoMap : null;
  }
}
