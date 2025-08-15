import type { ICardProgram } from "@core/cards-sdk";
import { ApiResponse, Utils, type IContext } from "@core/common";

export class OrgUtils {
  static isValidTimeZone(timeZone: string): boolean {
    if (!Intl?.DateTimeFormat()?.resolvedOptions()?.timeZone) {
      if (process.env.TZ) {
        throw new Error(`Unrecognized timeZone for this environment: ${process.env.TZ}`);
      }
      throw new Error("Time zones are not available in this environment");
    }

    try {
      Intl.DateTimeFormat(undefined, { timeZone });
      return true;
    } catch {
      return false;
    }
  }

  static async getCardProgram(programID: string, ctx: IContext) {
    const programs = await OrgUtils.getCardPrograms(ctx);
    const cardProgram = programs.find((program) => program.ID === programID);
    if (!cardProgram) {
      throw ApiResponse.invalidRequest("Invalid program ID.");
    }

    return cardProgram;
  }

  static async getCardPrograms(ctx: IContext): Promise<ICardProgram[]> {
    ctx.logger.verbose("Getting card programs...");
    const request = Utils.getLambdaServiceRequest("cardprograms", 3, 0, "GET", "/v3.0", ctx);
    try {
      return await request.send();
    } catch (err) {
      ctx.logger.error("Failed to get card programs.", { error: err });
      throw ApiResponse.serverError();
    }
  }

  static async getTmcOrg(ctx: IContext, tmc: string, orgID: string): Promise<any> {
    ctx.logger.verbose("Getting TMC org...", { tmc });
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "GET",
      "/v3.0/tmc/organization/{orgID}",
      ctx,
    );

    request.pathParams = { orgID };
    request.queryParams = { tmc };

    try {
      return await request.send();
    } catch (error) {
      ctx.logger.warn("Error from travel service", { error });
      return null;
    }
  }

  static async getCountInOrg(
    ctx: IContext,
    {
      entity,
      orgID,
      path = "",
    }: {
      entity: string;
      orgID: string;
      path: string;
    },
  ): Promise<number> {
    ctx.logger.verbose(`Getting ${entity} count for org ${orgID}`);
    const request = Utils.getLambdaServiceRequest(entity, 3, 0, "GET", `/v3.0${path}`, ctx);
    request.queryParams = { orgid: orgID, count: "true" };
    try {
      const data = await request.send();
      return data.count;
    } catch (err) {
      ctx.logger.error(`Failed to get ${entity} count.`, { error: err });
      throw ApiResponse.serverError();
    }
  }

  static async invokeLambdaServiceRequest(
    ctx: IContext,
    {
      entity,
      method = "GET",
      path = "",
      params = {},
    }: {
      entity: string;
      method: string;
      params: any;
      path: string;
    },
  ) {
    ctx.logger.verbose(`invokeGetLambdaServiceRequest. entity: ${entity}, path: ${path}`);
    const request = Utils.getLambdaServiceRequest(entity, 3, 0, method, `/v3.0${path}`, ctx);

    if (params.path) {
      request.pathParams = params.path;
    }
    if (params.query) {
      request.queryParams = params.query;
    }
    if (params.body) {
      request.body = params.body;
    }

    try {
      return await request.send();
    } catch (err) {
      ctx.logger.error(`Failed to perform ${entity} request`, { error: err });
      throw ApiResponse.serverError();
    }
  }
}
