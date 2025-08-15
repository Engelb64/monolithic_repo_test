import _ from "lodash";

import {
  type IExpense,
  type IExpenseSummary,
  type IForExDetails,
  type ILevel2Data,
  type ILevel2ForEx,
} from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { ForeignCurrencyClient } from "@core/currency";
import { isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { isRetryableMongoError } from "@core/mongo";

import { Expenses } from "./Expenses";
import { RepositoryProvider } from "./repository/RepositoryProvider";

export class Level2DataEnrichment {
  private static _instance: Level2DataEnrichment;

  public static getInstance(): Level2DataEnrichment {
    if (!Level2DataEnrichment._instance) {
      Level2DataEnrichment._instance = new Level2DataEnrichment();
    }

    return Level2DataEnrichment._instance;
  }

  public async onLevel2DataEvent(ctx: IContext, event: IDBEventItem): Promise<void> {
    if (event.entityType != "expense") {
      // HTTP 720 https://github.com/joho/7XX-rfc
      // Seriously, this shouldn't happen. It means someone broke something in API.onReceiveEventBusEvent
      ctx.logger.error(
        `Someone passed a(n) ${event.entityType}.${event.eventType} event to Level2DataEnrichment. Go fix the code.`,
      );
      return;
    }
    // orgID should already be set in ctx, but check again just in case something is off.
    const orgID = event.key;
    if (ctx.user.orgID != orgID) {
      ctx.logger.error("mismatched orgID passed to onLevel2DataEvent from onReceiveEventBusEvent", {
        eventOrgID: orgID,
        ctxOrgID: ctx.user.orgID,
      });
      ctx.user.orgID = orgID;
    }

    const eventBody: IExpenseSummary = event.data;
    const level2Data: ILevel2Data = _.get(event.data, "level2Data");

    ctx.logger.verbose("Received level2Data event", { event: event.data });

    // Travel-related values are handled in TravelDataEnrichment, so this method now only
    // needs to care about forex data.
    // TODO: reconsider all of this as part of https://centerid.atlassian.net/browse/TRAV-218
    if (_.isEmpty(eventBody?.level2Data?.forex)) {
      ctx.logger.verbose("skipping level2Data event with no forex values");
      return;
    }

    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID: eventBody.ID!,
        });

        if (!expense?.ID) {
          // Not found. Most likely a reversed/deleted expense that still received overnight level2 data.
          ctx.logger.warn("Failed to identify an expense for level2 data", {
            expenseID: eventBody.ID,
          });
          return;
        }

        if (orgID != expense.orgID) {
          ctx.logger.error("expense eventbus event with mismatched orgID", { event });
          return;
        }

        // @ts-expect-error TS2345
        let fieldsForEx = Level2DataEnrichment.level2ToForExFields(level2Data.forex);
        fieldsForEx = await Level2DataEnrichment.enrichForEx(ctx, fieldsForEx);

        // enrich splits with forex when Forex info comes in after user splits expense
        if (expense?.splits?.length && ctx.user.hasToggle("forms.splits.forex")) {
          let totalOriginatingAmountInSplits = 0;
          let totalBillingAmountInSplits = 0;

          for (let i = 0; i < expense.splits.length; i++) {
            const split = expense.splits[i];
            const splitForEx = _.cloneDeep(fieldsForEx);
            // @ts-expect-error TS18048
            splitForEx.billingCurrency.crossBorderFee = 0;
            // @ts-expect-error TS18048
            splitForEx.billingCurrency.amountRaw = split.amount;
            // @ts-expect-error TS18048
            splitForEx.billingCurrency.amountTotal =
              // @ts-expect-error TS18048
              split.amount + splitForEx.billingCurrency.crossBorderFee;
            // @ts-expect-error TS18048
            totalBillingAmountInSplits += splitForEx.billingCurrency.amountRaw;

            splitForEx.originatingCurrency.amountRaw =
              i === expense.splits.length - 1 && totalBillingAmountInSplits === expense.amount
                ? // @ts-expect-error TS18048
                  fieldsForEx.originatingCurrency.amountTotal - totalOriginatingAmountInSplits
                : // @ts-expect-error TS18048
                  Math.round(split.amount / splitForEx.exchangeRate);

            totalOriginatingAmountInSplits += splitForEx.originatingCurrency.amountRaw;
            splitForEx.originatingCurrency.crossBorderFee = 0;
            delete splitForEx.originatingCurrency.amountTotal;

            // @ts-expect-error TS2769
            _.set(split, "fields.forex", splitForEx);
          }
        }
        await Level2DataEnrichment.writeUpdatedForExFields(ctx, expense, fieldsForEx);
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }

  public static async writeUpdatedForExFields(
    ctx: IContext,
    expense: IExpense,
    fieldsForEx: IForExDetails,
  ): Promise<void> {
    const data: { ID: string; fields: { forex: IForExDetails } } = {
      ID: expense.ID,
      fields: {
        forex: fieldsForEx,
      },
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID!,
      eventType: "update",
      data,
      snapshot: expense,
    });
  }

  /**
   * Transposes Level2 forEx data into our own format. This can then be passed to
   * enrichForEx() to fill it out with additional properties.
   *
   * Be aware that we only receive postedAmount, crossBorderFee, and exchangeRate
   * from ComData. The foreign amount is actually calculated by us in `acxscraper`
   * via: `Math.trunc((postedAmount - crossBorderFee) / exchangeRate) = foreignAmount`
   */
  public static level2ToForExFields(forex: ILevel2ForEx | ILevel2ForEx[]): IForExDetails {
    const forexItem = Array.isArray(forex) ? forex[0]! : forex;
    return {
      originatingCurrency: {
        name: forexItem.foreignCurrencyCode,
        amountRaw: forexItem.foreignAmount,
      },
      billingCurrency: {
        name: forexItem.billingCurrencyCode,
        amountRaw: forexItem.postedAmount - forexItem.crossBorderFee,
        amountTotal: forexItem.postedAmount,
        crossBorderFee: forexItem.crossBorderFee,
      },
      exchangeRate: forexItem.exchangeRate,
    };
  }

  /**
   * Enriches foreign exchange data with additional details about the currencies, and ensures some values
   * are pre-calculated so the client doesn't have to do so.
   *
   * Make sure to set preferOriginating to true for OOP expenses.
   */
  public static async enrichForEx(
    ctx: IContext,
    forexData: IForExDetails,
    preferOriginating = false,
  ): Promise<IForExDetails> {
    const enriched: IForExDetails = _.cloneDeep(forexData);

    // We need a certain amount of data in order to enrich it.
    if (
      !enriched?.exchangeRate ||
      !enriched.originatingCurrency.name ||
      !enriched.billingCurrency?.name
    ) {
      return enriched;
    }

    // Fill in (or update) the static details about the originating currency
    const foreignCurrencyCode = forexData.originatingCurrency.name; // yes, "code" is stored in "name"
    let foreignCurrency;
    try {
      foreignCurrency = await ForeignCurrencyClient.getCurrencyBy(
        ctx,
        foreignCurrencyCode,
        // @ts-expect-error TS2345
        null,
        null,
      );
    } catch (err) {
      const errMsg = `Error in getting the originating currency ${foreignCurrencyCode} on ${new Date().toISOString()}`;
      ctx.logger.error(errMsg, { error: err });
      throw new Error(errMsg);
    }
    if (foreignCurrency) {
      enriched.originatingCurrency.symbol = foreignCurrency.symbol;
      enriched.originatingCurrency.namePlural = foreignCurrency.namePlural;
      enriched.originatingCurrency.decimalSeparator = foreignCurrency.decimalSeparator;
      enriched.originatingCurrency.thousandsSeparator = foreignCurrency.thousandsSeparator;
    } else {
      ctx.logger.error("Can't find currency for currency code:", { foreignCurrencyCode });
    }

    // Fill in (or update) the static details about the billing currency
    // @ts-expect-error TS18048
    const billingCurrencyCode = forexData.billingCurrency.name; // yes, "code" is stored in "name"
    let billingCurrency;
    try {
      billingCurrency = await ForeignCurrencyClient.getCurrencyBy(
        ctx,
        billingCurrencyCode,
        // @ts-expect-error TS2345
        null,
        null,
      );
    } catch (err) {
      const errMsg = `Error in getting the billing currency ${billingCurrencyCode} on ${new Date().toISOString()}. Originating currency is ${foreignCurrencyCode}`;
      ctx.logger.error(errMsg, { error: err });
      throw new Error(errMsg);
    }
    if (billingCurrency) {
      enriched.billingCurrency.symbol = billingCurrency.symbol;
      enriched.billingCurrency.namePlural = billingCurrency.namePlural;
      enriched.billingCurrency.decimalSeparator = billingCurrency.decimalSeparator;
      enriched.billingCurrency.thousandsSeparator = billingCurrency.thousandsSeparator;
    } else {
      ctx.logger.error("Can't find currency for currency code:", { billingCurrencyCode });
    }

    // Now we can enrich the rest of the data, either by preferring the foreign info (generally for OOP) or the billing info (level2)
    // Note that the  data is: foreignAmount * exchangeRate = postedAmount + crossBorderFee
    if (preferOriginating) {
      if (!enriched.originatingCurrency.crossBorderFee) {
        enriched.originatingCurrency.crossBorderFee = 0;
      }
      enriched.billingCurrency.crossBorderFee = Math.round(
        enriched.originatingCurrency.crossBorderFee * enriched.exchangeRate,
      ); // multiply originating by exchange rate!
      enriched.billingCurrency.amountTotal =
        enriched.billingCurrency.amountRaw + enriched.billingCurrency.crossBorderFee;
    } else {
      if (!enriched.billingCurrency.crossBorderFee) {
        enriched.billingCurrency.crossBorderFee = 0;
      }
      enriched.originatingCurrency.crossBorderFee = Math.round(
        enriched.billingCurrency.crossBorderFee / enriched.exchangeRate,
      ); // divide billing by exchange rate!
      enriched.originatingCurrency.amountTotal =
        enriched.originatingCurrency.amountRaw + enriched.originatingCurrency.crossBorderFee;
    }

    return enriched;
  }
}
