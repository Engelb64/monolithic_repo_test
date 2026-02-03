import { DynamoDB } from "aws-sdk";

import type { IContext } from "@core/common";
import type { AppLogger, ContextDto } from "@core/nestjs-shared";

import type { IComdataConfig } from "../interfaces/IComdataConfig";
import { ComdataAPI } from "./ComdataAPI";

export class ComdataAPINest extends ComdataAPI {
  readonly db: DynamoDB.DocumentClient;
  env: string;
  logger: AppLogger;

  public constructor({
    ctx,
    logger,
    env = "prod",
  }: {
    ctx: ContextDto;
    logger: AppLogger;
    env?: string;
  }) {
    super(ctx as unknown as IContext);
    this.logger = logger;
    this.ctx.logger = {
      info: (message: string, data: any) => {
        this.logger.info(ctx, message, data);
      },
      verbose: (message: string, data: any) => {
        this.logger.verbose(ctx, message, data);
      },
      error: (message: string, data: any) => {
        this.logger.error(ctx, message, data);
      },
      warn: (message: string, data: any) => {
        this.logger.warn(ctx, message, data);
      },
      set: (_params: any, _value?: any) => null,
    };

    this.db = new DynamoDB.DocumentClient({
      service: new DynamoDB({
        apiVersion: "2012-08-10",
        region: "us-west-2",
        httpOptions: { timeout: 10000 },
      }),
      convertEmptyValues: true,
    });
    this.env = env || process.env.TSID_ENVIRONMENT || "prod";
  }

  async queryConfig(): Promise<IComdataConfig> {
    const params = {
      TableName: `Config_${this.env}`,
      ExpressionAttributeNames: { "#k0": "name" },
      ExpressionAttributeValues: {
        ":v0": "comdata-config",
      },
      KeyConditionExpression: "#k0 = :v0",
    };

    try {
      const response = await this.db.query(params).promise();
      const data = response.Items?.[0]?.data.global as IComdataConfig;
      return data;
    } catch (error) {
      this.ctx.logger.error("ComdataAPINest error", error);
      throw error;
    }
  }
}
