export type IFlagGroup = {
  name: string;
  type: FlagGroupTypes;
};

export type IFlag = {
  ID: string;
  description: string;
  group: IFlagGroup;
  title: string;
  type: FlagTypes;
  isDeleted?: boolean;
};

export enum FlagTypes {
  AMOUNT_EXCEEDS_POLICY = "amountExceedsPolicy",
  EXCEEDS_ATTENDEE_LIMIT = "exceedsAttendeeLimit",
  DELINQUENT_APPROVAL = "delinquentApproval",
  DELINQUENT_SUBMISSION = "delinquentSubmission",
}

export enum FlagGroupTypes {
  POLICY_VIOLATION = "policyViolation",
  OVERDUE = "overdue",
}
