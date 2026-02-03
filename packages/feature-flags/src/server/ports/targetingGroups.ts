import type { UserSegment } from "launchdarkly-api-typescript";

export type TargetingGroups = {
  "mfa-beta": UserSegment;
  "protected-clients": UserSegment;
  "smart-receipts-disabled": UserSegment;
  "user-sanction-info-requested": UserSegment;
  "user-sanction-lock-enabled": UserSegment;
  "user-sanction-pending-verification": UserSegment;
};

export type TargetingGroup = keyof TargetingGroups;
