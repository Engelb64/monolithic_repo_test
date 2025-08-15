import type { SQSEvent } from "aws-lambda";

import { CardStatus } from "@core/cards-sdk";
import { CIDError, Utils } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import { getContext } from "./context";
import { InputSchema } from "./schemas";

const wrappedHandler = async (event: SQSEvent): Promise<void> => {
  const ctx = getContext();

  try {
    const [record] = event.Records;
    if (!record) {
      ctx.logger.verbose("No records found in the event. Nothing to cleanup");

      return;
    }

    const input = InputSchema.parse(JSON.parse(record.body));

    ctx.logger.verbose("Received input for cleanup", { input });

    ctx.user.orgID = input.orgID;

    if (input.type === "card-request") {
      const request = Utils.getLambdaServiceRequest(
        "cards",
        3,
        0,
        "DELETE",
        "/v3.0/requests/{cardRequestID}",
        ctx,
      );

      request.pathParams = { cardRequestID: input.ID };
      request.queryParams = { orgid: input.orgID };

      await request.send();
    }

    if (input.type === "card") {
      const request = Utils.getLambdaServiceRequest(
        "cards",
        3,
        0,
        "PUT",
        "/v3.0/{cardID}/status",
        ctx,
      );

      request.pathParams = { cardID: input.ID };
      request.queryParams = { orgid: input.orgID };
      request.body = { statusCode: CardStatus.Closed };

      await request.send();
    }

    ctx.logger.verbose("Finished cleaning up");
  } catch (error) {
    ctx.logger.error("Error while cleaning up a card", {
      error: CIDError.exposeErrorProperties(error),
    });

    throw error;
  }
};

export const handler = wrapLambdaHandler(wrappedHandler);
