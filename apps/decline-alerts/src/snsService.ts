import { v4 as uuidv4 } from "uuid";

import { ApiResponse, loadConfig, RoleCode } from "@core/common";
import { MicroService } from "@core/service";

import { Utils } from "./utils";

export class SNSService extends MicroService {
  params: any;

  constructor(packageJSON: any, params?: any) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event, lambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    ctx.requestID = lambdaContext.invokeid || uuidv4();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user.ID = "DECLINE_ALERTS_SERVICE";
    ctx.user.loginID = "decline-alerts-service@centerid.com";
    ctx.user.roles = [RoleCode.CR];
    ctx.config = loadConfig();

    const SNS = event.Records[0].Sns;
    let message = SNS.Message;

    if (typeof message !== "string") {
      ctx.logger.error("Got unexpected message:", message);
      return; // log error and proceed to the next event (no retry)
    }

    try {
      message = JSON.parse(message);
    } catch (err) {
      ctx.logger.error("Cannot parse message.", err);
      return; // log error and proceed to the next event (no retry)
    }

    ctx.logger.verbose(
      `decline-alerts using ctx user who hasRole(CR): ${ctx.user.hasRole("CR")}`,
      ctx.user,
    );

    if (!message.declineCode) {
      return;
    }

    ctx.logger.info("Got message", SNS.Message);

    try {
      const utils = new Utils(ctx);
      await utils.prepareEmail(ctx, message);
      return;
    } catch (err) {
      // @ts-expect-error TS18046
      ctx.logger.error("Error on processing declined transaction", err.message || err);
      throw ApiResponse.serverError();
    }
  }
}
