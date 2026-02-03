import type { IContext } from "@core/common";

export type IRates = Record<string, number>;

export type OpenExchangeRatesOptions = {
  app_id: string;
};

export type IOpenExchangeRatesClient = {
  base: string;
  historical(date: string, ctx: IContext): Promise<IRates>;
};

// This doesn't really belong here, but part of play
export type MapLike<T, V> = {
  clear(): void;
  get(key: T): V | undefined;
  has(key: T): boolean;
  set(key: T, value: V): any;
};

type CurrencyCode = string;

export type ICIDCurrency = {
  ID: string;
  code: CurrencyCode; // e.g. USD
  namePlural: string;
  symbol: string;
  decimalSeparator?: string;
  exchangeRate?: number;
  thousandsSeparator?: string;
};
