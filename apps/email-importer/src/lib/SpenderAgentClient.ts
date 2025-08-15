import { cloneDeep } from "lodash";

import { Utils, type IContext } from "@core/common";

export type SpenderAgentInvokeBody = {
  attendees: string[] | null;
  businessPurpose: string | null;
  contentType: string;
  receiptImageURL: string | null;
  originalContentType?: string;
};

type InvokeInput = {
  body: SpenderAgentInvokeBody;
  env: string;
  orgID: string;
  userID: string;
};

export default class SpenderAgentClient {
  static async invoke(ctx: IContext, { env, orgID, userID, body }: InvokeInput) {
    if (!env) throw new Error("Missing env.");
    if (!orgID) throw new Error("Missing orgID.");
    if (!userID) throw new Error("Missing userID.");
    if (!body) throw new Error("Missing userID.");
    if (!ctx) throw new Error("Missing ctx.");

    const myCTX = cloneDeep(ctx);
    myCTX.user.ID = userID;
    myCTX.user.orgID = orgID;

    const request = Utils.getLambdaServiceRequest(
      "spender-agent",
      3,
      0,
      "POST",
      "/v3.0/spend-data",
      myCTX,
    );

    request.body = {
      isSplit: false,
      metadata: {
        attendees: body.attendees,
        businessPurpose: body.businessPurpose,
        contentType: body.contentType,
        originalFormat: body.originalContentType || body.contentType,
      },
      URIs: [body.receiptImageURL],
    };

    return await request.send();
  }
}
