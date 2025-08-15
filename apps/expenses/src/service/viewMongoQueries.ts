import type { Document, Filter } from "mongodb";

import {
  APPROVED_STATUSES,
  REVIEWED_NOT_ARCHIVED_STATUSES,
  REVIEWED_STATUSES,
  SUBMITTED_STATUSES,
  UNSUBMITTED_STATUSES,
} from "@core/center-sdk";

import { ViewName } from "./Types";

export const hasSplits = { $expr: { $not: { $in: ["$_id.ID", "$splits.ID"] } } };
export const hasNoSplits = { $expr: { $in: ["$_id.ID", "$splits.ID"] } };
export const isASplit = { $expr: { $ne: ["$_id.ID", "$splits.ID"] } };
export const isNotASplit = { $expr: { $eq: ["$_id.ID", "$splits.ID"] } };

export const readyToViewOnExpenseHub = {
  $or: [{ isOOP: false }, { status: { $in: SUBMITTED_STATUSES } }],
};
export const readyToViewOnInsightsReport = {
  $or: [{ isOOP: false }, { status: { $in: REVIEWED_STATUSES } }],
};
export const readyToViewOnInsights = {
  $or: [
    { isOOP: false, isTransactionSettled: true },
    { isOOP: true, status: { $in: APPROVED_STATUSES }, rejectedDateTime: { $exists: false } },
  ],
};

export const viewQueries: Record<ViewName, Filter<Document>> = {
  [ViewName.FMUnsubmitted]: {
    $or: [
      {
        isOOP: false,
        status: { $in: UNSUBMITTED_STATUSES },
      },
      {
        isTransactionSettled: false,
        status: "submitted",
      },
    ],
  },
  [ViewName.FMInReview]: {
    status: "submitted",
    isTransactionSettled: true,
  },
  [ViewName.FMReviewed]: {
    status: { $in: REVIEWED_NOT_ARCHIVED_STATUSES },
  },
  [ViewName.FMArchived]: {
    status: "readyToPost",
  },
  [ViewName.FMAll]: readyToViewOnExpenseHub,
  [ViewName.InsightsAll]: readyToViewOnInsights,
  [ViewName.InsightsUnsubmitted]: {
    isOOP: false,
    isTransactionSettled: true,
    status: { $in: UNSUBMITTED_STATUSES },
  },
  [ViewName.InsightsInReview]: {
    isOOP: false,
    status: "submitted",
    isTransactionSettled: true,
  },
  [ViewName.InsightsReviewed]: {
    isTransactionSettled: true,
    rejectedDateTime: { $exists: false },
    status: { $in: REVIEWED_NOT_ARCHIVED_STATUSES },
  },
  [ViewName.InsightsArchived]: {
    isTransactionSettled: true,
    rejectedDateTime: { $exists: false },
    status: "readyToPost",
  },
};

export const flagQueries: Record<
  | "audit-cleared"
  | "audit-cleared-kpi"
  | "bubbles-split"
  | "bubbles-personal"
  | "flagged-expenses"
  | "flagged-expenses-kpi",
  Filter<Document>
> = {
  "audit-cleared-kpi": {
    $or: [
      {
        areSplitsInDraft: true,
        ...isASplit,
        "flags.group.type": { $ne: "policyViolation" },
      },
      {
        $or: [{ areSplitsInDraft: false }, isNotASplit],
        "splits.flags.group.type": { $ne: "policyViolation" },
        "splits.isPersonal": false,
      },
    ],
  },
  "flagged-expenses-kpi": {
    $or: [
      {
        areSplitsInDraft: true,
        ...isASplit,
        "flags.group.type": "policyViolation",
      },
      {
        $and: [
          {
            $or: [{ areSplitsInDraft: false }, isNotASplit],
          },
          {
            $or: [{ "splits.flags.group.type": "policyViolation" }, { "splits.isPersonal": true }],
          },
        ],
      },
    ],
  },
  "audit-cleared": {
    $and: [
      {
        $or: [
          {
            areSplitsInDraft: true,
            ...hasSplits,
            "flags.group.type": { $ne: "policyViolation" },
          },
          {
            $or: [{ areSplitsInDraft: false }, hasNoSplits],
            "splits.flags.group.type": { $ne: "policyViolation" },
            "splits.isPersonal": { $ne: true },
          },
        ],
      },
    ],
  },
  "flagged-expenses": {
    $and: [
      {
        $or: [
          {
            areSplitsInDraft: true,
            ...hasSplits,
            "flags.group.type": "policyViolation",
          },
          {
            $and: [
              {
                $or: [{ areSplitsInDraft: false }, hasNoSplits],
              },
              {
                $or: [
                  { "splits.flags.group.type": "policyViolation" },
                  { "splits.isPersonal": true },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  "bubbles-split": isASplit,
  "bubbles-personal": {
    $or: [{ areSplitsInDraft: false }, isNotASplit],
    "splits.isPersonal": true,
  },
};

export const getFlagQueriesByFilter = (filter: string | undefined) => ({
  ...(filter?.includes("[neq]:policyViolation") &&
    filter.includes("isPersonal[eq]:false") &&
    flagQueries["audit-cleared"]),
  ...(filter?.includes("[eq]:policyViolation") &&
    filter.includes("isPersonal[eq]:true") &&
    flagQueries["flagged-expenses"]),
});
