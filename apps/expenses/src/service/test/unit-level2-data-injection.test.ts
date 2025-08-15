import { describe, expect, it } from "vitest";

import { ForeignCurrencyClient } from "@core/currency";

import { Level2DataEnrichment } from "../Level2DataEnrichment";
import { mockCtx as ctx, setup } from "./setup-unit-tests";

describe("Level2 Data Injection", { timeout: 60000 }, () => {
  setup();

  it("Should transform level2 forEx data correctly", () => {
    // level2Data is `(foreignAmount * exchangeRate) + crossBorderFee = postedAmount`
    const forex = {
      foreignCurrencyCode: "CAD",
      billingCurrencyCode: "USD",
      crossBorderFee: 100,
      exchangeRate: 0.75,
      foreignAmount: 2000,
      postedAmount: 1600,
    };

    const expected = {
      originatingCurrency: {
        name: forex.foreignCurrencyCode,
        amountRaw: forex.foreignAmount,
      },
      billingCurrency: {
        name: forex.billingCurrencyCode,
        amountRaw: forex.postedAmount - forex.crossBorderFee,
        amountTotal: forex.postedAmount,
        crossBorderFee: forex.crossBorderFee,
      },
      exchangeRate: forex.exchangeRate,
    };

    const fields = Level2DataEnrichment.level2ToForExFields(forex);
    expect(fields).to.deep.equal(expected);
  });

  it("Should enrich forEx fields correctly", async () => {
    const forex = {
      originatingCurrency: {
        name: "CAD",
        amountRaw: 2000,
      },
      billingCurrency: {
        name: "USD",
        amountRaw: 1500,
        amountTotal: 1600,
        crossBorderFee: 100,
      },
      exchangeRate: 0.75,
    };

    const fields = await Level2DataEnrichment.enrichForEx(ctx, forex, false);

    // @ts-expect-error TS2345
    const cad = await ForeignCurrencyClient.getCurrencyBy(ctx, "CAD", null, null);
    // @ts-expect-error TS2345
    const usd = await ForeignCurrencyClient.getCurrencyBy(ctx, "USD", null, null);
    const expected = {
      originatingCurrency: {
        name: cad.code,
        amountRaw: 2000,
        symbol: cad.symbol,
        namePlural: cad.namePlural,
        crossBorderFee: Math.round(133.33333), // the code rounds to whole numbers, so we should, too
        amountTotal: Math.round(2000 + 133.33333),
        decimalSeparator: cad.decimalSeparator,
        thousandsSeparator: cad.thousandsSeparator,
        // decimalDigits: undefined, // TODO
      },
      billingCurrency: {
        name: usd.code,
        amountRaw: 1500,
        amountTotal: 1600,
        crossBorderFee: 100,
        symbol: usd.symbol,
        namePlural: usd.namePlural,
        decimalSeparator: usd.decimalSeparator,
        thousandsSeparator: usd.thousandsSeparator,
        // decimalDigits: undefined, // TODO
      },
      exchangeRate: 0.75,
    };
    expect(fields).to.deep.equal(expected);
  });
});
