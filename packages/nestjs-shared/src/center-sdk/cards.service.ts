import { Injectable } from "@nestjs/common";

import { CardProgramReissuanceScenariosType, ICard } from "@core/cards-sdk";
import { IPaginatedResponse } from "@core/common";

import { ContextDto } from "../context";
import { LambdaService } from "../lambda";

type GetCardsParams = {
  limit: number;
  orgid: string;
  status: string[];
};

type UpdateCardExpiryParams = {
  cardReferenceID: string;
  orgid: string;
  monthsBeforeExpiry?: number;
  newExpirationYYMM?: string;
  scenario?: CardProgramReissuanceScenariosType;
};
@Injectable()
export class CardsService {
  constructor(private lambdaClient: LambdaService) {}
  public async get(ctx: ContextDto, params: GetCardsParams): Promise<ICard[]> {
    const status = params.status ? params.status.join(",") : "open";
    const queryParams = { limit: params.limit, status, orgid: params.orgid };
    const response: { body: IPaginatedResponse<ICard> } = await this.lambdaClient.invokeLambda(
      ctx,
      "cards",
      {
        httpMethod: "GET",
        resourcePath: "/v3.0",
        queryParams,
      },
    );
    return response.body.items;
  }

  public async updateExpiryCard(
    ctx: ContextDto,
    {
      orgid,
      cardReferenceID,
      newExpirationYYMM,
      scenario,
      monthsBeforeExpiry,
    }: UpdateCardExpiryParams,
  ): Promise<ICard[]> {
    const response: { body: IPaginatedResponse<ICard> } = await this.lambdaClient.invokeLambda(
      ctx,
      "cards",
      {
        httpMethod: "POST",
        resourcePath: "/v3.0/reissuance/{cardReferenceID}/private",
        queryParams: { orgid },
        pathParams: { cardReferenceID },
        body: { newExpirationYYMM, scenario, monthsBeforeExpiry },
      },
    );
    return response.body.items;
  }
}
