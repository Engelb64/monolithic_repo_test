import type { SNSEvent } from "aws-lambda";
import _ from "lodash";

import {
  ApiResponse,
  CIDError,
  Utils as CIDUtils,
  type IDependencies,
  type ILambdaContext,
  type IUser,
} from "@core/common";
import { MicroService } from "@core/service";

import { Utils } from "./utils";

export class SNSService extends MicroService {
  params: IDependencies;

  constructor(packageJSON: unknown, params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: SNSEvent, lambdaContext: ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);

    const snsRecord = event.Records[0]?.Sns;
    if (!snsRecord) {
      ctx.logger.error("No SNS record found in event", { event });
      return;
    }

    try {
      ctx.requestID = lambdaContext.invokeid || snsRecord.MessageId;
    } catch {
      ctx.requestID = CIDUtils.newID();
    }
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "IMAGE_CONVERTER_SERVICE",
      loginID: "image-converter-service@centerid.com",
    } as IUser;

    const topicArn = snsRecord.TopicArn;
    ctx.logger.verbose("SNS message topic arn:", { topicArn });

    ctx.logger.verbose("receipt EventBus event arrived", { message: snsRecord.Message });
    try {
      const parsedMessage = JSON.parse(snsRecord.Message);
      // ignore s3:TestEvent
      if (parsedMessage.Records?.length) {
        if (_.includes(topicArn, "eventbus-receipt-add")) {
          await Utils.createThumbnails(ctx, parsedMessage);
        } else if (_.includes(topicArn, "eventbus-receipt-remove")) {
          await Utils.deleteThumbnails(ctx, parsedMessage);
        }
      }
    } catch (err) {
      ctx.logger.error("Error on creating receipt thumbnails from EventBus event", {
        error: CIDError.exposeErrorProperties(err),
      });
      if (ApiResponse.isUnexpectedError(err)) {
        throw err;
      }
    }
  }
}
