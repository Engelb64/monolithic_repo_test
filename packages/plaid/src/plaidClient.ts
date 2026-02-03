import {
  Configuration,
  CountryCode,
  EnrichTransactionDirection,
  PlaidApi,
  PlaidEnvironments,
  type ClientProvidedTransaction,
} from "plaid";

import { type IContext, type IPlaidClient, type IPlaidClientFactory } from "@core/common";

export class NoOpenPlaidClientError extends Error {
  private static NO_CLIENT = "No OpenPlaidClient";
  public name = "NoOpenPlaidClientError";
  constructor(msg: string = NoOpenPlaidClientError.NO_CLIENT) {
    super(msg);
  }
}

export class PlaidClientFactory implements IPlaidClientFactory {
  client?: IPlaidClient;
  create(ctx: IContext): IPlaidClient {
    if (this.client) {
      return this.client;
    }
    return new PlaidClient(PlaidClientFactory.getInstance(ctx));
  }

  static getInstance(ctx: IContext): PlaidApi {
    if (!process.env.PLAID_CLIENT_ID || !process.env.PLAID_SECRET) {
      throw new NoOpenPlaidClientError("No credentials");
    }
    const configuration = new Configuration({
      basePath: ctx.env === "prod" ? PlaidEnvironments.prod : PlaidEnvironments.sandbox,
      baseOptions: {
        headers: {
          "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
          "PLAID-SECRET": process.env.PLAID_SECRET,
        },
      },
    });

    return new PlaidApi(configuration);
  }
}

export class PlaidClient implements IPlaidClient {
  client?: PlaidApi;
  constructor(client: PlaidApi) {
    this.client = client;
  }

  async getInstitutionLogo(ctx: IContext, query: string) {
    ctx.logger.verbose(`Getting institution logo for ${query}`);
    const response = await this.client?.institutionsSearch({
      query,
      country_codes: [CountryCode.Us],
      options: {
        include_optional_metadata: true,
      },
    });
    return response?.data.institutions[0]?.logo;
  }

  async getMerchantData(ctx: IContext, merchant: { name: string; mcc?: string }) {
    ctx.logger.verbose(`Getting merchant data for ${merchant.name}`);

    const transactions: ClientProvidedTransaction[] = [
      {
        id: "1",
        description: merchant.name,
        amount: 2,
        direction: EnrichTransactionDirection.Outflow,
        iso_currency_code: "USD",
      },
    ];
    if (merchant.mcc && transactions[0]) transactions[0].mcc = merchant.mcc;

    const response = await this.client?.transactionsEnrich({
      account_type: "credit",
      transactions,
    });
    return {
      logoUrl: response?.data.enriched_transactions[0]?.enrichments.logo_url,
    };
  }
}
