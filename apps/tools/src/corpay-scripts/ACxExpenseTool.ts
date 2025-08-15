import type internal from "stream";
import { S3, SQS } from "aws-sdk";
import _ from "lodash";

import type {
  IExpense,
  ILevel2Airfare,
  ILevel2Flight,
  ILevel2ForEx,
  ILevel2Hotel,
  ILevel2Rail,
  ILevel2Rental,
  IOrganization,
  IWebhook,
  RentalRateIndicator,
} from "@core/center-sdk";
import type {
  IACxAirfareRecord,
  IACxFlightRecord,
  IACxHotel1Record,
  IACxRailRecord,
  IACxRecordBase,
  IACxRentalRecord,
  IACxSummaryRecord,
} from "@core/comdata";

import { getExpensesByTransactionID, getOrgByAccountCode } from "../utils/serviceUtils";
import { ToolsJobs, ToolsJobType } from "../utils/ToolsJobs";
import { ACxRecordScraper, type IExpenseSummary } from "./common/ACxRecordScraper";
import { ComdataAPI } from "./common/ComdataAPI";
import { currencyCodes } from "./common/CurrencyCodes";
import { DynamoClient } from "./common/DynamoClient";
import { EventStore } from "./common/EventStore";
import { OrganizationService } from "./common/OrganizationService";
import { postTransaction } from "./common/PostTransaction";

const acxLevel2Keys: (data: object) => string[] = (data: object) => {
  const level2: string[] = [];
  for (const name in data) {
    level2.push(name);
  }
  return level2;
};

const missingLevel2Keys: (expense: IExpense, level2Keys: string[]) => string[] = (
  expense: IExpense,
  level2Keys: string[],
) => {
  const missingKeys: string[] = [];
  for (const type of level2Keys) {
    switch (type) {
      case "forex": {
        if (!expense.fields?.forex) {
          missingKeys.push(type);
        }
        break;
      }
      case "airfare": {
        if (!expense.fields?.travel?.booking?.airfare?.[0]?.ticketNumber) {
          missingKeys.push(type);
        }
        break;
      }
      case "rental": {
        if (!expense.fields?.travel?.booking?.vehicleRental?.[0]?.rentalAgreementNumber) {
          missingKeys.push(type);
        }
        break;
      }
      case "hotel": {
        if (!expense.fields?.travel?.booking?.hotel?.[0]?.folioName) {
          missingKeys.push(type);
        }
      }
    }
  }
  return missingKeys;
};

const ctx = {
  env: process.env.TSID_ENVIRONMENT || "dev",
  logger: {
    info: () => {
      /** */
    },
    verbose: () => {
      /** */
    },
    warn: () => {
      /** */
    },
    error: () => {
      /** */
    },
  },
  accountID: "563373298995",
  config: {
    region: "us-west-2",
  },
  dynamoClient: new DynamoClient("us-west-2", "https://dynamodb.us-west-2.amazonaws.com"),
};

const s3 = new S3({ region: ctx.config.region });
const level2QueueARN = `https://sqs.${ctx.config.region}.amazonaws.com/${ctx.accountID}/cid-${ctx.env}-level2-data-processor.fifo`;
const level2SQS = new SQS({ region: ctx.config.region });
const eventStore = new EventStore(ctx);
const expenseCache: Record<string, IExpense[]> = {};
const cacheQueries: Record<string, number[]> = {};

const getExpense: ({
  idMatchNumber,
  cardToken,
  approvalCode,
  amount,
  org,
}: {
  amount: number;
  approvalCode: number;
  cardToken: string;
  idMatchNumber: string;
  org: IOrganization;
}) => Promise<IExpense | null | undefined> = async ({
  idMatchNumber,
  cardToken,
  approvalCode,
  amount,
  org,
}) => {
  const queriedCodes = cacheQueries[idMatchNumber];
  if (queriedCodes) {
    if (!queriedCodes.includes(approvalCode)) {
      queriedCodes.push(approvalCode);
    }
  } else {
    cacheQueries[idMatchNumber] = [approvalCode];
  }

  let expenses = expenseCache[idMatchNumber]?.filter((e) => e.card?.referenceID === cardToken);
  if (!expenses) {
    expenses = await getExpensesByTransactionID({
      orgID: org.ID,
      transactionID: idMatchNumber,
      env: ctx.env,
    });
    expenseCache[idMatchNumber] = expenses;
  }
  let fuzzyMatch: number | null = null;
  const idx = expenses.findIndex((e, i) =>
    e.relatedTransactions?.find((r) => {
      const [, , , type, flag, date] = r.id.split("|");
      // Reversal Flags: "N" | "Y" | "C" | "X" | "P" | "R"
      //   "N" amount is positive, sign needs to be flipped
      //   "Y" amount is positive, sign is correct
      //   "C" amount is negative, sign needs to be flipped
      //   "R" amount is negative, sign needs to be flipped
      //   "X" amount is positive, sign is correct
      //   "P" amount is negative, sign needs to be flipped
      // So we reverse the sign on everything except "X" and "Y"
      const amountSign: number = flag && ["Y", "X"].includes(flag) ? -1 : 1;
      if (e.amount !== amount * amountSign) return false;
      if (type && !["POST", "CREDIT", "FORCE POST", "Posted"].includes(type)) return false;
      if (date === e.postedDateTime?.slice(0, date?.length)) {
        fuzzyMatch = i;
      }
      return true;
    }),
  );
  if (idx >= 0) {
    const expense = expenses[idx];
    expenses.splice(idx, 1);
    return expense;
  } else if (fuzzyMatch && fuzzyMatch >= 0) {
    const expense = expenses[fuzzyMatch];
    expenses.splice(fuzzyMatch, 1);
    return expense;
  }

  return null;
};

export default async function runScript() {
  const toolJobs = new ToolsJobs(ctx.env, ToolsJobType.corpayTransactions, true);
  const active = await toolJobs.getActiveJobs();
  const [job] = active;

  if (!job) {
    throw {
      status: 404,
      statusCode: 404,
      name: "Not found",
      message: "Cannot find active corpay-transactions jobs",
    };
  }

  let jobData: any = {};

  try {
    const options = job.data.jobParams;
    const orgService = new OrganizationService(ctx.env);
    let orgsProcessed = 0;
    await orgService.iterate(async (organization: IOrganization) => {
      orgsProcessed++;
      const missingTransactions: IWebhook[] = [];
      const missingL2Data: { expenseID: string; missingLevel2: string[] }[] = [];
      let unclaimedExpenses: IExpense[] = [];
      const keepGoing = true;
      if (organization.cardPrograms) {
        const accountCodes: string[] = [];
        for (const cardProgram of organization.cardPrograms) {
          if (cardProgram.comdataID) {
            const { accountCode } = cardProgram.comdataID;
            if (!accountCodes.includes(accountCode)) {
              if (options.startAt && accountCode === options.startAt) {
                options.startAt = null;
              }
              if (!options.startAt) {
                accountCodes.push(accountCode);
              }
            }
          }
        }

        if (options.startAt) return keepGoing;

        jobData = {
          jobParams: { ...options },
          orgsProcessed,
        };
        const [startAt] = accountCodes;
        jobData.jobParams.startAt = startAt;

        const jobStatus = await toolJobs.updateJob({ jobID: job.id, status: null, data: jobData });

        if (jobStatus !== "active") {
          return false;
        }

        for (const accountCode of accountCodes) {
          const prefix = `ac29/${accountCode}.${accountCode}.AC00029.${("0" + options.month).slice(
            -2,
          )}`;
          const org = await getOrgByAccountCode(accountCode, ctx.env);
          const bucket = "cid-credit-statements";
          const listObjectsParams: S3.ListObjectsV2Request = {
            Bucket: bucket,
            Prefix: prefix,
          };

          let contents: S3.ObjectList = [];
          do {
            const objects = await s3.listObjectsV2(listObjectsParams).promise();
            listObjectsParams.ContinuationToken = objects.NextContinuationToken;
            if (objects.Contents) {
              contents = objects.Contents.filter((c) => {
                const fileDate = c.Key?.split(".")[3];
                const month = Number(fileDate?.slice(0, 2));
                const day = Number(fileDate?.slice(2, 4));
                const year = Number(fileDate?.slice(4));
                return (
                  month === options.month &&
                  day >= options.dayMin &&
                  day <= options.dayMax &&
                  year === options.year
                );
              });
            }
          } while (listObjectsParams.ContinuationToken);

          for (const file of contents) {
            let dataStream: internal.Readable;
            do {
              try {
                dataStream = s3
                  .getObject({
                    Bucket: bucket,
                    Key: file.Key!,
                  })
                  .createReadStream();
              } catch (ex) {
                // @ts-expect-error TS18046
                if (ex.code !== "TimeoutError") throw ex;
                console.error("S3:getObject: TimeoutError");
              }
              // @ts-expect-error TS2454
            } while (!dataStream);

            await ACxRecordScraper.scrape({
              ctx,
              stream: dataStream,
              triggers: {
                1001: {
                  path: "forex",
                  featureFlag: "expense.level2.forex",
                  isMany: false,
                  isRoot: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxSummaryRecord;
                    const isCredit = info.CreditOrDebit === "C";
                    const fee = ACxRecordScraper.toPennies(info.CrossBorderFee, isCredit);
                    const rate = Number(info.ConversionRate);

                    // We will identify ForEx transactions as those that have either a exchange rate other than 1, or there was a fee charged.
                    if (fee !== 0 || rate !== 1) {
                      const amount = ACxRecordScraper.toPennies(info.TotalAmountDueNet, isCredit);
                      if (!amount || !fee)
                        throw new Error("amount and fee are required to calculate forex");
                      const foreignAmount = Math.trunc((amount - fee) / rate);
                      const data: ILevel2ForEx = {
                        foreignCurrencyCode: currencyCodes[info.SourceCurrencyCode].code,
                        billingCurrencyCode:
                          currencyCodes[info.BillingAndReportingCurrencyCode].code,
                        foreignAmount,
                        postedAmount: amount,
                        crossBorderFee: fee,
                        exchangeRate: Number(info.ConversionRate),
                      };
                      return data;
                    }
                    return null;
                  },
                },
                1009: {
                  path: "hotel",
                  featureFlag: "expense.level2.travel",
                  isRoot: true,
                  isMany: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxHotel1Record;
                    const data: ILevel2Hotel = {
                      roomRate: Number(info.RoomRate) || undefined,
                      roomTax: Number(info.RoomTax) || undefined,
                      folioName: info.FolioName,
                      propertyPhoneNumber: info.PropertyPhoneNumber,
                      customerServiceNumber: info.CustomerServiceNumber,
                      arrivalDate: info.ArrivalDate,
                      departureDate: info.DepartureDate,
                    };

                    if (_.isEmpty(data)) return null;

                    return data;
                  },
                },
                1010: {
                  path: "rental",
                  featureFlag: "expense.level2.travel",
                  isRoot: true,
                  isMany: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxRentalRecord;
                    const rentalRate = ACxRecordScraper.toPennies(
                      info.RentalRate,
                      info.CreditOrDebit === "C",
                    );
                    const data: ILevel2Rental = {
                      checkoutDate: info.CheckoutDate,
                      customerServiceNumber: info.CustomerServiceNumber,
                      programCode: info.ProgramCode,
                      renterName: info.RenterName,
                      rentalAgreementNumber: info.RentalAgreementNumber,
                      returnDate: info.ReturnDate,
                      returnLocationID: info.ReturnLocationID,
                      returnCity: info.ReturnCity,
                      returnState: info.ReturnState,
                      returnCountry: info.RentalReturnCountry,
                      rentalClassID: info.RentalClassID,
                      rentalRateIndicator: info.RentalRateIndicator as RentalRateIndicator, // casting this string is OK because travel service will validate
                      rentalRate,
                      rentalLocationID: info.ReturnLocationID,
                      rentalLocationCity: info.RentalLocationCity,
                      rentalLocationState: info.RentalLocationStateProvince,
                      rentalLocationCountry: info.RentalReturnCountry,
                      totalMiles: Number(info.TotalMiles) || undefined,
                    };
                    return data;
                  },
                },
                1015: {
                  path: "airfare",
                  featureFlag: "expense.level2.travel",
                  isRoot: true,
                  isMany: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxAirfareRecord;
                    const isCredit = info.CreditOrDebit === "C";
                    const totalFare = ACxRecordScraper.toPennies(info.TotalFare, isCredit);
                    const totalFees = ACxRecordScraper.toPennies(info.TotalFees, isCredit);
                    const totalTaxes = ACxRecordScraper.toPennies(info.TotalTaxes, isCredit);
                    const data: ILevel2Airfare = {
                      passengerName: info.PassengerName,
                      ticketNumber: info.TicketNumber,
                      customerCode: info.CustomerCode,
                      finalDestinationCity: info.FinalDestinationCity,
                      flightLegs: [],
                      issuingCarrier: info.IssuingCarrier,
                      issueDate: info.IssueDate,
                      travelAgencyCode: info.TravelAgencyCode,
                      travelAgencyName: info.TravelAgencyName,
                      totalFare,
                      totalFees,
                      totalTaxes,
                    };
                    return data;
                  },
                },
                1016: {
                  path: "flightLegs",
                  featureFlag: "expense.level2.travel",
                  isRoot: false,
                  isMany: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxFlightRecord;
                    const fare = ACxRecordScraper.toPennies(info.Fare, false);
                    const fee = ACxRecordScraper.toPennies(info.Fee, false);
                    const data: ILevel2Flight = {
                      carrierCode: info.CarrierCode,
                      serviceClassCode: info.ServiceClassCode,
                      travelDate: info.TravelDate,
                      arrivalTime: info.ArrivalTime,
                      departureTime: info.DepartureTime,
                      originAirportCode: info.CityOfOriginAirportCode,
                      destinationAirportCode: info.CityOfDestinationAirportCode,
                      flightNumber: info.FlightNumber,
                      fare,
                      fee,
                      fareBasisCode: info.FareBasisCode,
                      stopOverCode: info.StopOverCode,
                    };
                    return data;
                  },
                },
                1022: {
                  path: "rail",
                  featureFlag: "expense.level2.travel",
                  isRoot: true,
                  isMany: true,
                  fn: (r: IACxRecordBase) => {
                    const info = r as IACxRailRecord;
                    const fare = ACxRecordScraper.toPennies(
                      info.ServiceAmount,
                      info.ServiceAmountSign === "C",
                    );
                    const data: ILevel2Rail = {
                      passengerName: info.PassengerName,
                      ticketNumber: info.TicketNumber,
                      destinationStation: info.DestinationStation,
                      travelAgencyCode: info.TravelAgencyCode,
                      travelAgencyName: info.TravelAgencyName,
                      travelDate: info.TravelDate,
                      originStation: info.StartStation,
                      numberOfAdults: info.NumberOfAdults,
                      numberOfChildren: info.NumberOfChildren,
                      fare,
                      serviceClass: info.ServiceClass,
                      serviceProvider: info.TransportationServiceProvider,
                    };
                    return data;
                  },
                },
              },
              onFound: async (summary: IExpenseSummary) => {
                if (summary.card.cardToken && summary.card.env === ctx.env) {
                  const acxLevel2: string[] = acxLevel2Keys(summary.level2Data);
                  const [tzPostedDate, txPostedTime] = summary.postedDateTime.split(" ");
                  const postedDateTime = ComdataAPI.getISODateString(tzPostedDate, txPostedTime);

                  const [tzTransDate, txTransTime] = summary.transactionDateTime.split(" ");
                  const transDateTime = ComdataAPI.getISODateString(tzTransDate, txTransTime);

                  summary.approvalCode = summary.approvalCode || 0;
                  const {
                    idMatchNumber,
                    approvalCode,
                    card,
                    transactionDateTime,
                    merchant,
                    amountDue: postedAmount,
                    pos,
                  } = summary;

                  if (!postedAmount) throw new Error("amount required to find expense");

                  const txEvent: IWebhook = {
                    accountCode,
                    idMatchNumber,
                    approvalCode,
                    cardToken: card.cardToken,
                    customerId: card.customerID ?? "",
                    // @ts-expect-error TS2322
                    TTL: null,
                    elements: [
                      {
                        idMatchNumber,
                        approvalCode,
                        authorizationTime: transactionDateTime,
                        merchant: {
                          address: {
                            addressLine1: merchant?.addressLine1 ?? "",
                            addressLine2: merchant?.addressLine2 ?? "",
                            city: merchant?.city ?? "",
                            state: merchant?.state ?? "",
                            zip: merchant?.postalCode ?? "",
                            country: "",
                          },
                          name: merchant?.name ?? "",
                          mcc: merchant?.mcc ?? "",
                        },
                        card: {
                          bin: "",
                          employeeNumber: card.employeeID ?? "",
                          token: card.cardToken,
                          cardHolderFirstName: card.firstName ?? "",
                          cardHolderLastName: card.lastName ?? "",
                          cardLastFour: card.last4 ?? "",
                          misc1: card.misc1!,
                          misc2: card.misc2!,
                        },
                        acquirerId: merchant?.acquirerID ?? "",
                        postedAmount,
                        reversalFlag: "N",
                        transactionTime: summary.postedDateTime,
                        type: summary.type === "Debit" ? "POST" : "CREDIT",
                        expirationDate: "",
                        preAuthAmount: 0,
                        pos: {
                          acceptLocation:
                            (merchant?.name + "                       ").slice(0, 23) +
                            (merchant?.city + "              ").slice(0, 14) +
                            (merchant?.state || "  ").slice(0, 2),
                          acceptorId: pos?.acceptorId ?? "",
                          entryDescription: "",
                          // @ts-expect-error TS2322
                          entryType: null,
                        },
                      },
                    ],
                  };

                  const expense = await getExpense({
                    idMatchNumber,
                    cardToken: card.cardToken,
                    approvalCode,
                    amount: postedAmount,
                    org,
                  });
                  if (expense) {
                    const missingLevel2 = missingLevel2Keys(expense, acxLevel2);
                    const settleDateTime = expense.postedDateTime || "nullTnull";
                    const [settleDate] = settleDateTime.split("T");

                    if (
                      summary.type !== "Credit" &&
                      postedDateTime !== settleDateTime &&
                      settleDate !== "null" &&
                      postedDateTime === transDateTime
                    ) {
                      // Treat as missing
                      missingTransactions.push(txEvent);

                      if (options.doPosts) {
                        await postTransaction(txEvent, ctx.env);
                      }
                    }

                    if (summary.type !== "Credit" && missingLevel2.length > 0) {
                      missingL2Data.push({ expenseID: expense.ID, missingLevel2 });
                      if (!expense.orgID) throw new Error("orgID is required to create event");
                      if (options.fixLevel2) {
                        summary.ID = expense.ID;
                        const level2Event = EventStore.createEvent({
                          entityType: "expense",
                          eventType: "level2datamatched",
                          orgID: expense.orgID,
                          entityID: expense.ID,
                          data: summary,
                        });

                        await ctx.dynamoClient
                          .put({
                            TableName: eventStore.getTableName(),
                            Item: level2Event,
                            ConditionExpression: "attribute_not_exists(ID)",
                          })
                          .catch((ex) => {
                            console.error(JSON.stringify({ ex, level2Event }, null, 2));
                            throw ex;
                          });

                        summary["orgID"] = org.ID;
                        const envelope = {
                          type: "Level2Data",
                          body: summary,
                        };
                        const message = {
                          QueueUrl: level2QueueARN,
                          MessageGroupId: ctx.env,
                          MessageBody: JSON.stringify(envelope),
                        };

                        await level2SQS.sendMessage(message).promise();
                      }
                    }
                  } else {
                    missingTransactions.push(txEvent);

                    if (options.doPosts) {
                      await postTransaction(txEvent, ctx.env);
                    }
                  }
                }
              },
            });
          }

          for (const idMatchNumber in cacheQueries) {
            const codes = cacheQueries[idMatchNumber];
            for (const approvalCode of codes ?? []) {
              const expenses = expenseCache[idMatchNumber];
              if (expenses) {
                const unclaimed = expenses.filter((e) =>
                  e.relatedTransactions?.find((r) => Number(r.id.split("|")[2]) === approvalCode),
                );
                if (unclaimed.length > 0) {
                  unclaimedExpenses = [...unclaimedExpenses, ...unclaimed];
                }
              }
            }
          }
        }
      }

      await saveResults(
        missingTransactions,
        `${job.id}/missingTransactions/${organization.ID}.json`,
      );
      await saveResults(unclaimedExpenses, `${job.id}/unclaimedExpenses/${organization.ID}.json`);
      await saveResults(missingL2Data, `${job.id}/missingL2Data/${organization.ID}.json`);
      return keepGoing;
    }, options.accountCode);

    await toolJobs.finishJob(job.id, true, jobData);

    return null;
  } catch (e) {
    await toolJobs.finishJob(job.id, false, { ...jobData, error: JSON.stringify(e) });
    throw e;
  }
}

async function saveResults(data: any, path: string): Promise<void | null> {
  if (!data?.length) {
    return null;
  }

  const params = {
    Bucket: "cid-tools",
    Key: `corpay-restore/${ctx.env}/${path}`,
    ContentType: "binary",
    Body: Buffer.from(JSON.stringify(data, null, " "), "binary"),
  };

  await s3
    .upload(params)
    .promise()
    .catch((e) => console.error(`ERROR: unable to save ${path}`, e));
}
