import type * as AWS from "aws-sdk";
import _ from "lodash";

import type {
  IExpenseSummary,
  ILevel2Airfare,
  ILevel2Flight,
  ILevel2ForEx,
  ILevel2Hotel,
  ILevel2Rail,
  ILevel2Rental,
  IOrganization,
  IOrganizationSpend,
  ISmartReceiptsRecord,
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
import {
  arrayToChunks,
  FeatureTogglesV2,
  getLambdaServiceRequest,
  Time,
  type IContext,
  type Lambda,
} from "@core/common";
import { MicroService } from "@core/service";

import packageJSON from "../package.json";
import { ACxRecordScraper, type LineTrigger } from "./ACxRecordScraper";
import currencyCodes from "./CurrencyCodes.json";
import type { IS3Event } from "./lambda";
import { QueueProducerService } from "./QueueProducerService";
import { SNSPublisher } from "./SNSPublisher";
import { QueueType } from "./types";

/** Currently unused but kept for archival info
enum PublisherTypeEnum {
  level2,
  expense,
  orgSpend,
}
*/

type ICreditStatement = {
  orgID: string;
  statementName: string;
  statementType: string;
  timeStamp: string;
};

type IVerificationSummary = Record<string, IExpenseSummary[]>;

export class Service extends MicroService {
  static _transactionQueue: QueueProducerService;
  private static triggers: Record<number, LineTrigger> = {
    1001: {
      path: "forex",
      featureFlag: "expense.level2.forex",
      isMany: true,
      isRoot: true,
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
        const info = r as IACxSummaryRecord;
        const isCredit = info.CreditOrDebit === "C";
        const fee: number = ACxRecordScraper.toPennies(info.CrossBorderFee, isCredit);
        const rate = Number(info.ConversionRate);

        // We will identify ForEx transactions as those that have either a exchange rate other than 1, or there was a fee charged.
        if (fee !== 0 || rate !== 1) {
          const amount: number = ACxRecordScraper.toPennies(info.TotalAmountDueNet, isCredit);
          const foreignAmount = Math.trunc((amount - fee) / rate);
          const data: ILevel2ForEx = {
            foreignCurrencyCode: currencyCodes[info.SourceCurrencyCode].code,
            billingCurrencyCode: currencyCodes[info.BillingAndReportingCurrencyCode].code,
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
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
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
        return data;
      },
    },
    1010: {
      path: "rental",
      featureFlag: "expense.level2.travel",
      isRoot: true,
      isMany: true,
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
        const info = r as IACxRentalRecord;
        const rentalRate = ACxRecordScraper.toPennies(info.RentalRate, info.CreditOrDebit === "C");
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
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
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
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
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
      fn: (r: IACxRecordBase, l: IExpenseSummary) => {
        const info = r as IACxRailRecord;
        const fare = ACxRecordScraper.toPennies(info.ServiceAmount, info.ServiceAmountSign === "C");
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
  };

  private static instance: Service;
  public static getInstance(params): Service {
    return (Service.instance ??= new Service(params));
  }

  private constructor(params: any) {
    super(packageJSON);
    this.params = params;
  }

  public createCtx(lambdaContext: Lambda.ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    const requestid = _.get(lambdaContext, "awsRequestId");
    if (requestid) {
      ctx.logger.set("requestid", requestid);
    }
    ctx.requestID = requestid;

    ctx.user = {
      ID: "ACxScraperService",
      loginID: "acxscraper-service@centerid.com",
    } as any;

    return ctx;
  }

  private snsVerifyPublisher: SNSPublisher<IVerificationSummary | IOrganizationSpend> | undefined;
  private snsStatementPublisher: SNSPublisher<ICreditStatement> | undefined;

  private getStatementSNSPublisher(ctx: IContext) {
    return (this.snsStatementPublisher ??= new SNSPublisher<ICreditStatement>(
      ctx,
      (o: ICreditStatement) => JSON.stringify(o),
      (/* o: ICreditStatement */) => "creditStatementArrived",
      `arn:aws:sns:us-west-2:563373298995:credit-statement-arrived-${ctx.env}`,
    ));
  }

  private getOrCreateVerifyPublisher(ctx: IContext) {
    return (this.snsVerifyPublisher ??= new SNSPublisher<IVerificationSummary | IOrganizationSpend>(
      ctx,
      (o: IVerificationSummary | IOrganizationSpend) => JSON.stringify(o),
      (o: IVerificationSummary | IOrganizationSpend) => {
        return o?.orgID ? "OrganizationSpend" : "ExpenseVerification";
      },
      `arn:aws:sns:us-west-2:563373298995:expense-acx-verification-${ctx.env}`,
    ));
  }

  private async getOrgID(ctx: IContext, fileName: string): Promise<string | null> {
    const fileNameChunks: string[] = fileName.split(".");
    const accountCode = this.isPDF(fileName) ? fileNameChunks[2] : fileNameChunks[1];
    if (!accountCode) return null;

    ctx.logger.info(`Getting org by accountCode ${accountCode}`);
    const org = await this.getOrganizationByAccountCode(accountCode, ctx);
    if (!org) {
      ctx.logger.warn(`Invalid or missing org for accountCode ${accountCode}`);
      return null;
    }

    return org.ID;
  }

  private async getToggles(ctx: IContext, orgID: string, features: string[]): Promise<string[]> {
    const returnToggles = [];
    const orgToggles = await FeatureTogglesV2.getForOrg(orgID, ctx).catch((ex) => {
      ctx.logger.error(`Error getting toggles for org ${orgID}`, ex);
      return [];
    });

    features.forEach((name) => {
      // @ts-expect-error TS2345
      if (_.includes(orgToggles, name)) returnToggles.push(name);
    });

    return returnToggles;
  }

  // Ex. pdf/CXAC0002.D.M-611.NA.200804.080420.PDF
  private isPDF(name: string): boolean {
    return /^([A-Z0-9]+)\.[A-Z]+\.([A-Z0-9\-]+)\.NA\.([0-9]+)\.([0-9]+)\.PDF/.test(name);
  }

  private isAC29(name: string): boolean {
    const parts = name.split(".");
    // @ts-expect-error TS2532
    return parts.length > 3 && parts[2].startsWith("AC00029");
  }

  private isAC30(name: string): boolean {
    const parts = name.split(".");
    // @ts-expect-error TS2532
    return parts.length > 3 && parts[2].startsWith("AC00030");
  }

  private getCreditStatementType(fileName: string): "AC29" | "AC30" | "PDF" | null {
    switch (true) {
      case this.isAC29(fileName):
        return "AC29";
      case this.isAC30(fileName):
        return "AC30";
      case this.isPDF(fileName):
        return "PDF";
      default:
        return null;
    }
  }

  async invoke(event: IS3Event, lambdaContext: Lambda.ILambdaContext): Promise<void> {
    const ctx = this.createCtx(lambdaContext);

    ctx.logger.info("ACxScraper received an event", event);

    const eventS3 = event.Records[0]!.s3;
    const srcBucket = eventS3.bucket.name;
    const srcKey = decodeURIComponent(eventS3.object.key.replace(/\+/g, " "));

    try {
      const featureFlags: string[] = ["expense.acx.validate"];
      let hasDefaultFeature = false;
      for (const id in Service.triggers) {
        const trigger = Service.triggers[id]!;
        if (trigger.featureFlag) {
          if (!featureFlags.includes(trigger.featureFlag)) {
            featureFlags.push(trigger.featureFlag);
          }
        } else {
          hasDefaultFeature = true;
        }
      }
      const fileName = srcKey.split("/").pop();
      if (!fileName) return;
      const orgID = await this.getOrgID(ctx, fileName);
      if (!orgID) return;

      ctx.user.orgID = orgID;

      const statementType = this.getCreditStatementType(fileName);

      if (statementType) {
        const statementArrived = {
          statementType,
          statementName: fileName,
          timeStamp: Time.now(),
          orgID,
        };
        await this.getStatementSNSPublisher(ctx).publish(statementArrived);
      }

      // Currently only AC29 and AC30 statements can be parsed
      if (statementType !== "AC29" && statementType !== "AC30") return;

      const toggles: string[] =
        featureFlags.length > 0 ? await this.getToggles(ctx, orgID, featureFlags) : [];

      const canLogACXRecord = await this.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
        },
        "allow-acx-logs",
      );
      if (canLogACXRecord) toggles.push("allow-acx-logs");
      if (!hasDefaultFeature && featureFlags.length > 0 && toggles.length === 0) return;

      const params: AWS.S3.Types.GetObjectRequest = {
        Bucket: srcBucket,
        Key: srcKey,
      };

      if (!this.params?.S3) {
        ctx.logger.error("ACxScraper missing S3 in params dependencies");
        return;
      }

      const s3 = new this.params.S3({ region: ctx.config.region });
      const stream = s3.getObject(params).createReadStream();
      const verificationSummary: IVerificationSummary = {};

      const spend: IOrganizationSpend = await ACxRecordScraper.scrape({
        ctx,
        stream,
        triggers: Service.triggers,
        toggles,
        onError: (errorMessage: string, meta?: unknown) => {
          ctx.logger.error(errorMessage, meta);
        },
        onSummary: (data: IExpenseSummary) => {
          //this feeds into expense-verifier
          // Make sure the card is in this environment before publishing
          if (data.env === ctx.env) {
            ctx.logger.info("Found Expense summary", data);
            const summaryKey = `${data.idMatchNumber}-${data.approvalCode}`;
            // omitting unnecessary data to reduce message size
            // omitted fields are not used for expense validation
            (verificationSummary[summaryKey] ??= []).push(
              _.omit(data, ["product", "level2Data", "receiptData"]) as IExpenseSummary,
            );
          }
        },
        onFound: async (data: ISmartReceiptsRecord) => {
          // this feeds into expense-correlator
          // Make sure the card is in this environment before publishing
          if (data.env === ctx.env) {
            const env = ctx.env === "prod" ? "" : "_" + ctx.env;
            data.s3URI = `s3://cid-credit-statements${env}/ac29/${fileName}`;
            ctx.logger.info("Found Expense augmentation data", data);
            await Service.enqueueLevel2TxnData(ctx, data);
          } else {
            // TODO: Consider changing this to verbose before deploying to prod
            ctx.logger.info("Card not in org for Expense augmentation data", { data });
          }
        },
      });
      ctx.logger.info(`Processed item ${srcKey} from bucket ${srcBucket}`, { spend });

      const entries = Object.entries(verificationSummary);
      if (entries.length) {
        const publisher = this.getOrCreateVerifyPublisher(ctx);
        const verificationBatches = arrayToChunks(entries, 25).map((chunk) =>
          chunk.reduce<IVerificationSummary>(
            (batch, [key, summaries]) => ((batch[key] = summaries), batch),
            {},
          ),
        );

        const results = await Promise.allSettled(
          [...verificationBatches, spend].map((item) => publisher.publish(item)),
        );

        ctx.logger.info(`Published data from item ${srcKey} from bucket ${srcBucket}`, { results });
      }
    } catch (error) {
      ctx.logger.error(`Error processing ${srcKey} in bucket ${srcBucket}`, { error });
      throw error;
    }
  }

  async getOrganizationByAccountCode(accountCode: string, ctx): Promise<IOrganization | null> {
    const request = getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "POST",
      `/v3.0/search/{accountCode}/private`,
      ctx,
    );
    request.pathParams = { accountCode };

    const org: IOrganization = await request.send().catch((err) => {
      ctx.logger.warn(`Could not get org by accountCode ${accountCode}.`, err);
      return null;
    });
    return org;
  }

  public static transactionQueue(ctx: IContext): QueueProducerService {
    if (!Service._transactionQueue) {
      Service._transactionQueue = new QueueProducerService(ctx);
    }
    return Service._transactionQueue;
  }

  static async enqueueLevel2TxnData(ctx: IContext, rawMessage: any) {
    ctx.logger.verbose("Adding the message to queue:", { rawMessage });
    const transactionId = `${rawMessage.cardToken}|${rawMessage.idMatchNumber}|${rawMessage.approvalCode}|${rawMessage.type}`;
    rawMessage.dedupID = transactionId;
    return await Service.transactionQueue(ctx).enqueueRawMessage(rawMessage, QueueType.Level2Data);
  }
}
