import type { NotificationRecipient } from "@core/center-sdk";
import { Utils as CIDUtils } from "@core/common";
import { ApiResponse } from "@core/service";

import { ImportJobSteps } from "../validators";

export class Emails {
  static async go(ctx, importJob, userID) {
    try {
      const operations = importJob.data?.operations;
      const cardsOperation = operations.find((item) => item.name === ImportJobSteps.orderCards);

      if (!userID) {
        throw ApiResponse.parameterRequired("userID");
      }
      const userRequest = CIDUtils.getLambdaServiceRequest(
        "users",
        3,
        0,
        "GET",
        "/v3.0/{userID}",
        ctx,
      );
      userRequest.pathParams = { userID };
      const user = await userRequest.send();

      const errorFile = cardsOperation?.response?.downloadURI;
      const request = CIDUtils.getLambdaServiceRequest(
        "emails",
        3,
        0,
        "POST",
        "/v3.0/cardorderingemail/private",
        ctx,
      );
      const recipient: NotificationRecipient = {
        ID: user.ID,
        loginID: user.loginID,
        firstName: user.firstName,
        lastName: user.lastName,
        emailAddress: user.emailAddress,
        orgID: user.orgID,
      };
      request.body = {
        user: recipient,
        link: errorFile || "",
        status: cardsOperation.status,
      };
      const response = await request.send();
      if (response?.messageID) return response.messageID;
      ctx.logger.info(`Email was not send to email ${user.emailAddress}`);
      return `Email was not send to email ${user.emailAddress}`;
    } catch (err) {
      ctx.logger.error(`Failed sending cards email: ${JSON.stringify(err)}`);
      throw err;
    }
  }
}
