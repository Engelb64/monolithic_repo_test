import * as AWS from "aws-sdk";
import * as _ from "lodash";

import { Services, Utils as UtilsCommon, type IContext, type IUser } from "@core/common";
import { Mocks } from "@core/test-utils";

import PushNotifications from "../lib/PushNotifications";

const ctx = Mocks.getMockContext({
  service: "spender-agent-tests",
  useLogger: true,
  params: { IsUnitTest: true },
});

const testUserID = "5bce8b935c2fd80b15282fda";

ctx.env = "dev";
ctx.user = {
  ID: testUserID,
  loginID: "test.user@steve.domain",
} as IUser;

_.merge(ctx.params, {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  SNS: AWS.SNS,
});

async function getMe(userID: string, context: IContext): Promise<IUser> {
  return new Promise((resolve, reject) => {
    const request = UtilsCommon.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/me", context);
    request.pathParams = { userID };
    void request.send((err, data) => {
      return err ? reject(err) : resolve(data);
    });
  });
}
await (async () => {
  try {
    const user: IUser = await getMe(testUserID, ctx);
    console.log(JSON.stringify(user, null, 4));

    const notification: any = {
      title: "Expense Agent",
      body: "Your receipt was matched to an expense.",
      subjectCode: "RECEIPT_MATCHED",
      meta: {
        expenseID: "e55cf399-e6b6-4547-82fd-507a9bb263ab",
      },
    };

    await PushNotifications.send(user, notification, ctx);
  } catch (err) {
    console.error(err);
  }
})();
