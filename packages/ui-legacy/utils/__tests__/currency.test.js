import { afterAll, describe, expect, it } from "vitest";

import { convertCurrencyToLocalLanguage, getDelimiters, nbsp } from "../currency";

describe("Currencies in browser locale languages", () => {
  it("when browser language is English-USA", () => {
    global.navigator.language = "en-US";
    expect(convertCurrencyToLocalLanguage("USD")).toBe("$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("CAD")).toBe("CA$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("AUD")).toBe("A$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`SGD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe("€1,234,567.89");
    expect(convertCurrencyToLocalLanguage("GBP")).toBe("£1,234,567.89");
    expect(convertCurrencyToLocalLanguage("JPY")).toBe("¥1,234,567.89");
    expect(convertCurrencyToLocalLanguage("INR")).toBe("₹1,234,567.89");
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`RMB${nbsp}1,234,567.89`);
  });
  it("when browser language is English-Canada", () => {
    global.navigator.language = "en-CA";
    expect(convertCurrencyToLocalLanguage("USD")).toBe("US$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("CAD")).toBe("$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("AUD")).toBe("A$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`SGD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe("€1,234,567.89");
    expect(convertCurrencyToLocalLanguage("GBP")).toBe("£1,234,567.89");
    expect(convertCurrencyToLocalLanguage("JPY")).toBe("JP¥1,234,567.89");
    expect(convertCurrencyToLocalLanguage("INR")).toBe("₹1,234,567.89");
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`RMB${nbsp}1,234,567.89`);
  });
  it("when browser language is French-Canada", () => {
    global.navigator.language = "fr-CA";
    expect(convertCurrencyToLocalLanguage("USD")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}$${nbsp}US`);
    expect(convertCurrencyToLocalLanguage("AUD")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}$${nbsp}AU`);
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}$${nbsp}SG`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}€`);
    expect(convertCurrencyToLocalLanguage("GBP")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}£`);
    expect(convertCurrencyToLocalLanguage("JPY")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}¥`);
    expect(convertCurrencyToLocalLanguage("INR")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}INR`);
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`1${nbsp}234${nbsp}567,89${nbsp}RMB`);
  });
  it("bROKEN When browser language is English-Australia", () => {
    global.navigator.language = "en-AU";
    expect(convertCurrencyToLocalLanguage("USD")).toBe(`USD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("CAD")).toBe(`CAD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("AUD")).toBe(`$1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`SGD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe(`EUR${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("GBP")).toBe(`GBP${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("JPY")).toBe(`JPY${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("INR")).toBe(`INR${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`RMB${nbsp}1,234,567.89`);
  });

  it("when browser language is English-Great Britain", () => {
    global.navigator.language = "en-GB";
    expect(convertCurrencyToLocalLanguage("USD")).toBe("US$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("CAD")).toBe("CA$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("AUD")).toBe("A$1,234,567.89");
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`SGD${nbsp}1,234,567.89`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe("€1,234,567.89");
    expect(convertCurrencyToLocalLanguage("GBP")).toBe("£1,234,567.89");
    expect(convertCurrencyToLocalLanguage("JPY")).toBe("JP¥1,234,567.89");
    expect(convertCurrencyToLocalLanguage("INR")).toBe("₹1,234,567.89");
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`RMB${nbsp}1,234,567.89`);
  });
  it("when browser language is German-Germany", () => {
    global.navigator.language = "de-DE";
    expect(convertCurrencyToLocalLanguage("USD")).toBe(`1.234.567,89${nbsp}$`);
    expect(convertCurrencyToLocalLanguage("CAD")).toBe(`1.234.567,89${nbsp}CA$`);
    expect(convertCurrencyToLocalLanguage("AUD")).toBe(`1.234.567,89${nbsp}AU$`);
    expect(convertCurrencyToLocalLanguage("SGD")).toBe(`1.234.567,89${nbsp}SGD`);
    expect(convertCurrencyToLocalLanguage("EUR")).toBe(`1.234.567,89${nbsp}€`);
    expect(convertCurrencyToLocalLanguage("GBP")).toBe(`1.234.567,89${nbsp}£`);
    expect(convertCurrencyToLocalLanguage("JPY")).toBe(`1.234.567,89${nbsp}¥`);
    expect(convertCurrencyToLocalLanguage("INR")).toBe(`1.234.567,89${nbsp}₹`);
    expect(convertCurrencyToLocalLanguage("RMB")).toBe(`1.234.567,89${nbsp}RMB`);
  });
  afterAll(() => {
    global.navigator.language = "en-US";
  });
});

describe("Get currency properties", () => {
  Object.defineProperty(global, "navigator", { value: { language: "en-US" }, configurable: true });
  it("position", () => {
    global.navigator.language = "fr-CA";
    expect(getDelimiters("USD").position).toBe("right");
    global.navigator.language = "en-AU";
    expect(getDelimiters("USD").position).toBe("left");
  });
  it("thousand delimiter", () => {
    global.navigator.language = "fr-CA";
    expect(getDelimiters("USD").thousandsSeparator).toBe(nbsp);
    global.navigator.language = "en-US";
    expect(getDelimiters("SGD").thousandsSeparator).toBe(",");
    global.navigator.language = "de-DE";
    expect(getDelimiters("USD").thousandsSeparator).toBe(".");
  });
  it("decimal delimiter", () => {
    global.navigator.language = "en-GB";
    expect(getDelimiters("USD").decimalSeparator).toBe(".");
    global.navigator.language = "fr-CA";
    expect(getDelimiters("USD").decimalSeparator).toBe(",");
  });
  it("symbol", () => {
    global.navigator.language = "fr-CA";
    expect(getDelimiters("USD").symbol).toBe("$US");
    global.navigator.language = "de-DE";
    expect(getDelimiters("CAD").symbol).toBe("CA$");
  });
  afterAll(() => {
    global.navigator.language = "en-US";
  });
});
