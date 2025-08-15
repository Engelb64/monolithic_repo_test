export type IRule = {
  actions: {
    action: string;
    value: string;
  }[];
  conditions: {
    operator: string;
  }[];
  description: string;
  if: string;
};
