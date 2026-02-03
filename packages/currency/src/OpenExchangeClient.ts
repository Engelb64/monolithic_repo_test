import { CIDError, getHttpClient, type IContext } from "@core/common";

import type { IOpenExchangeRatesClient, IRates, OpenExchangeRatesOptions } from "./types";

const baseUrl = "https://openexchangerates.org/api";

/**
 * Modernized wrapper
 */
export class OpenExchangeRatesClient implements IOpenExchangeRatesClient {
  private app_id: string;
  public base = "USD";

  constructor(options: OpenExchangeRatesOptions) {
    this.app_id = options.app_id;
  }

  public async historical(date: string, ctx: IContext): Promise<IRates> {
    // https://openexchangerates.org/api/historical/2012-07-10.json?app_id=YOUR_APP_ID
    const url = `${baseUrl}/historical/${date}.json?app_id=${this.app_id}&base=${this.base}`;
    const response = await getHttpClient(ctx).get(url);

    if (response?.data?.error) {
      throw new Error(
        `Error getting rates for ${url}. ${response.data.message}: ${response.data.description}`,
      );
    }

    ctx.logger.verbose(`Response to ${baseUrl}/historical/${date}.json for ${this.base}`, {
      response,
    });
    if (!response?.data?.rates) {
      throw new CIDError(`No rates found for ${date} in response`, { details: { response } });
    }
    return response?.data?.rates;
  }

  /**
   * Get a map of supported currencies ISO code => name.
   * @see https://openexchangerates.org/api/currencies.json
   * @returns Map of supported currencies and currency names
   */
  public async currencies(ctx: IContext): Promise<Record<string, string>> {
    try {
      const response = await getHttpClient(ctx).get(`${baseUrl}/currencies.json`);
      return response.data;
    } catch (error) {
      ctx.logger.error("Error getting currencies", { error });
      throw error;
    }
  }
}
