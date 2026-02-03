import { Injectable } from "@nestjs/common";

import { IOrganization } from "../../../center-sdk/src";
import { ContextDto } from "../context";
import { LambdaService } from "../lambda";

@Injectable()
export class OrganizationsService {
  constructor(private lambdaClient: LambdaService) {}

  public async get(ctx: ContextDto, orgId: string): Promise<IOrganization> {
    const response: { body: IOrganization } = await this.lambdaClient.invokeLambda(
      ctx,
      "organizations",
      {
        httpMethod: "GET",
        resourcePath: "/v3.0/{organizationID}",
        pathParams: { organizationID: orgId },
      },
    );

    return response.body;
  }

  public async updateCardProgramExpiry({
    ctx,
    orgId,
    instanceID,
    expirationYYMM,
  }: {
    ctx: ContextDto;
    expirationYYMM: string;
    instanceID: string;
    orgId: string;
  }): Promise<IOrganization> {
    const response: { body: IOrganization } = await this.lambdaClient.invokeLambda(
      ctx,
      "organizations",
      {
        httpMethod: "PUT",
        resourcePath: "/v3.0/{organizationID}/cardprograms/{instanceID}",
        pathParams: { organizationID: orgId, instanceID },
        body: { expirationYYMM },
      },
    );

    return response.body;
  }
}
