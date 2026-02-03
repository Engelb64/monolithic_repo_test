export type ItemMap = Record<string, any>;

export type Service = "costCenters" | "expenseTypes" | "users";

export type IInjection = {
  IDName: string;
  injectName: string;
  injectValue: string | ((data: any) => string);
  path: string;
  service: Service;
  reqProps?: string[];
};
