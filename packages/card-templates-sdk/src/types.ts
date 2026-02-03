import type { CardBehavior, TCardBehaviorProfile } from "@core/cards-sdk";
import type { MCC, ValidMCC } from "@core/merchants-sdk";

export const NO_TEMPLATE = "No template";

export const ControlType = {
  spendingLimit: "spendingLimit",
  allow: "allow",
  deny: "deny",
};
export type TControlType = (typeof ControlType)[keyof typeof ControlType];

export type SelectedMccGroup = {
  /** Corpay group id example: 30001 */
  ID: string;
  /** Corpay group name example: fuel */
  code: string;
};

export type DBLimitRule = {
  cardLimit?: number;
  dailyLimit?: number;
  mccGroups?: SelectedMccGroup[];
  /** We store mccs as a string of comma-separated values: "1234,2345,3456,4566"  */
  mccs?: string;
  transactionLimit?: number;
};

/**
 * Represents the schema for DynamoDB storage of card templates.
 * This type is specific to the DynamoDB schema and does not reflect the API schema.
 */
export type ICardTemplatesSchema = {
  "GSI1-SK": string;
  "GSI2-SK": string;
  PK: string;
  SK: string;
  areRulesEnabled: boolean;
  createdAt: string;
  isDefault: boolean;
  modifiedAt: string;
  name: string;
  type: keyof typeof CardBehavior;
  cadence?: string;
  cardLimit?: number;
  dailyLimit?: number;
  description?: string;
  limitRules?: DBLimitRule[];
  restrictionExcludedMccs?: string;
  restrictionMccGroups?: string;
  restrictionMccs?: string;
  restrictionType?: "allow" | "deny";
  transactionLimit?: number;
};

export type MccPickerListItem = MCC & {
  disabledReason?: string;
  isDisabled?: boolean;
};

export type MccPickerDict = {
  ID: string;
  code: string;
  mccs: MccPickerListItem[];
  name: string;
  disabledReason?: string;
  expanded?: boolean;
  isDisabled?: boolean;
};

export type BaseMerchantRule = {
  /** Groups explicitly selected */
  mccGroups: SelectedMccGroup[];
  /** Individual MCCs explicitly selected from groups that were NOT selected */
  mccs: ValidMCC[];
};

export type MerchantRestrictionRule = BaseMerchantRule & {
  controlType: "allow" | "deny";
};

export type MerchantLimitRule = BaseMerchantRule & {
  cardLimit: number;

  controlType: "spendingLimit";
  dailyLimit?: number;
  transactionLimit?: number;
};

export type CardMerchantRules = {
  /**
   * Enable/disable merchant rules for this CardTemplate.
   */
  enabled: boolean;
  /**
   * Users are allowed to specify as many LimitRule entries as
   * they need to (e.g. different limits for different MCCs).
   */
  limit?: MerchantLimitRule[];
  /**
   * Users are only allowed to have zero or one instance of a
   * RestrictionRule: no restriction, allow, deny.
   */
  restrict?: MerchantRestrictionRule;
};

export type TUpdateableTemplate = Omit<TCardBehaviorProfile, "cardLimit"> & {
  isDefault: boolean;
  name: string;
  /**
   * Override TCardBehaviorProfile.cardLimit here to make it optional.
   * It's possible for a template to only control MCC limits and leave
   * overall limits up to each card.
   */
  cardLimit?: number | undefined;
  description?: string;
  rules?: CardMerchantRules;
};

export type TCreateableTemplate = TUpdateableTemplate;

export type CardTemplate = TUpdateableTemplate & {
  ID: string;
  createdAt: string;
  modifiedAt: string;
  orgID: string;
};
