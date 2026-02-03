import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { Utils } from "@core/common";

import { ContextDto } from "../context";

export type PatchOperation = {
  op: string;
  path: string;
  value: unknown;
};

export type InvokeLambdaParams = {
  httpMethod: string;
  resourcePath: string;
  body?: Record<string, unknown> | unknown[];
  headers?: Record<string, string>;
  pathParams?: Record<string, string>;
  queryParams?: Record<string, string | number | boolean>;
};

@Injectable()
export class LambdaService {
  private lambdaClient: LambdaClient;

  constructor(private readonly configService: ConfigService) {
    this.lambdaClient = new LambdaClient({
      region: "us-west-2",
    });
  }

  generateEvent(ctx: ContextDto, params: InvokeLambdaParams) {
    const { httpMethod, pathParams, headers, body, resourcePath, queryParams } = params;
    const timeout = 10000;
    const caller = ctx.service;
    const calledBy = [...(ctx.calledBy || []), caller];
    return {
      httpMethod,
      resourcePath,
      pathParams,
      queryParams: Object.keys(queryParams || {}).reduce((acc, key) => {
        acc[key] = queryParams?.[key]?.toString();
        return acc;
      }, {}),
      headers: headers || {},
      requestBody: body ?? {},
      protectFields: false,
      context: {
        principalID: ctx.user?.ID || "UNSET-USERID",
        requestID: ctx.requestID || "UNSET-REQUESTID",
        user: Utils.base64Encode(JSON.stringify(ctx.user)),
        timeout,
        caller,
        calledBy,
      },
    };
  }

  async invokeLambda<T>(
    ctx: ContextDto,
    serviceName: string,
    params: InvokeLambdaParams,
  ): Promise<T> {
    const functionName = `${serviceName}-v3-0`;

    const env = this.configService.get<string>("TSID_ENVIRONMENT") ?? "stage";
    const fullFunctionName = `${functionName}-${env.toLowerCase()}:${ctx.alias ?? "stable"}`;

    const event = this.generateEvent(ctx, params);

    const command = new InvokeCommand({
      FunctionName: fullFunctionName,
      Payload: Buffer.from(JSON.stringify(event)),
    });

    try {
      const result = await this.lambdaClient.send(command);
      const responsePayload = Buffer.from(result.Payload as Uint8Array).toString();
      const response = JSON.parse(responsePayload);
      if (response.body) response.body = JSON.parse(response.body as string) as keyof T;

      return response;
    } catch (error) {
      let errorMessage = "Error invoking Lambda.";
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
