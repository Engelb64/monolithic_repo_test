import { use, type StackContext } from "sst/constructs";

import { SNSSQSLambdaMacro } from "../packages/macros";
import { APIMacro } from "../packages/macros/api";
import { SharedStack } from "../shared";
import { notificationsLambda } from "./lambda";

export const NotificationsStack = (ctx: StackContext) => {
  const { topics } = use(SharedStack);
  const { api } = APIMacro({ ctx, apiName: "notifications" });
  const lambda = notificationsLambda(ctx);

  SNSSQSLambdaMacro({
    ctx,
    topics: [
      topics.cardUpdatecardstatus,
      topics.cardIssueCard,
      topics.cardCreatecardapprovalrequest,
      topics.userDelete,
      topics.expenseCreate,
      topics.expenseSendNotificationToApprover,
    ],
    name: "notifications-queue",
    lambda,
  });

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "PUT /v3.0/{notificationID}/readstatus": { function: lambda },
    "POST /v3.0/pushnotifications": { function: lambda },
    "GET /v3.0/emails": { function: lambda },
    "POST /v3.0/emails": { function: lambda },
    "POST /v3.0/sending/private": { function: lambda },
  });

  return {
    api,
  };
};
