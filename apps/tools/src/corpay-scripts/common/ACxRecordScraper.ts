import type stream from "stream";
import { Decimal } from "decimal.js";
import _ from "lodash";

import type {
  ILevel2Airfare,
  ILevel2ForEx,
  ILevel2Hotel,
  ILevel2Rail,
  ILevel2Rental,
} from "@core/center-sdk";
import type {
  IACxCardRecord,
  IACxMerchantRecord,
  IACxProductDetailRecord,
  IACxRecordBase,
  IACxSummaryRecord,
} from "@core/comdata";

import { ACxStreamReader } from "./ACxStreamReader";

export type IExpenseSummary = {
  approvalCode: number;
  card: {
    cardToken: string;
    last4: string;
    customerID?: string;
    employeeID?: string;
    env?: string;
    firstName?: string;
    lastName?: string;
    misc1?: string;
    misc2?: string;
    userID?: string;
  };
  controlNumber: number;
  idMatchNumber: string;
  internalTransactionNumber: string;
  level2Data: ILevel2Data;
  postedDateTime: string;
  product: ISummaryProduct[];
  transactionDateTime: string;
  type: "Debit" | "Credit";
  ID?: string;
  amountDue?: number;
  merchant?: {
    acquirerID: string;
    addressLine1: string;
    addressLine2: string;
    city: string;
    mcc: string;
    name: string;
    postalCode: string;
    state: string;
  };
  orgID?: string;
  pos?: {
    acceptLocation: string;
    acceptorId: string;
  };
};
export type ILevel2Data = {
  airfare?: ILevel2Airfare[];
  forex?: ILevel2ForEx;
  hotel?: ILevel2Hotel[];
  rail?: ILevel2Rail[];
  rental?: ILevel2Rental[];
};
export type ISummaryProduct = {
  goodsOrServices: "Goods" | "Services";
  price: number;
  total: number;
  description?: string;
  quantity?: number;
  unitOfMeasure?: string;
};

export type LineTrigger = {
  fn: (r: IACxRecordBase, l: IExpenseSummary) => any;
  isMany: boolean;
  isRoot: boolean;
  path: string;
  featureFlag?: string;
};

export type IContext = {
  env: string;
  logger: {
    info: (msg: string) => void;
    verbose: (msg: string) => void;
  };
};

export class ACxRecordScraper {
  public static toPennies(amount: string, isCredit: boolean): number | undefined {
    if (_.isNil(amount)) return undefined;

    const pennies = new Decimal(amount).times(100).trunc().toNumber();

    return isCredit && pennies !== 0 ? -pennies : pennies;
  }

  public static async scrape({
    ctx,
    stream,
    triggers,
    onFound,
  }: {
    ctx: IContext;
    onFound: (o: IExpenseSummary) => Promise<void>;
    stream: stream.Readable;
    triggers: Record<number, LineTrigger>;
  }): Promise<void> {
    let lastRoot: any = null;
    let summary: IExpenseSummary;
    let startDate: string;
    let endDate: string;

    await ACxStreamReader.parse(stream, async (err: any, entry: IACxRecordBase): Promise<void> => {
      if (err) {
        return;
      }
      const type = Number(entry.RecordIdentifier);
      ctx.logger.verbose(`Read record of type ${type}`);
      const summaryCount = 0;
      switch (Number(entry.RecordIdentifier)) {
        case 1001: {
          const record = entry as IACxSummaryRecord;
          const amountDue = this.toPennies(record.TotalAmountDueNet, record.CreditOrDebit === "C");

          if (!startDate || record.PostedDate < startDate) {
            startDate = record.PostedDate;
          }
          if (!endDate || record.PostedDate > endDate) {
            endDate = record.PostedDate;
          }

          if (summary?.idMatchNumber) {
            await onFound(summary);
          }

          const cardNumber = record.CardNumber;

          summary = {
            controlNumber: record.ControlNumber,
            card: {
              cardToken: record.CardToken,
              last4: cardNumber.slice(-4),
            },

            idMatchNumber: record.IDMatchNumber,
            internalTransactionNumber: record.InternalTransactionNumber,
            approvalCode: record.BankcardAuthorizationNumber,
            transactionDateTime: `${record.TransactionDate} ${record.TransactionTime}`,
            postedDateTime: `${record.PostedDate} ${record.PostedTime}`,
            amountDue,
            type: record.CreditOrDebit === "D" ? "Debit" : "Credit",
            product: [],
            level2Data: {},
          };
          summary["transactionID"] = record.TransactionIdentifier;
          break;
        }
        case 1002: {
          if (summaryCount === 0) {
            const record = entry as IACxMerchantRecord;
            summary.merchant = {
              addressLine1: record.MerchantAddress1,
              addressLine2: record.MerchantAddress2,
              city: record.MerchantCity,
              state: record.MerchantStateOrProvince,
              postalCode: record.MerchantPostalCode,
              acquirerID: record.MasterCardAcquirer,
              name: record.MerchantName,
              mcc: record.MasterCardCategoryCodeMCC,
            };
            summary.pos = {
              acceptLocation: "",
              acceptorId: record.MasterCardAcceptor,
            };
          }
          break;
        }
        case 1003: {
          if (summaryCount === 0) {
            const record = entry as IACxCardRecord;
            summary.card.customerID = record.CustomerID;
            summary.card.employeeID = record.CardAssignedEmployeeNumber;
            summary.card.firstName = record.CardAssignedFirstName;
            summary.card.lastName = record.CardAssignedLastName;
            const [env, userID] = `${record.Misc1 || ""}${record.Misc2 || ""}`
              .toLowerCase()
              .split(":");
            summary.card.env = env;
            summary.card.userID = userID;
            summary.card.misc1 = record.Misc1;
            summary.card.misc2 = record.Misc2;
          }
          break;
        }
        case 1006: {
          if (summaryCount === 0) {
            const record = entry as IACxProductDetailRecord;
            const product: ISummaryProduct = {
              description: record.ProductDescription,
              quantity: Number(record.ProductQuantity),
              price:
                record.CreditOrDebit === "D"
                  ? Number(record.ProductPriceNetDue)
                  : -record.ProductPriceNetDue,
              total:
                record.CreditOrDebit === "D"
                  ? Number(record.ProductTotalCostNetDue)
                  : -record.ProductTotalCostNetDue,
              unitOfMeasure: record.UnitOfMeasure,
              goodsOrServices: record.TypeOfSupply == 0 ? "Goods" : "Services",
            };
            summary.product.push(product);
          }
          break;
        }
        case 9999: {
          if (summary) {
            await onFound(summary);
          }
          return;
        }
      }
      const trigger = triggers[type];
      if (trigger) {
        const data = trigger.fn(entry, summary);
        if (data) {
          const extraData = trigger.isRoot ? summary.level2Data : lastRoot;
          if (trigger.isMany) {
            if (extraData[trigger.path]) {
              extraData[trigger.path].push(data);
            } else {
              extraData[trigger.path] = [data];
            }
          } else {
            extraData[trigger.path] = data;
          }

          if (trigger.isRoot) {
            lastRoot = data;
          }
        }
      }
    });
  }
}
