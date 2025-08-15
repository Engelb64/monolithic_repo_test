import { type SQS } from "aws-sdk";
import type { Message } from "aws-sdk/clients/sqs";
import { afterAll, describe, expect, vi } from "vitest";

import { WebHookTransactionDDL } from "@core/test-utils/src/DynamoSchemas";

import { CardQueueConsumer } from "../cardQueueConsumer";
import { TransactionQueueConsumer } from "../transactionQueueConsumer";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

const errorHandler = (error: Error) => {
  console.error("queue error", { error });
};

describe("ComdataProxy", () => {
  beforeEach(setup);
  afterAll(teardown);

  describe("Card Notifications", () => {
    it("Should insert new WebHook transaction into WebHookTransaction table", async ({
      ctx,
      dynamoHelper,
    }) => {
      const tableName = dynamoHelper.getTableName(WebHookTransactionDDL.TableName, ctx);
      const handler = new TransactionQueueConsumer(ctx, errorHandler);
      vi.spyOn(handler, "getTableName").mockImplementation(() => tableName);

      const messages = [
        {
          event: "card-transaction-events",
          id: "b8d00b2a-4319-4c9e-9b80-eb5e55926c99",
          creationTime: "2022-01-11 08:58:38.107937",
          customer: {
            id: "CKGWS",
            name: "STUDENT MOBILIZATION",
            accountNumber: "M-848",
            accountName: "STUDENT MOBILIZATION INC",
          },
          metadata: {
            change: "card-transaction",
            changeType: "UPDATE",
            changeTime: "2022-01-11 08:58:33.766557",
          },
          elements: [
            {
              type: "AUTHORIZATION",
              approvalCode: 206423,
              preAuthAmount: 8.68,
              postedAmount: 0,
              idMatchNumber: "04HHL6ZXBY",
              reversalFlag: "N",
              transactionTime: "2022-01-11 08:58:33.766557",
              authorizationTime: "2022-01-11 08:58:33.736491",
              expirationDate: "2406",
              acquirerId: "001734",
              card: {
                employeeNumber: "329M76C3T6",
                token: "329M76C3T6",
                cardHolderFirstName: "DAVID",
                cardHolderLastName: "RINER",
                cardLastFour: "1573",
                misc1: "PROD:5F934F30E3",
                misc2: "F6250069012BAE",
                bin: "556305",
              },
              merchant: { mcc: "3692" },
              pos: {
                acceptorId: "8030791985",
                acceptLocation: "DOUBLETREE RICHARDSON RICHARDSON TX",
                entryType: 10,
                entryDescription: "UNKNOWN",
              },
            },
          ],
        },
        {
          event: "card-transaction-events",
          id: "3615a21c-e9ab-4a7e-9f3d-5bfb9022bcc3",
          creationTime: "2022-01-12 11:46:22.168012",
          customer: {
            id: "CKGWS",
            name: "STUDENT MOBILIZATION",
            accountNumber: "M-848",
            accountName: "STUDENT MOBILIZATION INC",
          },
          metadata: {
            change: "card-transaction",
            changeType: "UPDATE",
            changeTime: "2022-01-12 11:38:55.565605",
          },
          elements: [
            {
              type: "POST",
              approvalCode: 206423,
              preAuthAmount: 98.31,
              postedAmount: 0,
              idMatchNumber: "04HHL6ZXBY",
              reversalFlag: "N",
              transactionTime: "2022-01-12 11:38:55.565605",
              authorizationTime: "2022-01-10 08:31:49.135625",
              expirationDate: "2406",
              acquirerId: "001734",
              card: {
                employeeNumber: "329M76C3T6",
                token: "329M76C3T6",
                cardHolderFirstName: "DAVID",
                cardHolderLastName: "RINER",
                cardLastFour: "1573",
                misc1: "PROD:5F934F30E3",
                misc2: "F6250069012BAE",
                bin: "556305",
              },
              merchant: {
                name: "DOUBLETREE HOTELS",
                mcc: "3692",
                address: {
                  addressLine1: "1981 N CENTRAL EXPY",
                  city: "RICHARDSON",
                  state: "TX",
                  country: "USA",
                  zip: "75080",
                },
              },
              pos: {
                acceptorId: "8030791985",
                acceptLocation: "DOUBLETREE RICHARDSON RICHARDSON TX",
                entryType: 10,
                entryDescription: "UNKNOWN",
              },
            },
          ],
        },
        {
          event: "card-transaction-events",
          id: "632ddab0-d858-405a-83dd-41086ece7a31",
          creationTime: "2022-01-12 11:46:22.103710",
          customer: {
            id: "CKGWS",
            name: "STUDENT MOBILIZATION",
            accountNumber: "M-848",
            accountName: "STUDENT MOBILIZATION INC",
          },
          metadata: {
            change: "card-transaction",
            changeType: "UPDATE",
            changeTime: "2022-01-12 11:38:55.558512",
          },
          elements: [
            {
              type: "POST",
              approvalCode: 206423,
              preAuthAmount: 113.06,
              postedAmount: 220.05,
              idMatchNumber: "04HHL6ZXBY",
              reversalFlag: "N",
              transactionTime: "2022-01-12 11:38:55.558512",
              authorizationTime: "2022-01-09 20:22:34.543564",
              expirationDate: "2406",
              acquirerId: "001734",
              card: {
                employeeNumber: "329M76C3T6",
                token: "329M76C3T6",
                cardHolderFirstName: "DAVID",
                cardHolderLastName: "RINER",
                cardLastFour: "1573",
                misc1: "PROD:5F934F30E3",
                misc2: "F6250069012BAE",
                bin: "556305",
              },
              merchant: {
                name: "DOUBLETREE HOTELS",
                mcc: "3692",
                address: {
                  addressLine1: "1981 N CENTRAL EXPY",
                  city: "RICHARDSON",
                  state: "TX",
                  country: "USA",
                  zip: "75080",
                },
              },
              pos: {
                acceptorId: "8030791985",
                acceptLocation: "DOUBLETREE RICHARDSON RICHARDSON TX",
                entryType: 5,
                entryDescription: "SWIPED TRX. VIA CHIP",
              },
            },
          ],
        },
        {
          event: "card-transaction-events",
          id: "dd7969af-1a0f-4e93-aa7f-36e27f1fce64",
          creationTime: "2022-01-12 11:46:22.246806",
          customer: {
            id: "CKGWS",
            name: "STUDENT MOBILIZATION",
            accountNumber: "M-848",
            accountName: "STUDENT MOBILIZATION INC",
          },
          metadata: {
            change: "card-transaction",
            changeType: "UPDATE",
            changeTime: "2022-01-12 11:38:55.566682",
          },
          elements: [
            {
              type: "POST",
              approvalCode: 206423,
              preAuthAmount: 8.68,
              postedAmount: 0,
              idMatchNumber: "04HHL6ZXBY",
              reversalFlag: "N",
              transactionTime: "2022-01-12 11:38:55.566682",
              authorizationTime: "2022-01-11 08:58:33.736491",
              expirationDate: "2406",
              acquirerId: "001734",
              card: {
                employeeNumber: "329M76C3T6",
                token: "329M76C3T6",
                cardHolderFirstName: "DAVID",
                cardHolderLastName: "RINER",
                cardLastFour: "1573",
                misc1: "PROD:5F934F30E3",
                misc2: "F6250069012BAE",
                bin: "556305",
              },
              merchant: {
                name: "DOUBLETREE HOTELS",
                mcc: "3692",
                address: {
                  addressLine1: "1981 N CENTRAL EXPY",
                  city: "RICHARDSON",
                  state: "TX",
                  country: "USA",
                  zip: "75080",
                },
              },
              pos: {
                acceptorId: "8030791985",
                acceptLocation: "DOUBLETREE RICHARDSON RICHARDSON TX",
                entryType: 10,
                entryDescription: "UNKNOWN",
              },
            },
          ],
        },
      ];
      for (const event of messages) {
        const msg: Message = {
          Body: JSON.stringify({ body: event }),
        };
        await handler.handleMessage(msg);
      }

      // @ts-expect-error TS18048
      const dc = ctx.params.DocumentClientFactory(ctx);
      const results = await dc
        .query({
          TableName: tableName,
          KeyConditionExpression: "#key = :key",
          ExpressionAttributeNames: {
            "#key": "idMatchNumber",
          },
          ExpressionAttributeValues: {
            ":key": "04HHL6ZXBY",
          },
        })
        .promise();
      console.log(JSON.stringify(results.Items, null, "  "));
    });

    it("should process virtual card webhook", async ({ ctx }) => {
      const service = new CardQueueConsumer(ctx, errorHandler);
      expect(service).to.exist;

      const cardStatus = {
        type: "Card",
        body: {
          event: "card-status-events",
          id: "f6f6d330-e62e-4e4e-96e6-616ddeef8383",
          creationTime: "2021-07-15 13:15:07.874000",
          customer: {
            id: "DCCYZ",
            name: "FARGO JET CENTER",
            accountNumber: "T-263",
            accountName: "FARGO JET CENTER LLC",
          },
          metadata: {
            change: "virtual-card",
            changeType: "UPDATE",
            changeTime: "2021-07-15 13:14:38.367839",
          },
          elements: [
            {
              token: "339G37Y6G9",
              cardLastFour: "3313",
              status: "ACTIVE",
              cardBlockReasonCode: "0",
              expirationDate: "2108",
              employeeId: "339G37Y6G9",
              cardHolderFirstName: "AAMOS",
              cardHolderLastName: "DIGGORY",
              creationDate: "2021-07-15",
              cardLimits: {
                dailyAmountLimit: 10,
                dailyAmountLimitUsed: 0,
                dailyAmountLimitHold: 0,
                dailyAmountLimitAvailable: 10,
                dailyTransactionLimit: 1,
                dailyTransactionLimitUsed: 0,
                dailyTransactionLimitHold: 0,
                dailyTransactionLimitAvailable: 1,
                cycleAmountLimit: 10,
                cycleAmountLimitUsed: 0,
                cycleAmountLimitHold: 0,
                cycleAmountLimitAvailable: 10,
                cycleTransactionLimit: 1,
                cycleTransactionLimitUsed: 0,
                cycleTransactionLimitHold: 0,
                cycleTransactionLimitAvailable: 1,
              },
              cardProfile: {
                companyStandardId: "000",
              },
              modificationTime: "2021-07-15 13:14:38.367839",
              bin: "556766",
            },
          ],
        },
      };

      const message: SQS.Message = {
        Body: JSON.stringify(cardStatus),
      };

      // Will be improved in coming stories to check for actual published message
      try {
        await service.handleMessage(message);
      } catch (err) {
        expect(err).to.be.null;
      }
    });
  });
});
