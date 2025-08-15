import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { use, type StackContext } from "sst/constructs";

import { SharedStack } from "../../stacks/shared";
import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { DynamoDBPolicy, LambdaPolicy, S3Policy } from "../packages/macros/policies";
import { SNSPolicy } from "../packages/macros/policies/sns";

export const notificationsLambda = (ctx: StackContext) => {
  const { topics, buckets } = use(SharedStack);

  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("notifications"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["users-api", "organizations-api", "cards-api", "emails-api"],
        }),
        S3Policy({
          ctx,
          bucket: buckets.globalConfig.bucketName,
          path: "i2c-proxy-access.json",
        }),
        S3Policy({
          ctx,
          bucket: buckets.globalConfig.bucketName,
          path: "mongodb.json",
        }),
        SNSPolicy({
          ctx,
          topicNames: [
            topics.emailsSendReminders.topicName,
            "app/GCM/Firebase",
            "app/GCM/Firebase_Stage",
            "app/GCM/Firebase_Dev",
            "app/APNS/APNS",
            "app/APNS/APNS_STAGE",
            "app/APNS/APNS_DE",
          ],
        }),
        DynamoDBPolicy({
          ctx,
          tableName: "Notifications",
        }),
      ],
    },
    service: "notifications",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
