import type { ExecutionResult, MutationFunctionOptions, OperationVariables } from "react-apollo";

import type { TCadence } from "@core/cards-sdk";
import type { DateRange } from "@core/ui";

import type { CardBehavior, CardFormat } from "../../common/types";
import type { User } from "../../services/rest/users/users";
import type { Warnings } from "../CardControlsSidebar/hooks/useCompareDates";
import type { ValidationErrors as ScheduledEventsValidationErrors } from "../CardControlsSidebar/hooks/useValidation";

export type OptionValue = {
  label: string;
  value: string;
} & Pick<User, "ID" | "billingAddress" | "firstName" | "lastName">;

export type CardHolderCustomData = {
  customFirstName?: string;
  customLastName?: string;
};

export type CardHolder = {
  cardHolderFirstName: string | undefined;
  cardHolderFullName: string | undefined;
  cardHolderID: string | undefined;
  cardHolderLastName: string | undefined;
} & CardHolderCustomData &
  Pick<User, "billingAddress">;

export type MutationValues = {
  cadence?: TCadence;
  cardBehavior?: CardBehavior;
  cardFormat?: CardFormat;
  cardLimit?: number;
  firstName?: string;
  isAdminLocked?: boolean;
  lastName?: string;
  shippingMethod?: string;
  templateID?: string;
  userID?: string;
};

export type MutationType = (
  options?: MutationFunctionOptions<MutationValues, OperationVariables> | undefined,
) => Promise<ExecutionResult<unknown>>;

export type IssueCardRef = {
  handleNextStep: ((cardIssueFn?: MutationType) => Promise<void>) | (() => void);
};

export type ValidationErrors = {
  cardholder?: string;
  firstName?: string;
  lastName?: string;
  limit?: string;
};

export type ScheduledEventsData = {
  autoCloseDate?: Date;
  lockEndDate?: Date;
  lockStartDate?: Date;
  temporaryLimit?: number;
  temporaryLimitDateRange?: DateRange;
};

export type ScheduledEventsValidationProps = {
  scheduledEventsErrors: ScheduledEventsValidationErrors;
  scheduledEventsWarnings: Warnings;
};

export type TemporaryLimitEventProps = {
  isTemporaryLimitOpen: boolean;
  onTemporaryLimitChange: (limit?: number) => void;
  onTemporaryLimitDateRangeChange: (dateRange?: DateRange) => void;
  onTemporaryLimitOpen: (open: boolean) => void;
} & ScheduledEventsData &
  ScheduledEventsValidationProps;

export type AutoCloseEventProps = {
  isAutoCloseOpen: boolean;
  onAutoCloseDateChange: (date?: Date) => void;
  onAutoCloseOpen: (open: boolean) => void;
} & ScheduledEventsData &
  ScheduledEventsValidationProps;

export type AdminLockEventProps = {
  isLockOpen: boolean;
  onAdminLockEndDateChange: (date?: Date) => void;
  onAdminLockOpen: (open: boolean) => void;
  onAdminLockStartDateChange: (date?: Date) => void;
} & ScheduledEventsData &
  ScheduledEventsValidationProps;
