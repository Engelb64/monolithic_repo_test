export type DefaultApprover = {
  approverId: string | null;
  effectiveDate: string | null;
  fromEffectiveDate: boolean;
  orgId: string;
  userId: string;
  createdAt?: string;
  cronId?: string;
  id?: string;
  status?: DefaultApproverStatus;
  type?: DefaultApproverType;
  updatedAt?: string;
};

export type DefaultApproverStatus = "PENDING" | "PROCESSED" | "CANCELLED";

export type DefaultApproverType = "MANUAL" | "SCHEDULED";
