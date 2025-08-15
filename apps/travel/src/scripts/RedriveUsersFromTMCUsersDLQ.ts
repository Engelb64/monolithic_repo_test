/*
 * Running this script should fix missing users in Spotnana by picking up updates from DLQ
 * Usage: build the travel service and run "npm run redrive-users-to-spotnana"
 * After that you should then manually check if those users are created in Spotnana and
 * delete corresponding messages from the DLQ
 */
import * as AWS from "aws-sdk";

import { Mocks } from "@core/test-utils";

import { TMCUserDLQMessage } from "../TMCUsers";

let ctx = Mocks.getMockContext({
  service: "RedriveUsersFromTMCUsersDLQ",
  useLogger: true,
  params: { IsIntegrationTest: true },
});

const prodQueueURL =
  "https://sqs.us-west-2.amazonaws.com/563373298995/cid-prod-tmc-userchange-dlq.fifo";
let SQS = AWS.SQS;

const pollingOptions = {
  QueueUrl: prodQueueURL,
  MaxNumberOfMessages: 10,
  VisibilityTimeout: 5,
  WaitTimeSeconds: 20,
  MessageAttributeNames: ["All"],
};

const region = "us-west-2";
(async () => {
  ctx.logger.verbose("Starting messages redrive");

  const sqs = new SQS({ region });

  const data = await sqs.receiveMessage(pollingOptions).promise();

  const messages = data.Messages;

  if (messages) {
    ctx.logger.verbose(`There are ${messages.length} messages in the DLQ.`);

    for (const messageBody of messages) {
      if (messageBody.Body) {
        ctx.logger.info("Message from DLQ: ", JSON.parse(messageBody.Body).body);
        const parsedMessage: TMCUserDLQMessage = JSON.parse(messageBody.Body).body;
        const message = {
          key: parsedMessage.orgID,
          timeStamp: Date.now(),
          alias: "stable",
          data: {
            ID: parsedMessage.data.ID,
            emailAddress: parsedMessage.data.emailAddress,
            firstName: parsedMessage.data.firstName,
            lastName: parsedMessage.data.lastName,
            loginID: parsedMessage.data.loginID,
            orgID: parsedMessage.data.orgID,
            isFromDLQ: true,
          },
          entityType: "user",
          eventType: parsedMessage.eventType,
        };

        const event: any = {
          Records: [
            {
              EventSource: "aws:sns",
              EventVersion: "1.0",
              EventSubscriptionArn: `arn:aws:sns:us-west-2:563373298995:eventbus-user-${parsedMessage?.eventType}-prod`,
              Sns: {
                Type: "Notification",
                MessageId: "95df01b4-ee98-5cb9-9903-4c221d41eb5e",
                TopicArn: `arn:aws:sns:us-west-2:563373298995:eventbus-user-${parsedMessage.eventType}-prod`,
                Subject: "example subject",
                Message: JSON.stringify(message),
                Timestamp: Date.now(),
                SignatureVersion: "1",
                MessageAttributes: {
                  slot: {
                    Type: "String",
                    Value: "stable",
                  },
                },
              },
            },
          ],
        };

        let params = {
          FunctionName: "travel-v3-0-prod:stable",
          Payload: JSON.stringify(event),
        };

        const travelLambda = new AWS.Lambda({ region });

        const result = await travelLambda.invoke(params).promise();
        ctx.logger.verbose("Result: ", result);
      }
    }
  } else {
    ctx.logger.verbose("The DLQ is empty!");
  }

  ctx.logger.verbose("Finished");
})();
