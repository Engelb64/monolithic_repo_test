import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { getCtx, Time, type IContext } from "@core/common";

import {
  ForeignCurrencyClient,
  FutureDateError,
  InvalidFormatError,
  NoOpenExchangeRatesClientError,
} from "../ForeignCurrencyClient";
import type { IOpenExchangeRatesClient, IRates } from "../types";
import { MockOXRClient } from "./MockOXRClient";
import { NodeCacheWrapper } from "./NodeCacheWrapper";

let mockOXR: IOpenExchangeRatesClient;

describe("ForeignCurrencyClient", function () {
  let historicalSpy: MockInstance;
  beforeEach(() => {
    mockOXR = new MockOXRClient();
    historicalSpy = vi.spyOn(mockOXR, "historical");
  });

  afterEach(function () {
    historicalSpy.mockRestore();
  });
  const ctx: IContext = getCtx();
  it("should use USD as base currency by default", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    expect(client.baseCurrency).to.be.equal("USD");
  });

  it.skip("should be able to look up its own secret", async () => {
    // This should be using mock and not requiring aws secrets. Chris can you take a look at this? Making this skip for now.
    const secret = await ForeignCurrencyClient.getSecret(ctx.config?.region || "");
    expect(secret).to.exist;
  });

  it("should be able to inject a cache", async () => {
    const cache = new Map<string, IRates>();
    const client = await ForeignCurrencyClient.create(ctx, mockOXR, cache);
    const val = await client.exchange("2021-08-04", 100, "USD", "EUR", ctx);
    expect(val).to.approximately(84.47, 0.01);
    expect(cache.has("2021-08-04")).to.be.true;
  });

  it("should have a base currency setter", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    client.baseCurrency = "EUR";
    expect(client.baseCurrency).to.equal("EUR");
  });

  it("should complain if try to set unknown currency", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    expect(() => (client.baseCurrency = "EURO")).to.throw();
  });

  it("should get exchange rates", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    const val = await client.getExchangeRate("2021-08-04", "EUR", ctx);
    expect(val).to.be.approximately(0.844, 0.01);
  });

  it("should exchange rates", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    const val = await client.exchange("2021-08-04", 100, "USD", "EUR", ctx);
    expect(val).to.approximately(84.47, 0.01);
  });

  it("should exchange rates even if stored in different base", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    client.baseCurrency = "CAD";
    const val = await client.exchange("2021-08-04", 100, "USD", "EUR", ctx);
    expect(val).to.approximately(84.47, 0.01);
  });

  it("should take advantage of caching by date", async () => {
    const cache = new Map<string, IRates>();
    const client = await ForeignCurrencyClient.create(ctx, mockOXR, cache);
    const val = await client.exchange("2021-08-04", 100, "USD", "EUR", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(1);

    expect(val).to.approximately(84.47, 0.01);
    await client.exchange("2021-08-04", 100, "USD", "CAD", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(1);

    await client.exchange("2021-08-05", 100, "USD", "CAD", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(2);
  });

  it("should be able to take an instance of NodeCacheWrapper", async () => {
    const cache = new NodeCacheWrapper<IRates>();
    const client = await ForeignCurrencyClient.create(ctx, mockOXR, cache);
    const val = await client.exchange("2021-08-04", 100, "USD", "EUR", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(1);
    expect(val).to.approximately(84.47, 0.01);
    await client.exchange("2021-08-04", 100, "USD", "CAD", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(1);
    await client.exchange("2021-08-05", 100, "USD", "CAD", ctx);
    expect(historicalSpy).toHaveBeenCalledTimes(2);
  });

  it.skip("should get exchange rate for a single currency", async () => {
    // This should be using mock and not requiring aws secrets. Chris can you take a look at this? Making this skip for now.
    const currencyObject = await ForeignCurrencyClient.getCurrencyBy(
      ctx,
      "EUR",
      "USD",
      "2021-08-04",
    );
    expect(currencyObject.exchangeRate).to.equal(1.1838);
  });

  it("should throw if cant create an underlying client", async () => {
    const newCtx: IContext = { ...ctx, config: { ...ctx.config, region: "" } };
    const promise = ForeignCurrencyClient.create(newCtx);
    await promise.then().catch((e) => expect(e).toBeInstanceOf(NoOpenExchangeRatesClientError));
  });

  it("should throw InvalidFormatError if date is in bad format", async () => {
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    const promise = client.exchange("04-08-2021", 100, "USD", "EUR", ctx);
    await promise.then().catch((e) => expect(e).toBeInstanceOf(InvalidFormatError));
  });

  it("should throw if date in the future", async () => {
    const date = new Date();
    date.setDate(date.getDate() + 2);
    const dateString = Time.normalizeDate(date.toISOString())!;
    const client = await ForeignCurrencyClient.create(ctx, mockOXR);
    const promise = client.exchange(dateString, 100, "USD", "EUR", ctx);
    await promise.then().catch((e) => expect(e).toBeInstanceOf(FutureDateError));
  });
});
