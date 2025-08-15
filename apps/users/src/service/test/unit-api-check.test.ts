import { describe, it } from "vitest";

import { Utils } from "@core/common";

import { API } from "../api";

describe("KickStart", () => {
  it("should execute the start call", async function () {
    const event = {};

    const requestID = Utils.newID();
    const context = {
      awsRequestID: requestID,
      functionName: "users-v2-0",
      invokedFunctionArn: "x:y:z:bruce:185531107109:function:users:stable",
      invokeid: requestID,
      getRemainingTimeInMillis() {
        return 60000;
      },
    };

    const api = new API(null);
    await api.invoke(event, context);
  });
});
