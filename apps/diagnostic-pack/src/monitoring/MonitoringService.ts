import { Client } from "@opensearch-project/opensearch";
import * as AWS from "aws-sdk";

import { getHttpClient, Time, type Api, type IContext, type ILambdaContext } from "@core/common";
import {
  CreditAPIBase,
  type ComdataSOAP,
  type IBusinessException,
  type IComdataSoapClient,
} from "@core/processor-client";
import { ApiResponse, MicroService, type IApiResponse } from "@core/service";

export enum ServiceStatus {
  Operational = 1,
  Down = 0,
}

export class MonitoringData {
  elastic?: ServiceStatus;
  poller?: ServiceStatus;
  comdata?: ServiceStatus;
}

// Class to call comdata directly
class ComdataAPI extends CreditAPIBase {
  public retries = 0;

  public constructor(ctx: IContext) {
    super(ctx, "comdata");
  }

  public async makeSOAPRequest(
    client: IComdataSoapClient,
    methodName: string,
    params: any,
  ): Promise<any> {
    return await super.forwardSOAPRequest(client, methodName, params);
  }

  // Get current client of api
  public async getClient() {
    return await this.createClient<IComdataSoapClient>();
  }

  // Parsing error from soap response
  protected getError(err: any): IBusinessException {
    if (err) {
      const { response } = err;
      if (response) {
        const body = err["root"]?.["Envelope"]?.["Body"];
        if (body) {
          const fault = body["Fault"];
          if (fault) {
            const exception: IBusinessException = fault["detail"]?.["BusinessException"];
            if (exception) {
              return exception;
            } else {
              const error: IBusinessException = {
                statusCode: CreditAPIBase.GetHttpStatusCode({
                  messageCode: fault.faultcode,
                  message: "",
                }),
                messageCode: fault.faultcode,
                message: `Fault: ${fault.faultstring}`,
              };

              return error;
            }
          }
        }
      }
      return err;
    }

    // @ts-expect-error TS2322
    return null;
  }
}

export class MonitoringService extends MicroService {
  async invoke(_event, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);
    const latestMonitoringData = await getLatestMonitoringData(ctx);
    const currentMonitoringData = new MonitoringData();

    currentMonitoringData.elastic = await this.getElasticStatus(ctx);
    currentMonitoringData.poller = await this.getPollerStatus(ctx);
    currentMonitoringData.comdata = await this.getComdataStatus(ctx);

    const isStatusChanged =
      !latestMonitoringData ||
      currentMonitoringData.elastic !== latestMonitoringData.elastic ||
      currentMonitoringData.poller !== latestMonitoringData.poller ||
      currentMonitoringData.comdata !== latestMonitoringData.comdata;

    if (isStatusChanged) {
      try {
        await saveMonitoringData(ctx, currentMonitoringData);
      } catch {
        return ApiResponse.serverError();
      }
    }

    return ApiResponse.noContent();
  }

  async getElasticStatus(ctx: IContext): Promise<ServiceStatus> {
    const config = await ctx.queryConfig("opensearch-monitoring.json");
    const client = new Client(config);

    try {
      const health = await client.cluster.health({});

      return health?.body?.status === "green" ? ServiceStatus.Operational : ServiceStatus.Down;
    } catch (error) {
      ctx.logger.info("error", JSON.stringify(error));
      return ServiceStatus.Down;
    }
  }

  async getPollerStatus(ctx: IContext): Promise<ServiceStatus> {
    const config = await ctx.queryConfig("comdata-proxy-access.json");
    const url = `${config["baseurl"]}/echo`;
    const data = {
      SecretKey: "UNUSED",
      RequestID: String(Date.now()),
    };

    try {
      await getHttpClient(ctx).post(url, data);
    } catch {
      return ServiceStatus.Down;
    }

    return ServiceStatus.Operational;
  }

  async getComdataStatus(ctx: IContext): Promise<ServiceStatus> {
    const comdata = new ComdataAPI(ctx);
    const client = await comdata.getClient();
    const method = "cardListing";

    // just use the Center account to simplify
    const params: ComdataSOAP.ICardListingV02Input = {
      acctCustidList: {
        acctCustidElement: {
          accountCode: "AG847",
          custIdList: {
            customerId: "CG2C5",
          },
        },
      },
      maskCardFlag: "Y",
      pageNumber: 1,
      maxRows: 1,
    };

    try {
      await comdata.makeSOAPRequest(client, method, params);
    } catch {
      return ServiceStatus.Down;
    }

    return ServiceStatus.Operational;
  }
}

async function saveMonitoringData(ctx: IContext, data: MonitoringData) {
  const docClient = new AWS.DynamoDB.DocumentClient();
  const params = {
    TableName: `Monitoring_${ctx.env}`,
    Item: {
      key: "status",
      createAt: Time.now(),
      data,
    },
  };

  await docClient.put(params).promise();
}

async function getLatestMonitoringData(ctx: IContext): Promise<MonitoringData | undefined> {
  const docClient = new AWS.DynamoDB.DocumentClient();
  const params = {
    TableName: `Monitoring_${ctx.env}`,
    KeyConditionExpression: "#k = :key",
    ExpressionAttributeNames: {
      "#k": "key",
    },
    ExpressionAttributeValues: {
      ":key": "status",
    },
    ScanIndexForward: false,
    Limit: 1,
  };

  const data = await docClient.query(params).promise();

  return data.Items?.[0]?.data as MonitoringData;
}

export async function getStatus(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const docClient = new AWS.DynamoDB.DocumentClient();
  const params = {
    TableName: `Monitoring_${ctx.env}`,
    KeyConditionExpression: "#k = :key",
    ExpressionAttributeNames: {
      "#k": "key",
    },
    ExpressionAttributeValues: {
      ":key": "status",
    },
  };

  try {
    const data = await docClient.query(params).promise();

    return ApiResponse.ok(data.Items);
  } catch (error) {
    ctx.logger.error("Error on getting status", { error });
    return ApiResponse.serverError();
  }
}
