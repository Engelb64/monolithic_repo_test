import type { SecretsManager } from "aws-sdk";
import { decode } from "jsonwebtoken";

import { amountAttributes, type IComdataCustomerID } from "@core/cards-sdk";
import { CIDError, type IContext } from "@core/common";
import type { ValidMCC } from "@core/merchants-sdk";

import type {
  IBaseCardControls,
  ICardDetailsRequest,
  ICardDetailsResponse,
  ICardReplacementRequest,
  ICorpayCardsApiRestClient,
  ICreateCardRequest,
  IListOfCardsFilter,
  IListOfCardsResponse,
  IMccGroupControls,
} from "../interfaces/ICorpayCardsApiRestClient";

type ICallAPIOptions = {
  method: string;
  data?: {
    card: unknown;
    customer?: {
      accountCode: string;
      id: string;
    };
    metaData?: Record<string, string>;
  };
  queryParams?: Record<string, string>;
  token?: string;
};

const toPennies = (amount: string | number | null | undefined) =>
  amount ? Math.round(Number(amount) * 100) : 0;

const transformCardControls = <T extends IBaseCardControls>(controls: T): T =>
  amountAttributes.reduce((acc, key) => ((acc[key] = toPennies(controls[key])), acc), {
    ...controls,
  });

export class CorpayCardsApiRestClient implements ICorpayCardsApiRestClient {
  accountCode: string;
  customerID: string;
  accessToken?: string;
  baseUrl?: string;
  ctx: IContext;

  constructor({
    ctx,
    accountCode,
    customerID,
  }: IComdataCustomerID & {
    ctx: IContext;
  }) {
    this.accountCode = accountCode;
    this.customerID = customerID;
    this.ctx = ctx;
  }

  async prepareAccessToken() {
    if (this.baseUrl && this.accessToken) {
      const payload = decode(this.accessToken, { json: true });
      if (payload?.exp && payload.exp > Date.now() + 30000) {
        return;
      }
    }

    const sm: SecretsManager = new this.ctx.params!.SecretsManager!({
      region: this.ctx.config.region,
    });
    const secret = await sm
      .getSecretValue({ SecretId: `corpay-cards-api.${this.ctx.env}` })
      .promise();
    const { baseUrl, clientId, clientSecret, tokenUrl } = JSON.parse(secret.SecretString!);
    this.baseUrl = baseUrl;
    const res = await this.ctx.params!.httpClient!.post(
      tokenUrl,
      {
        grant_type: "client_credentials",
        scope: "cards.write cards.:token.write cards.:token.read",
      },
      {
        auth: {
          username: clientId,
          password: clientSecret,
        },
        headers: { "content-type": "application/x-www-form-urlencoded" },
      },
    );
    this.accessToken = res?.data.access_token;
  }

  protected async callAPI(
    options: {
      hasResponse: false;
    } & ICallAPIOptions,
  ): Promise<undefined>;

  protected async callAPI<T>(
    options: {
      hasResponse: true;
    } & ICallAPIOptions,
  ): Promise<T>;

  protected async callAPI<T>({
    data,
    hasResponse,
    method,
    queryParams,
    token = "",
  }: {
    hasResponse: boolean;
  } & ICallAPIOptions): Promise<T | undefined> {
    await this.prepareAccessToken();

    const queryString =
      queryParams || !data?.customer
        ? `?${new URLSearchParams({
            ...queryParams,
            ...(data?.customer
              ? {}
              : {
                  accountCode: this.accountCode,
                  customerId: this.customerID,
                }),
          }).toString()}`
        : "";

    const res = await this.ctx.params!.httpClient!.request<
      T & { status: "SUCCEEDED" | "FAILED"; error?: unknown }
    >({
      method,
      url: `${this.baseUrl}/cards/${token}${queryString}`,
      headers: {
        Authorization: this.accessToken,
      },
      data,
    });

    if (!hasResponse) {
      return;
    }

    if (res?.data?.status !== "SUCCEEDED") {
      throw res?.data?.error;
    }

    return res.data;
  }

  async createCard({ metadata, ...card }: ICreateCardRequest): Promise<ICardDetailsResponse> {
    try {
      const response = await this.callAPI<{ card: ICardDetailsResponse }>({
        hasResponse: true,
        method: "post",
        data: {
          customer: {
            accountCode: this.accountCode,
            id: this.customerID,
          },
          card,
          metaData: metadata,
        },
      });
      return response.card;
    } catch (error) {
      this.ctx.logger.error("Failed to request new card", { error });
      throw error;
    }
  }

  async getCards(filter: IListOfCardsFilter): Promise<IListOfCardsResponse> {
    try {
      const response = await this.callAPI<IListOfCardsResponse>({
        hasResponse: true,
        method: "get",
        queryParams: filter,
      });

      if (!response) throw new CIDError("Missing response from CorPay");

      return response;
    } catch (error) {
      this.ctx.logger.error("Failed to get list of cards", { error });
      throw error;
    }
  }

  async getCardDetails(cardReferenceID: string): Promise<ICardDetailsResponse | null> {
    try {
      const response = await this.callAPI<{
        card: ICardDetailsResponse & { groupControls: IMccGroupControls[] };
      }>({
        hasResponse: true,
        method: "get",
        token: cardReferenceID,
      });
      return response.card
        ? {
            ...response.card,
            amount: toPennies(response.card.amount),
            individualControls: transformCardControls(response.card.individualControls),
            individualMccControls: response.card.individualMccControls.map((controls) => ({
              ...transformCardControls(controls),
              // Cards REST API returns MCC codes as numbers
              mcc: String(controls.mcc) as ValidMCC,
            })),
            mccGroupControls: (response.card.mccGroupControls ?? response.card.groupControls).map(
              transformCardControls,
            ),
          }
        : null;
    } catch (error) {
      this.ctx.logger.error("Failed to get card details", { error });
      return null;
    }
  }

  async replaceCard(cardReferenceID: string, options: ICardReplacementRequest): Promise<void> {
    try {
      await this.callAPI({
        data: {
          customer: {
            accountCode: this.accountCode,
            id: this.customerID,
          },
          card: options,
        },
        hasResponse: true,
        method: "put",
        token: cardReferenceID,
      });
    } catch (error) {
      this.ctx.logger.error("Failed to update card details", { error });
      throw error;
    }
  }

  async updateCardDetails(cardReferenceID: string, updates: ICardDetailsRequest): Promise<void> {
    try {
      await this.callAPI({
        data: {
          customer: {
            accountCode: this.accountCode,
            id: this.customerID,
          },
          card: updates,
        },
        hasResponse: false,
        method: "patch",
        token: cardReferenceID,
      });
    } catch (error) {
      this.ctx.logger.error("Failed to update card details", { error });
      throw error;
    }
  }
}
