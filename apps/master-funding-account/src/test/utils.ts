import axios from "axios";

import type { IContext } from "@core/common";
import { getTestAPI, LocalDynamoDBHelper, Mocks } from "@core/test-utils";

import { API } from "../api";
import { LambdaRequest, ProcessorGatewayRequest } from "./mocks";

const organization = "/v3.0/{organizationID}";

export const dynamoHelper = new LocalDynamoDBHelper("master-funding-account");

export function getAPI(useI2c: boolean, ctx: IContext) {
  const params = useI2c
    ? {
        Processor: {
          ProcessorProxyClientFactory: Mocks.ProcessorProxyClientFactory,
        },
        LambdaServiceRequest: LambdaRequest,
        axios,
        dbClient: dynamoHelper.DBClientFactory(),
      }
    : {
        Processor: {
          ProcessorProxyClientFactory: Mocks.ProcessorProxyClientFactory,
        },
        LambdaServiceRequest: LambdaRequest,
        Request: ProcessorGatewayRequest,
        dbClient: dynamoHelper.DBClientFactory(),
      };
  return getTestAPI(API as any, params, ctx);
}

export function getOrg(ctx: IContext, orgID?: string) {
  const req = new LambdaRequest("organizations:mock", "GET", organization, ctx);
  if (orgID) req.pathParams = { organizationID: orgID };
  return req;
}
