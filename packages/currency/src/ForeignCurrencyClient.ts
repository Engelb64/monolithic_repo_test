import { SecretsManager } from "aws-sdk";

import { Time, type IContext } from "@core/common";

import currencies from "./currencyCodes.json";
import { OpenExchangeRatesClient } from "./OpenExchangeClient";
import type { ICIDCurrency, IOpenExchangeRatesClient, IRates, MapLike } from "./types";

// We are short-circuiting errors, but still want them to report status codes
export class UnknownCurrencyError extends Error {
  private static UNKNOWN_CURRENCY = "Unknown currency";
  public name = "UnknownCurrencyError";
  public status = 400;
  constructor(msg?: string) {
    super(msg || UnknownCurrencyError.UNKNOWN_CURRENCY);
  }
}

export class NoOpenExchangeRatesClientError extends Error {
  private static NO_CLIENT = "No OpenExchangeClient";
  public name = "NoOpenExchangeRatesClientError";
  constructor(msg?: string) {
    super(msg || NoOpenExchangeRatesClientError.NO_CLIENT);
  }
}

export class InvalidFormatError extends Error {
  private static INVALID_FORMAT = "Invalid format";
  public name = "InvalidFormatError";
  public status = 400;
  constructor(msg?: string) {
    super(msg || InvalidFormatError.INVALID_FORMAT);
  }
}

export class FutureDateError extends Error {
  private static FUTURE_DATE = "Date is in the future";
  public name = "FutureDateError";
  public status = 400;
  constructor(msg?: string) {
    super(msg || FutureDateError.FUTURE_DATE);
  }
}

const inMemoryCache = new Map<string, IRates>() as MapLike<string, IRates>;

/**
 * ForeignCurrencyClient
 */
export class ForeignCurrencyClient {
  public static readonly SECRETS_KEY: string = "oxr.client";
  private validDateFormat = /^\d{4}-(0[1-9]|1[012])-(0[1-9]|[12][0-9]|3[01])$/;
  public get baseCurrency() {
    return this.client.base;
  }

  public set baseCurrency(base: string) {
    if (base.length !== 3) {
      // we could do better here if we want, oxr has an api to get list of currencies
      throw new UnknownCurrencyError("Currency should be a 3 character code");
    }
    const clientBase = base.toLocaleUpperCase();
    if (clientBase === this.client.base) {
      return;
    }
    // invalidate the cache
    this._cache.clear();
    this.client.base = clientBase;
  }

  private constructor(
    private client: IOpenExchangeRatesClient,
    private _cache: MapLike<string, IRates> = inMemoryCache,
  ) {}

  static async create(
    ctx: IContext,
    oxrClient?: IOpenExchangeRatesClient,
    cache?: MapLike<string, IRates>,
  ): Promise<ForeignCurrencyClient> {
    if (oxrClient) {
      // we injected a client that meets our interface, we have all the information we need
      return new ForeignCurrencyClient(oxrClient, cache);
    }
    const region = ctx.config?.region;
    if (!region) {
      throw new NoOpenExchangeRatesClientError("No credentials");
    }

    const creds = await ForeignCurrencyClient.getSecret(region);

    if (!creds) {
      throw new NoOpenExchangeRatesClientError("No credentials");
    }

    return new ForeignCurrencyClient(new OpenExchangeRatesClient(creds));
  }

  static async getSecret(region: string): Promise<any> {
    const secretManager = new SecretsManager({ region });
    const params = { SecretId: ForeignCurrencyClient.SECRETS_KEY };
    const response = await secretManager.getSecretValue(params).promise();
    const secret: string = response.SecretString!;
    return JSON.parse(secret);
  }

  public static getAllCurrenciesList(): ICIDCurrency[] {
    return Object.values(currencies);
  }

  public static async getCurrencyBy(
    ctx: IContext,
    currencyCode: string,
    inRelationToCurrencyCode: string,
    date: string = new Date().toISOString(),
  ): Promise<ICIDCurrency> {
    const currency: ICIDCurrency = currencies[currencyCode]!;

    if (!currency) {
      throw new UnknownCurrencyError(`Can't find currency with code: ${currencyCode}`);
    }

    if (inRelationToCurrencyCode) {
      const client = await ForeignCurrencyClient.create(ctx);

      client.baseCurrency = currencyCode;

      currency.exchangeRate = await client.getExchangeRate(
        date.slice(0, 10),
        inRelationToCurrencyCode,
        ctx,
      );
    }

    return currency;
  }

  public async getExchangeRate(date: string, currencyCode: string, ctx: IContext): Promise<number> {
    if (!this.validDateFormat.test(date)) {
      throw new InvalidFormatError("Date must be in format YYYY-MM-DD");
    }

    if (date > Time.normalizeDate(Time.now())!) {
      throw new FutureDateError(`Date is in the future: ${date}`);
    }

    if (currencyCode.length !== 3) {
      throw new UnknownCurrencyError("symbol should be a 3 character code");
    }

    // check cache for historical rate
    if (this._cache.has(date)) {
      const data = this._cache.get(date) || {};
      if (data[currencyCode]) return data[currencyCode]!;

      /* If cache does not contain the rate, let client refect the data.
      It will catch the error, if the second fetch attempt doesn't contain the data */
    }

    let rates: IRates;
    try {
      // https://openexchangerates.org/api/historical/:date.json
      rates = await this.client.historical(date, ctx);
    } catch (err) {
      throw (err as any)?.response?.data ?? err;
    }
    // cache historical rates if new
    if (!this._cache.has(date)) {
      this._cache.set(date, rates);
    }
    // return historical rates
    if (rates[currencyCode]) return rates[currencyCode]!;

    throw new Error(
      `No rate found for ${currencyCode} on ${date} with the base ${this.client.base}`,
    );
  }

  public async exchange(
    date: string,
    amount: number,
    from: string,
    to: string,
    ctx: IContext,
  ): Promise<number> {
    // ensure we've cached what we need
    const fromRate = from === this.baseCurrency ? 1 : await this.getExchangeRate(date, from, ctx);
    const toRate = to === this.baseCurrency ? 1 : await this.getExchangeRate(date, to, ctx);

    // Otherwise, return the `to` rate multiplied by the inverse of the `from` rate to get the
    // relative exchange rate between the two currencies
    return amount * (toRate / fromRate);
  }
}
