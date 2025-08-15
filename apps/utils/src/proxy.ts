import axios from "axios";

import { ApiResponse, getCtx, Utils, type Api, type IContext } from "@core/common";

// CV3-6264 adapter until we migrate entire service to cid-common
const asNewCtx = (ctx: IContext): IContext => {
  const newCtx = getCtx(ctx.user, ctx.logger, ctx.config, ctx.params, ctx.requestID);
  newCtx.alias = ctx.alias;
  return newCtx;
};

type IProxyAccessDetails = {
  // new field
  baseurl: string;
  env: string;
  mcurl: string;
  password: string;
  url: string;
  user: string;
};

export class CreditProxy {
  private static _proxyDetails: IProxyAccessDetails;
  private static _proxyAccessFileName = "comdata-proxy-access.json";

  // copied from lib/cid-processor-client/ComdataAPI.ts
  private static getProxyAddress = async (ctx: IContext): Promise<string | undefined> => {
    try {
      // cache the proxy details to reduce network traffic
      if (!CreditProxy._proxyDetails) {
        if (!ctx.queryConfig) {
          return;
        }
        CreditProxy._proxyDetails = (await ctx.queryConfig(
          CreditProxy._proxyAccessFileName,
        )) as IProxyAccessDetails;
      }

      return CreditProxy._proxyDetails.baseurl;
    } catch (error) {
      ctx.logger.error("Failed to get proxy address", { error });
      throw error;
    }
  };

  static async sendEcho(request: Api.IRequest, ctx: IContext) {
    const data = {
      SecretKey: "UNUSED",
      RequestID: String(Date.now()),
    };

    const baseUrl = await CreditProxy.getProxyAddress(asNewCtx(ctx));
    const echoUrl = `${baseUrl}/echo`;
    return await axios
      .post(echoUrl, data)
      .then((res) => {
        return ApiResponse.ok(res.data);
      })
      .catch((error) => {
        ctx.logger.error(`failed to send echo to ${echoUrl}`, { error });
        return ApiResponse.serverError(error);
      });
  }

  static async startPoller(request: Api.IRequest, ctx: IContext) {
    return CreditProxy.controlPoller(ctx, true);
  }

  static async stopPoller(request: Api.IRequest, ctx: IContext) {
    return CreditProxy.controlPoller(ctx, false);
  }

  static async controlPoller(ctx: IContext, start: boolean) {
    if (!Utils.isProductionEnvironment(ctx)) {
      return ApiResponse.fromStatusCode(403);
    }

    const data = {
      SecretKey: "UNUSED",
      RequestID: String(Date.now()),
      API: "service",
      Body: {
        command: start ? "start" : "quit",
      },
    };

    const baseUrl = await CreditProxy.getProxyAddress(asNewCtx(ctx));
    const serviceUrl = `${baseUrl}/comdata/proxy`;
    return await axios
      .post(serviceUrl, data)
      .then((res) => {
        ctx.logger.verbose("proxy service response", { res: res.data });
        return ApiResponse.ok(res.data);
      })
      .catch((error) => {
        ctx.logger.error(`failed to send echo to ${serviceUrl}`, { error });
        return ApiResponse.serverError(error);
      });
  }
}
