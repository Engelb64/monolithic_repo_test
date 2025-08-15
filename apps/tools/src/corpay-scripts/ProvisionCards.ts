import type { DocumentClient } from "aws-sdk/clients/dynamodb";

import { ToolsJobs, ToolsJobType } from "../utils/ToolsJobs";
import { CardTable } from "./common/CardTable";
import { ComdataAPI } from "./common/ComdataAPI";
import { DynamoClient } from "./common/DynamoClient";
import * as ComdataSOAP from "./common/interfaces/ComdataSOAP";
import type { IDynamoClient } from "./common/interfaces/IDynamoClient";

export class ProvisionCards {
  public static async Run(): Promise<void> {
    const env = process.env.TSID_ENVIRONMENT || "stage";
    const toolJobs = new ToolsJobs(env, ToolsJobType.corpayCards, true);
    const active = await toolJobs.getActiveJobs();
    const [job] = active;

    if (!job) {
      throw {
        status: 404,
        statusCode: 404,
        name: "Not found",
        message: "Cannot find active corpay-cards jobs",
      };
    }

    const options = job.data.jobParams;

    try {
      const dynamoClient: IDynamoClient = new DynamoClient(
        "us-west-2",
        "https://dynamodb.us-west-2.amazonaws.com",
      );
      const ctx = {
        env,
        dynamoClient,
      };
      const cardTable = new CardTable(ctx);

      const scanInput: DocumentClient.ScanInput = {
        TableName: cardTable.getTableName(),
        IndexName: "isProvisioning-timeStamp-index",
      };

      const accounts: Record<
        string,
        {
          cardReferenceID: string;
          limit: number;
          isProvisioning?: string;
          last4?: string;
        }[]
      > = {};

      if (options.account) {
        const id = `${options.account}/${options.id}`;
        accounts[id] = [];
      } else {
        do {
          const scanOutput = await cardTable.scan(scanInput);
          if (!scanOutput.Items) throw new Error("Missing parameters");
          for (const stub of scanOutput.Items) {
            const card = await cardTable.getCard(stub.cardReferenceID);
            const id = `${card.comdataID?.accountCode}/${card.comdataID?.customerID}`;
            if (accounts[id]) {
              accounts[id]?.push(card);
            } else {
              accounts[id] = [card];
            }
          }
          scanInput.ExclusiveStartKey = scanOutput.LastEvaluatedKey;
        } while (scanInput.ExclusiveStartKey);
      }

      const comdataAPI = new ComdataAPI(env);

      for (const id in accounts) {
        const accountCards = accounts[id];
        const idParts = id.split("/");
        const [accountCode, customerId] = idParts;
        if (!accountCode || !customerId)
          throw new Error("accountCode and customerId are required params");

        const cardListingInput: ComdataSOAP.ICardListingV02Input = {
          acctCustidList: {
            acctCustidElement: {
              accountCode,
              custIdList: { customerId },
            },
          },
          maskCardFlag: "Y",
          pageNumber: 1,
          maxRows: 500,
        };

        let comdataCards: ComdataSOAP.ICardListingItem[] = [];
        while (true) {
          const cardListingOutput = await comdataAPI.cardListing(cardListingInput).catch((ex) => {
            console.error(JSON.stringify({ cardListingInput, ex }, null, 2));
            return {
              records: {
                card: [],
              },
              pageCount: 0,
              pageNbr: 0,
            };
          });
          const cards = cardListingOutput.records.card;
          comdataCards = [...comdataCards, ...cards];

          if (cardListingOutput.pageNbr >= cardListingOutput.pageCount) break;
          cardListingInput.pageNumber!++;
        }

        for (const centerCard of accountCards ?? []) {
          const cards = comdataCards.filter((c) => {
            if (!!c.misc1 && !!c.misc2) {
              const tempId = `${c.misc1}${c.misc2}`.split(":")[1]?.slice(-16);
              const last4: string = c.cardNumber.slice(-4);

              return centerCard.cardReferenceID === tempId && centerCard.last4 === last4;
            }
            return false;
          });

          if (cards.length === 1) {
            const [comdataCard] = cards;

            if (comdataCard?.amountLimits.cycleAmountLimit === "0.00") {
              const limit = (centerCard.limit / 100).toString();

              await comdataAPI
                .setCardProfileLimits({
                  requestUtil: {
                    accountCode,
                    customerId,
                    productCode: 10000,
                  },
                  empNumCardNumFlag: "E",
                  empNumCardNumValue: centerCard.cardReferenceID,
                  profileLimits: {
                    openCloseFlag: "O",
                    productAvailableFlag: "Y",
                    transactionDollarLimit: limit,
                    transactionQuantityLimit: 99,
                    dailyDollarLimit: limit,
                    dailyQuantityLimit: 999,
                    dailyTransactionLimit: 99,
                    cycleDollarLimit: limit,
                    cycleQuantityLimit: 9999,
                    cycleTransactionLimit: 999,
                    cycleType: ComdataSOAP.CycleType.monthly,
                    cycleDay: "01",
                  },
                })
                .then(() => null)
                .catch((ex) => {
                  console.error(
                    `Failed to set limit for ${accountCode}/${customerId}, ${comdataCard?.cardToken}`,
                    JSON.stringify(ex, null, 2),
                  );
                });
            }

            if (comdataCard?.employeeId !== comdataCard?.cardToken) {
              await comdataAPI
                // @ts-expect-error TS2345
                .setCardDetails(accountCode, customerId, comdataCard.cardToken, {
                  employeeNumber: comdataCard?.cardToken,
                } as any)
                .then(() => null);
            }

            delete centerCard.isProvisioning;
            const oldId = centerCard.cardReferenceID;
            // @ts-expect-error TS18048
            centerCard.cardReferenceID = comdataCard.cardToken;
            await cardTable.put(centerCard);
            await cardTable.delete(oldId);
          } else if (cards.length === 0) {
            console.error(`NOT FOUND!: ${centerCard.cardReferenceID}`);
          } else {
            console.error(`FOUND TOO MANY! (${cards.length}): ${centerCard.cardReferenceID}`);
          }
        }
      }

      await toolJobs.finishJob(job.id, true, job.data);
    } catch (ex) {
      console.error(ex);
      await toolJobs.finishJob(job.id, false, { ...job.data, error: JSON.stringify(ex) });
    }
  }
}
