import type { SNSEvent } from "aws-lambda";
import { v4 as uuidv4 } from "uuid";

import type { IDependencies, ILambdaContext } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { Utils } from "./utils";

export class SNSService extends MicroService {
  params: IDependencies;

  constructor(packageJSON: unknown, params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: SNSEvent, lambdaContext: ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    ctx.requestID = lambdaContext.invokeid || uuidv4();
    ctx.logger.set({ requestid: ctx.requestID });

    const SNS = event.Records[0]?.Sns;
    if (!SNS) {
      ctx.logger.error("No SNS event found.");
      return Promise.reject(ApiResponse.serverError());
    }

    const message = SNS.Message;
    ctx.logger.info("Got event", event);

    if (typeof message !== "string") {
      ctx.logger.error("Got unexpected message:", message);
      return null; // log error and proceed to the next event (no retry)
    }

    let parsedMessage;
    try {
      parsedMessage = JSON.parse(message);
    } catch (error) {
      ctx.logger.error("Cannot parse message.", { message, error });
      return null; // log error and proceed to the next event (no retry)
    }

    ctx.logger.verbose("Got message", SNS.Message);

    const utils = new Utils(ctx.logger);

    if (parsedMessage.NewStateValue === "ALARM") {
      try {
        await utils.processAlarm(parsedMessage.Trigger);
        return null;
      } catch (err) {
        ctx.logger.error("Error on processing alarm", err);
        return Promise.reject(ApiResponse.serverError());
      }
    }

    try {
      ctx.logger.info("Email delivery failure:", parsedMessage);
      await utils.processEmailFailureEvent(parsedMessage);
      return null;
    } catch (err) {
      ctx.logger.error("Error on processing non alarm event", err);
      return Promise.reject(ApiResponse.serverError());
    }
  }
}
