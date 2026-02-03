declare module '@core/ui-legacy/utils' {
  export const convertToDollars: (value: number, precision: number = 4) => number;

  export const convertToPennies: (value: number, precision: number = 0) => number;

  export const formatNumber: (params: { suffix: string, value: number; }) => number;

  export const generateRandomString: (prefix: string = 'random') => string;
}
