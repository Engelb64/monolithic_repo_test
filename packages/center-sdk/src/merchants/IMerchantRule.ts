/**
 * Rule schemas are mutually exclusive by type (e.g. can either be regex or eq), so
 * let's leverage typescript to help with that.
 */
export type IMerchantRuleSchema =
  | IRegexMerchantRuleSchema
  | IEqMerchantRuleSchema
  | IInMerchantRuleSchema;

type IBaseMerchantRuleSchema = {
  not: boolean;
};
type IRegexMerchantRuleSchema = {
  /** stringified version of a case-insensitive regular expression source, e.g. "^home.?depot" (all regex use hard-coded modifiers) */
  regex: string;
} & IBaseMerchantRuleSchema;
type IEqMerchantRuleSchema = {
  eq: string;
} & IBaseMerchantRuleSchema;
type IInMerchantRuleSchema = {
  in: string[];
} & IBaseMerchantRuleSchema;

export type IMerchantRule = {
  ID: string;
  // we can add other administrative properties here
  enabled: boolean;

  merchantID: string;

  weight: number;
  // These refer to the database record itself and are unlikely to be exposed via an API
  createdDateTime?: string;

  /** human-readable description, likely imported from original rules */
  description?: string;
  mcc?: IMerchantRuleSchema;

  // And then a list of properties the rule matches against. At least 1 of:
  name?: IMerchantRuleSchema;
  updatedDateTime?: string;
};
