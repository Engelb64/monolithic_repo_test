import type stream from "stream";
import { Decimal } from "decimal.js";
import _ from "lodash";

import type {
  IExpenseSummary,
  IItemSummary,
  IOrganizationSpend,
  ISmartReceiptsRecord,
  ISummaryProduct,
  ITaxOrFee,
} from "@core/center-sdk";
import type {
  IACxAirlineTaxRecord,
  IACxCardRecord,
  IACxCorpPurchaseRecord,
  IACxCorpPurchaseTaxRecord,
  IACxHotelTaxRecord,
  IACxMerchantRecord,
  IACxProductDetailDiscountRebateRecord,
  IACxProductDetailRecord,
  IACxRecordBase,
  IACxRentalTaxRecord,
  IACxSummaryRecord,
  IACxTaxDetailRecord,
  IACxTrailerRecord,
} from "@core/comdata";
import { CIDError, type IContext } from "@core/common";

import { ACxStreamReader } from "./ACxStreamReader";

export type LineTrigger = {
  fn: (r: IACxRecordBase, l: IExpenseSummary) => any;
  isMany: boolean;
  isRoot: boolean;
  path: string;
  featureFlag?: string;
};

type TaxContainingRecord =
  | IACxTaxDetailRecord
  | IACxHotelTaxRecord
  | IACxRentalTaxRecord
  | IACxCorpPurchaseTaxRecord
  | IACxAirlineTaxRecord
  | IACxProductDetailRecord;

const decimalAmount: (value: string, creditOrDebit: string) => Decimal = (
  value: string,
  creditOrDebit: string,
) => {
  const amount = new Decimal(value);
  return creditOrDebit === "C" ? amount.negated() : amount;
};

export class ACxRecordScraper {
  private static getTaxes(record: TaxContainingRecord, isProduct = false): number {
    const numberOfTaxes = isProduct ? 4 : 7;
    let taxTotal = Number(record.TotalTaxAmount);

    if (!taxTotal) {
      for (let i = 1; i < numberOfTaxes; i++) {
        const currentTaxName = `TaxAmount${i}`;
        const currentTax = Number(record[currentTaxName]);

        if (currentTax && currentTax > 0) {
          taxTotal += currentTax;
        }
      }
    }

    return taxTotal;
  }

  public static toPennies(amount: string, isCredit: boolean): number {
    // @ts-expect-error TS2322
    if (_.isNil(amount)) return undefined;

    const pennies: Decimal = new Decimal(amount).times(100).round();
    return isCredit ? -pennies : Number(pennies);
  }

  public static async scrape({
    ctx,
    onError,
    onFound,
    onSummary,
    stream,
    triggers,
    toggles,
  }: {
    ctx: IContext;
    onError: (errorMessage: string, meta?: unknown) => void;
    onFound: (o: ISmartReceiptsRecord) => Promise<void>;
    onSummary: (o: IExpenseSummary) => void;
    stream: stream.Readable;
    toggles: string[];
    triggers: Record<number, LineTrigger>;
  }): Promise<IOrganizationSpend> {
    let lastRoot: any = null;
    let summary: ISmartReceiptsRecord & {
      receiptData: NonNullable<{
        discounts: ITaxOrFee[];
        items: IItemSummary[];
        subTotal: number;
        taxes: ITaxOrFee[];
        totalAmount: number;
      }>;
    };

    let startDate: string;
    let endDate: string;

    const toggleMap = toggles.reduce<Record<string, boolean>>(
      (map, obj) => ((map[obj] = true), map),
      {},
    );
    const canLogACXRecord = toggleMap["allow-acx-logs"];

    let orgSpend: IOrganizationSpend | undefined;

    await ACxStreamReader.parse(stream, onError, async (entry: IACxRecordBase): Promise<void> => {
      const type = Number(entry.RecordIdentifier);
      ctx.logger.verbose(`Read record of type ${type}`);
      if (canLogACXRecord) ctx.logger.info(`Read record of type ${type}`, { entry });
      let summaryCount = 0;
      switch (type) {
        case 1001: {
          const record = entry as IACxSummaryRecord;
          const amountDue = this.toPennies(record.TotalAmountDueNet, record.CreditOrDebit === "C");
          const dollarAmount = amountDue / 100;

          if (!startDate || record.PostedDate < startDate) {
            startDate = record.PostedDate;
          }
          if (!endDate || record.PostedDate > endDate) {
            endDate = record.PostedDate;
          }
          if (
            !!summary?.idMatchNumber &&
            summary.idMatchNumber === record.IDMatchNumber &&
            summary.approvalCode === record.BankcardAuthorizationNumber
          ) {
            if (!summary.amountDue) summary.amountDue = 0;
            summary.amountDue += amountDue;
            summaryCount++;
            summary.receiptData.totalAmount += dollarAmount;
          } else {
            // if end of products, post out to expense-corrlator/verifier and then clear out summary
            if (summary?.idMatchNumber) {
              await onFound(summary);
              onSummary(summary);
            }

            const cardNumber = record.CardNumber;

            summary = {
              controlNumber: record.ControlNumber,
              cardToken: record.CardToken,
              last4: cardNumber.slice(-4),
              orgID: ctx.user.orgID,
              idMatchNumber: record.IDMatchNumber,
              internalTransactionNumber: record.InternalTransactionNumber,
              approvalCode: record.BankcardAuthorizationNumber,
              transactionDateTime: `${record.TransactionDate} ${record.TransactionTime}`,
              postedDateTime: `${record.PostedDate} ${record.PostedTime}`,
              amountDue,
              type: record.CreditOrDebit === "D" ? "Debit" : "Credit",
              product: [],
              level2Data: {},
              receiptData: {
                discounts: [],
                items: [],
                subTotal: 0,
                taxes: [],
                totalAmount: dollarAmount,
              },
              expenseID: "",
              hasForex: false,
              isTravelRelated: false,
            };
          }

          break;
        }
        case 1002: {
          if (summaryCount === 0) {
            const record = entry as IACxMerchantRecord;
            summary.merchant = record.MerchantName;
            summary.location = `${record.MerchantCity}, ${record.MerchantStateOrProvince}`;
          }
          break;
        }
        case 1003: {
          if (summaryCount === 0) {
            const record = entry as IACxCardRecord;
            if (record.Misc1 && record.Misc2) {
              const segments: string[] = record.Misc1.split(":");
              if (segments && segments.length == 2) {
                // @ts-expect-error TS2532
                summary.env = segments[0].toLowerCase();
                summary.userID = `${segments[1]}${record.Misc2}`.toLowerCase();
              }
            }

            summary.firstName = record.CardAssignedFirstName;
            summary.lastName = record.CardAssignedLastName;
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
              tax: this.getTaxes(record, true),
            };
            summary.product.push(product);

            // currently redundant data but storing for smart-receipts generation
            // will preserve current expense-correlation and verification process above
            const item: IItemSummary = {
              description: record.ProductDescription,
              grossAmount:
                record.CreditOrDebit === "D"
                  ? Number(record.GrossTotalCost)
                  : -record.GrossTotalCost,
              quantity: Number(record.ProductQuantity),
              totalAmount:
                record.CreditOrDebit === "D"
                  ? Number(record.ProductTotalCostNetDue)
                  : -record.ProductTotalCostNetDue,
              taxAmount: this.getTaxes(record, true),
              discountAmount:
                record.CreditOrDebit === "D"
                  ? Number(record.RebateAmountNet)
                  : -record.RebateAmountNet,
              goodsOrServices: record.TypeOfSupply == 0 ? "Goods" : "Services",
              taxRate: Number(record.TotalTaxRate),
              unitOfMeasure: record.UnitOfMeasure,
              price:
                record.CreditOrDebit === "D"
                  ? Number(record.ProductPriceNetDue)
                  : -record.ProductPriceNetDue,
            };
            summary.receiptData.items.push(item);
          }
          break;
        }
        case 1011: {
          const record = entry as IACxCorpPurchaseRecord;
          if (record.CustomerCode) {
            summary.receiptData.customerCode = record.CustomerCode;
          }
          break;
        }
        case 2006: {
          const record = entry as IACxProductDetailDiscountRebateRecord;
          const discount: ITaxOrFee = {
            amount: record.ComdataDRAmount,
            description: record.ComdataDRGroupDescription + " for " + record.TransactionIdentifier,
            rate: record.ComdataDRRate,
          };
          summary.receiptData.discounts.push(discount);
          break;
        }
        case 3006: {
          //  providing entry for this trigger, but logs show that data wasn't useful
          // const record = entry as IACxProductDetail3Record;
          // ctx.logger.info("Received 3006 Product Detail 3 Record", { record });
          break;
        }
        case 9006: {
          const record = entry as IACxTaxDetailRecord;
          const tax: ITaxOrFee = {
            amount: this.getTaxes(record),
            description: "Total tax amount for " + record.TransactionIdentifier,
            rate: 0,
          };
          summary.receiptData.taxes.push(tax);
          break;
        }
        case 9009: {
          const record = entry as IACxHotelTaxRecord;
          const tax: ITaxOrFee = {
            amount: this.getTaxes(record),
            description: "Total tax amount for " + record.TransactionIdentifier,
            rate: 0,
          };
          summary.receiptData.taxes.push(tax);
          break;
        }
        case 9010: {
          const record = entry as IACxRentalTaxRecord;
          const tax: ITaxOrFee = {
            amount: this.getTaxes(record),
            description: "Total tax amount for " + record.TransactionIdentifier,
            rate: 0,
          };
          summary.receiptData.taxes.push(tax);
          break;
        }
        case 9011: {
          const record = entry as IACxCorpPurchaseTaxRecord;
          const taxAmount = this.getTaxes(record);

          if (taxAmount) {
            const tax: ITaxOrFee = {
              amount: taxAmount,
              description: "Total tax amount for " + record.TransactionIdentifier,
              rate: 0,
            };

            // usually we add all taxes to the array and then sum up all taxes to get total amount
            // in case of CorpPurchaseTaxRecord, it seems, it is already total tax amount
            // so we don't want to add it to other tax records, replacing those records instead
            summary.receiptData.taxes = [tax];
          }
          break;
        }
        case 9015: {
          const record = entry as IACxAirlineTaxRecord;
          const tax: ITaxOrFee = {
            amount: this.getTaxes(record),
            description: "Total tax amount for " + record.TransactionIdentifier,
            rate: 0,
          };
          summary.receiptData.taxes.push(tax);
          break;
        }
        case 9999: {
          if (summary) {
            await onFound(summary);
            onSummary(summary);
          }

          const record = entry as IACxTrailerRecord;
          const spendBase = decimalAmount(
            record.USDSpendRepresentedInBaseBillingCurrency,
            record.USDSpendRepresentedInBaseBillingCurrencyIndicator,
          );
          const spendOther = decimalAmount(
            record.NonUSDSpendRepresentedInBaseBillingCurrency,
            record.NonUSDSpendRepresentedInBaseBillingCurrencyIndicator,
          );
          const spendTotal = spendBase.plus(spendOther).times(100).round().toNumber();

          orgSpend = {
            orgID: ctx.user.orgID,
            env: ctx.env,
            fileType: record.FileType,
            startDate,
            endDate,
            spend: spendTotal,
            transactionCount: record.TransactionCount,
          };
          break;
        }
      }

      const trigger = triggers[type];
      // leave triggers from service.ts alone for now, merge them into this file eventually?
      if (trigger) {
        const data = trigger.fn(entry, summary);
        if (data) {
          summary.hasForex = true;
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

    if (!orgSpend) {
      throw new CIDError("Input file does not end with organization spend (9999) record");
    }

    return orgSpend;
  }
}
