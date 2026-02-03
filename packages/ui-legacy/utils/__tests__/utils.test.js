import { describe, expect, it } from "vitest";

import { nbsp } from "../currency";
import { convertToDollars, convertToPennies, formatNumber } from "../index";

describe("test convertToPennies", () => {
  it("should convert dollars to pennies", () => {
    expect(convertToPennies(288.4)).toBe(28840);
    expect(convertToPennies(0.1 * 0.2)).toBe(2);
    expect(convertToPennies(0.1 + 0.2)).toBe(30);
    expect(convertToPennies(0)).toBe(0);
  });

  it("should convert dollars to pennies and using precision", () => {
    expect(convertToPennies(288.4, 5)).toBe(28840);
    expect(convertToPennies(0.1 * 0.2, 4)).toBe(2);
    expect(convertToPennies(0.1 + 0.2, 10)).toBe(30);
    expect(convertToPennies(0, 3)).toBe(0);
  });
});

describe("convertToDollars", () => {
  it("should convert pennies to dollars", () => {
    expect(convertToDollars(28840)).toBe(288.4);
    expect(convertToDollars(30 * 0.1)).toBe(0.03);
    expect(convertToDollars(2)).toBe(0.02);
    expect(convertToDollars(0, 2)).toBe(0);
  });

  it("should convert pennies to dollars and using precision", () => {
    expect(convertToDollars(28840, 8)).toBe(288.4);
    expect(convertToDollars(30 * 0.1, 9)).toBe(0.03);
    expect(convertToDollars(2, 8)).toBe(0.02);
    expect(convertToDollars(0, 2)).toBe(0);
  });
});

describe("convertToDollars/convertToPennies", () => {
  it("should convert pennies to dollars and back properly in integer cases", () => {
    expect(
      [...Array.from({ length: 1000000 }).keys()].filter(
        (x) => convertToPennies(convertToDollars(x, 4), 0) !== x,
      ),
    ).toEqual([]);
  });

  it("should convert pennies to dollars and back properly using precision", () => {
    expect(
      [...Array.from({ length: 1000000 }).keys()]
        .map((x) => +`${Math.round(`${x * 0.01}e+6`)}e-6`)
        .filter((x) => convertToPennies(convertToDollars(x, 4), 2) !== x),
    ).toEqual([]);
  });

  it("should convert dollars to pennies and back properly using precision", () => {
    expect(
      [...Array.from({ length: 1000000 }).keys()]
        .map((x) => +`${Math.round(`${x * 0.001}e+6`)}e-6`)
        .filter((x) => convertToDollars(convertToPennies(x, 2), 4) !== x),
    ).toEqual([]);
  });
});

describe("formatNumber", () => {
  it("should format the number with currency based on local language", () => {
    expect(
      formatNumber({
        localLanguage: "es-es",
        value: -100,
        currencyCode: "USD",
        style: "currency",
      }),
    ).toBe(`-100,00${nbsp}US$`);
    expect(
      formatNumber({
        localLanguage: "en-CA",
        value: 100.346,
        currencyCode: "USD",
        style: "currency",
      }),
    ).toBe(`US$100.35`);
  });
  it("defaults local language to EN-USA if local language is not specified", () => {
    // defaults to en-US
    expect(
      formatNumber({
        value: 100.346,
        currencyCode: "USD",
        style: "currency",
      }),
    ).toBe(`$100.35`);
  });
});
