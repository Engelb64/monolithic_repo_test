import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useMutation as useTanstackMutation } from "@tanstack/react-query";
import gql from "graphql-tag";
import isEqual from "lodash/isEqual";
import isNil from "lodash/isNil";
import omitBy from "lodash/omitBy";
import { useMutation } from "react-apollo";

import { hasTemplateMerchantRules, NO_TEMPLATE, type CardTemplate } from "@core/card-templates-sdk";
import { CardBehavior, type TCadence } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import {
  Button,
  Dropdown,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Icon,
  Input,
  Sidebar,
  Text,
  type DateRange,
  type DropdownOption,
} from "@core/ui";
import { convertToDollars, convertToPennies } from "@core/ui-legacy/utils";
import { DropdownMenuItem } from "@core/ui/components/DropdownMenu";
import { cn } from "@core/ui/lib/utils";

import type { Cardholder, CardLimitFrequency, CardType } from "../../common/types";
import { updateCardBehavior } from "../../services/rest/cards/api";
import {
  ApplyTemplateDtoSchema,
  CardTemplateDtoSchema,
  TemplateListSchema,
} from "../../services/rest/cardTemplates/cardTemplates";
import {
  createCardSchedule,
  deleteCardSchedule,
  updateCardSchedule,
} from "../../services/rest/schedules/api";
import type { CardScheduleInput } from "../../services/rest/schedules/schedules";
import { wrapRequest } from "../../services/rest/utils";
import { cardBehaviorEnum } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { CadenceInput } from "../AdvancedCardControl/CadenceInput";
import { CardLimitInput } from "../AdvancedCardControl/CardLimitInput";
import { CardLimits as CardLimitsInfoItem } from "../AdvancedCardControl/CardLimits";
import { CardMerchantRules } from "../AdvancedCardControl/CardMerchantRules";
import { CollapsableSection } from "../AdvancedCardControl/CollapsableSection";
import { FormInputWrapper } from "../AdvancedCardControl/FormInputWrapper";
import { FrequencyInfoItem } from "../AdvancedCardControl/FrequencyInfoItem";
import { InfoRow } from "../CardIssue/components/InfoRow";
import { DiscardChangesModal } from "../CardModalsV2/DiscardChangesModal";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";
import { Label } from "./components/Label";
import { useCompareDates } from "./hooks/useCompareDates";
import { useValidation } from "./hooks/useValidation";
import { AutoCloseSection } from "./sections/AutoCloseSection";
import { LockSection, type LockAction } from "./sections/LockSection";
import { TemporaryLimitSection } from "./sections/TemporaryLimitSection";
import { createScheduleObject, getEndOfCycleLimit, parseDate } from "./utils";

const UPDATE_CARD_LIMIT = gql`
  mutation updateCardLimit($id: ID!, $limit: Int!) {
    updateCardLimit(id: $id, limit: $limit) {
      ID
      limit
    }
  }
`;

type Props = {
  card: CardType;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  open: boolean;
  cardholder?: Cardholder;
};

type CreateScheduleMutationProps = {
  cardID: string;
  schedule: CardScheduleInput;
};

type UpdateScheduleMutationProps = CreateScheduleMutationProps & {
  scheduleID: string;
};

type DeleteScheduleMutationProps = {
  cardID: string;
  scheduleID: string;
};

const frequenciesList: CardLimitFrequency[] = ["Never resets", "Monthly"];

const EVENT_ACTIONS = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
} as const;

type Step = "edit" | "review";

const getEventAction = (isEventAlreadyExists: boolean, isSectionOpen: boolean) => {
  if (isSectionOpen) {
    return isEventAlreadyExists ? EVENT_ACTIONS.UPDATE : EVENT_ACTIONS.CREATE;
  }
  return isEventAlreadyExists ? EVENT_ACTIONS.DELETE : null;
};

const compareSchedules = (first: CardScheduleInput, second: Partial<CardScheduleInput>) => {
  return !isEqual(omitBy(first, isNil), omitBy(second, isNil));
};

export const CardControlsSidebar = ({ open, onClose, onConfirm, card, cardholder }: Props) => {
  const { firstName = "", lastName = "" } = cardholder ?? {};
  const { cardFormat, cardBehavior, last4, ID, isAdminLocked, scheduledEvents } = card;
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const isOneTime = isVirtual && cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;
  const userName = `${firstName} ${lastName}`;

  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const isAdvancedCardControlEditMode =
    hasAdvancedCardControls &&
    (cardBehavior === CardBehavior.customCycle || cardBehavior === CardBehavior.singleTransaction);

  const temporaryLimitEvent = useMemo(
    () => scheduledEvents?.find(({ type }) => type === "limit-change"),
    [scheduledEvents],
  );
  const scheduledCloseEvent = useMemo(
    () => scheduledEvents?.find(({ type }) => type === "close"),
    [scheduledEvents],
  );
  const scheduledLockEvent = useMemo(
    () => scheduledEvents?.find(({ type }) => type === "admin-unlock" || type === "admin-lock"),
    [scheduledEvents],
  );

  const { errors, resetError, validateFields } = useValidation();
  const { warnings, checkForConflicts } = useCompareDates();
  const [isDiscardChangesOpen, setIsDiscardChangesOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [limit, setLimit] = useState<number | undefined>(() => {
    let value = card.limit;
    if (temporaryLimitEvent?.status === "active") {
      value = temporaryLimitEvent.originalLimit ?? value;
    }
    return convertToDollars(value);
  });
  const [frequency, setFrequency] = useState<CardLimitFrequency>(
    cardBehavior === "neverReset" ? "Never resets" : "Monthly",
  );
  const [isFrequencyOpen, setIsFrequencyOpen] = useState(false);

  const [cadence, setCadence] = useState<TCadence | undefined>(card.cadence);
  const [templateID, setTemplateID] = useState<string | undefined | null>(card.templateID);
  const [template, setTemplate] = useState<CardTemplate | undefined | null>(card.template);
  const [step, setStep] = useState<Step>("edit");

  const { data: templatesList, isLoading: isTemplatesListLoading } = useQuery(
    ["templateList"],
    () =>
      wrapRequest({
        url: "/card-templates/v3.0/dropdown-list",
        method: "GET",
        schema: TemplateListSchema,
      }),
    {
      refetchOnMount: true,
      enabled: isAdvancedCardControlEditMode,
    },
  );

  const dropdownOptions: DropdownOption[] = [
    { label: "No template", value: null },
    ...(templatesList || [])
      .filter((item) => {
        return item.cardBehavior === cardBehavior;
      })
      .map((item) => ({
        label: item.name,
        value: item.ID,
      })),
  ];

  const templateDropdownValue =
    dropdownOptions.find((option) => option?.value === templateID) || dropdownOptions[0];

  const { data: templateDetails } = useQuery(
    ["templateDetails", templateDropdownValue?.value],
    () =>
      wrapRequest({
        url: `/card-templates/v3.0/${templateDropdownValue?.value}`,
        method: "GET",
        schema: CardTemplateDtoSchema,
      }),
    { enabled: !!templateDropdownValue?.value && isAdvancedCardControlEditMode },
  );

  useEffect(() => {
    if (templateDetails?.ID !== template?.ID) {
      setTemplate((templateDetails as CardTemplate) ?? null);
    }
    if (templateDetails?.cardLimit != null) {
      setLimit(templateDetails.cardLimit / 100);
    }
    if (templateDetails?.cadence != null) {
      setCadence(templateDetails.cadence as TCadence);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateDetails]);

  const [temporaryLimitDateRange, setTemporaryLimitDateRange] = useState<DateRange | undefined>({
    from: parseDate(temporaryLimitEvent?.effectiveDate),
    to: parseDate(temporaryLimitEvent?.endDate),
  });

  const [temporaryLimit, setTemporaryLimit] = useState<number | undefined>(
    temporaryLimitEvent ? convertToDollars(temporaryLimitEvent.limit!) : undefined,
  );
  const [isTemporaryLimitOpen, setIsTemporaryLimitOpen] = useState(Boolean(temporaryLimitEvent));

  const [isAutoCloseOpen, setIsAutoCloseOpen] = useState(Boolean(scheduledCloseEvent));
  const [autoCloseDate, setAutoCloseDate] = useState<Date | undefined>(
    parseDate(scheduledCloseEvent?.effectiveDate),
  );

  const [isLockOpen, setIsLockOpen] = useState(Boolean(scheduledLockEvent));
  const [lockStartDate, setLockStartDate] = useState<Date | undefined>(
    parseDate(scheduledLockEvent?.effectiveDate),
  );
  const [lockEndDate, setLockEndDate] = useState<Date | undefined>(
    parseDate(scheduledLockEvent?.endDate),
  );

  const [updateCardLimit, { loading }] = useMutation(UPDATE_CARD_LIMIT, {
    awaitRefetchQueries: false,
  });

  const createScheduleMutation = useTanstackMutation({
    mutationFn: ({ cardID, schedule }: CreateScheduleMutationProps) =>
      createCardSchedule(cardID, schedule),
  });

  const updateScheduleMutation = useTanstackMutation({
    mutationFn: ({ cardID, scheduleID, schedule }: UpdateScheduleMutationProps) =>
      updateCardSchedule(cardID, scheduleID, schedule),
  });

  const deleteScheduleMutation = useTanstackMutation({
    mutationFn: ({ cardID, scheduleID }: DeleteScheduleMutationProps) =>
      deleteCardSchedule(cardID, scheduleID),
  });

  const updateCardBehaviorMutation = useTanstackMutation({
    mutationFn: updateCardBehavior,
  });

  useEffect(() => {
    const variables = {
      autoCloseDate,
      lockEndDate,
      lockStartDate,
      temporaryLimitDateRange,
    };
    if (!isTemporaryLimitOpen) {
      variables.temporaryLimitDateRange = undefined;
    }
    if (!isAutoCloseOpen) {
      variables.autoCloseDate = undefined;
    }
    if (!isLockOpen) {
      variables.lockStartDate = undefined;
      variables.lockEndDate = undefined;
    }
    checkForConflicts(variables);
  }, [
    autoCloseDate,
    checkForConflicts,
    isAutoCloseOpen,
    isLockOpen,
    isTemporaryLimitOpen,
    lockEndDate,
    lockStartDate,
    temporaryLimitDateRange,
  ]);

  const handleSubmit = useCallback(async () => {
    const isValid = validateFields({
      limit,
      isTemporaryLimitOpen,
      temporaryLimit,
      temporaryLimitDateRange,
      autoCloseDate,
      isAutoCloseOpen,
      isLockOpen,
      lockStartDate,
      lockEndDate,
    });
    if (!isValid) {
      return;
    }
    try {
      setIsLoading(true);
      const newLimit = convertToPennies(limit!);

      const isActiveTemporaryLimit = temporaryLimitEvent?.status === "active";

      if (isAdvancedCardControlEditMode) {
        if (!isActiveTemporaryLimit && !template?.cardLimit && card.limit !== newLimit) {
          await updateCardLimit({
            variables: { id: ID, limit: newLimit },
          });
        }

        if (templateID !== card.templateID) {
          await wrapRequest({
            url: "/cards/v3.0/template/bulk",
            method: "POST",
            data: { templateID: templateID ?? null, cardIds: [ID] },
            schema: ApplyTemplateDtoSchema,
          });
        }
      } else {
        if (!isActiveTemporaryLimit && card.limit !== newLimit) {
          await updateCardLimit({
            variables: { id: ID, limit: newLimit },
          });
        }

        const newBehavior =
          frequency === "Never resets" ? cardBehaviorEnum.NEVER_RESET : cardBehaviorEnum.STANDARD;
        if (cardBehavior !== cardBehaviorEnum.SINGLE_TRANSACTION && cardBehavior !== newBehavior) {
          await updateCardBehaviorMutation.mutateAsync({ cardID: ID, cardBehavior: newBehavior });
        }
      }

      if (hasScheduledCardLimits) {
        const action = getEventAction(Boolean(temporaryLimitEvent), isTemporaryLimitOpen);
        const eventType = "limit-change";
        if (
          action === EVENT_ACTIONS.CREATE &&
          temporaryLimitDateRange?.from &&
          temporaryLimitDateRange?.to
        ) {
          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: temporaryLimitDateRange?.from,
            endDate: temporaryLimitDateRange?.to,
            limit: temporaryLimit,
          });
          await createScheduleMutation.mutateAsync({
            cardID: ID,
            schedule,
          });
        }
        if (
          action === EVENT_ACTIONS.UPDATE &&
          temporaryLimitDateRange?.from &&
          temporaryLimitDateRange?.to
        ) {
          const originalLimit =
            isActiveTemporaryLimit && newLimit !== temporaryLimitEvent?.originalLimit
              ? newLimit
              : temporaryLimitEvent?.originalLimit;

          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: temporaryLimitDateRange?.from,
            endDate: temporaryLimitDateRange?.to,
            limit: temporaryLimit,
            originalLimit,
          });

          const isChanged = compareSchedules(schedule, {
            type: temporaryLimitEvent?.type,
            effectiveDate: temporaryLimitEvent?.effectiveDate,
            endDate: temporaryLimitEvent?.endDate,
            limit: temporaryLimitEvent?.limit,
            originalLimit: temporaryLimitEvent?.originalLimit,
          });
          if (isChanged) {
            await updateScheduleMutation.mutateAsync({
              cardID: ID,
              scheduleID: temporaryLimitEvent!.id,
              schedule,
            });
          }
        }
        if (action === EVENT_ACTIONS.DELETE) {
          await deleteScheduleMutation.mutateAsync({
            cardID: ID,
            scheduleID: temporaryLimitEvent!.id,
          });
        }
      }
      if (hasScheduledCardClosure) {
        const action = getEventAction(Boolean(scheduledCloseEvent), isAutoCloseOpen);
        const eventType = "close";

        if (action === EVENT_ACTIONS.CREATE && autoCloseDate) {
          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: autoCloseDate,
          });
          await createScheduleMutation.mutateAsync({
            cardID: ID,
            schedule,
          });
        }
        if (action === EVENT_ACTIONS.UPDATE && autoCloseDate) {
          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: autoCloseDate,
          });
          const isChanged = compareSchedules(schedule, {
            type: scheduledCloseEvent?.type,
            effectiveDate: scheduledCloseEvent?.effectiveDate,
          });
          if (isChanged) {
            await updateScheduleMutation.mutateAsync({
              cardID: ID,
              scheduleID: scheduledCloseEvent!.id,
              schedule,
            });
          }
        }
        if (action === EVENT_ACTIONS.DELETE) {
          await deleteScheduleMutation.mutateAsync({
            cardID: ID,
            scheduleID: scheduledCloseEvent!.id,
          });
        }
      }
      if (hasScheduledCardLock) {
        const action = getEventAction(Boolean(scheduledLockEvent), isLockOpen);
        const eventType = isAdminLocked ? "admin-unlock" : "admin-lock";

        if (action === EVENT_ACTIONS.CREATE && lockStartDate) {
          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: lockStartDate,
            endDate: lockEndDate,
          });

          await createScheduleMutation.mutateAsync({
            cardID: ID,
            schedule,
          });
        }

        if (action === EVENT_ACTIONS.UPDATE && lockStartDate) {
          const schedule = createScheduleObject({
            type: eventType,
            effectiveDate: lockStartDate,
            endDate: lockEndDate,
          });

          const isChanged = compareSchedules(schedule, {
            type: scheduledLockEvent?.type,
            effectiveDate: scheduledLockEvent?.effectiveDate,
            endDate: scheduledLockEvent?.endDate,
          });
          if (isChanged) {
            await updateScheduleMutation.mutateAsync({
              cardID: ID,
              scheduleID: scheduledLockEvent!.id,
              schedule,
            });
          }
        }

        if (action === EVENT_ACTIONS.DELETE) {
          await deleteScheduleMutation.mutateAsync({
            cardID: ID,
            scheduleID: scheduledLockEvent!.id,
          });
        }
      }
      setIsLoading(false);

      await onConfirm();
      showSuccessToast("Card controls updated", "primary-500");
    } catch (error) {
      setIsLoading(false);
      window.console.error(error);
      onClose();
      showErrorToast("Something went wrong. Please try again later");
    }
  }, [
    validateFields,
    limit,
    isTemporaryLimitOpen,
    temporaryLimit,
    temporaryLimitDateRange,
    autoCloseDate,
    isAutoCloseOpen,
    isLockOpen,
    lockStartDate,
    lockEndDate,
    card.limit,
    frequency,
    cardBehavior,
    cadence,
    templateID,
    template,
    onConfirm,
    updateCardLimit,
    ID,
    hasScheduledCardLimits,
    hasScheduledCardClosure,
    hasScheduledCardLock,
    temporaryLimitEvent,
    createScheduleMutation,
    updateScheduleMutation,
    deleteScheduleMutation,
    scheduledCloseEvent,
    scheduledLockEvent,
    isAdminLocked,
    updateCardBehaviorMutation,
    onClose,
  ]);

  const handleTemporaryLimitOpen = useCallback(
    (value: boolean) => {
      if (errors.temporaryLimit) resetError("temporaryLimit");
      if (errors.temporaryLimitDateRange) resetError("temporaryLimitDateRange");
      setIsTemporaryLimitOpen(value);

      if (value && frequency === "Monthly" && !temporaryLimitEvent) {
        setTemporaryLimitDateRange(getEndOfCycleLimit());
      } else if (!temporaryLimitEvent) {
        setTemporaryLimit(undefined);
        setTemporaryLimitDateRange(undefined);
      }
    },
    [
      errors.temporaryLimit,
      errors.temporaryLimitDateRange,
      frequency,
      resetError,
      temporaryLimitEvent,
    ],
  );

  const handleTemporaryLimitDateRangeChange = useCallback(
    (range?: DateRange) => {
      if (errors.temporaryLimitDateRange) resetError("temporaryLimitDateRange");
      setTemporaryLimitDateRange(range);
    },
    [errors.temporaryLimitDateRange, resetError],
  );

  const handleTemporaryLimitChange = useCallback(
    (value?: number) => {
      if (errors.temporaryLimit) resetError("temporaryLimit");
      setTemporaryLimit(value);
    },
    [errors.temporaryLimit, resetError],
  );

  const handleFrequencyChange = useCallback(
    (value: CardLimitFrequency) => {
      if (errors.temporaryLimit) resetError("temporaryLimit");
      if (errors.temporaryLimitDateRange) resetError("temporaryLimitDateRange");

      setFrequency(value);
      if (value === "Monthly" && !temporaryLimitEvent) {
        setTemporaryLimitDateRange(getEndOfCycleLimit());
      } else if (!temporaryLimitEvent) {
        setTemporaryLimitDateRange(undefined);
      }
    },
    [errors.temporaryLimit, errors.temporaryLimitDateRange, resetError, temporaryLimitEvent],
  );

  const handleAutoCloseOpen = useCallback(
    (value: boolean) => {
      if (errors.autoCloseDate) resetError("autoCloseDate");
      setIsAutoCloseOpen(value);

      if (!value && !scheduledCloseEvent) {
        setAutoCloseDate(undefined);
      }
    },
    [errors.autoCloseDate, resetError, scheduledCloseEvent],
  );

  const handleAutoCloseDateChange = useCallback(
    (date?: Date) => {
      if (errors.autoCloseDate) resetError("autoCloseDate");
      setAutoCloseDate(date);
    },
    [errors.autoCloseDate, resetError],
  );

  const handleLockOpen = useCallback(
    (value: boolean) => {
      if (errors.lockStartDate) resetError("lockStartDate");
      if (errors.lockEndDate) resetError("lockEndDate");

      setIsLockOpen(value);

      if (!value && !scheduledCloseEvent) {
        setLockStartDate(undefined);
        setLockEndDate(undefined);
      }
    },
    [errors.lockEndDate, errors.lockStartDate, resetError, scheduledCloseEvent],
  );

  const handleLockStartDateChange = useCallback(
    (date?: Date) => {
      if (errors.lockStartDate) resetError("lockStartDate");
      setLockStartDate(date);
    },
    [errors.lockStartDate, resetError],
  );

  const handleLockEndDateChange = useCallback(
    (date?: Date) => {
      if (errors.lockEndDate) resetError("lockEndDate");

      setLockEndDate(date);
    },
    [errors.lockEndDate, resetError],
  );

  const cardTypeText = getCardTypeText(isVirtual, cardBehavior);

  const lockAction: LockAction = useMemo(() => {
    if (scheduledLockEvent) {
      return scheduledLockEvent.type === "admin-lock" ? "Admin lock" : "Unlock";
    }
    return isAdminLocked ? "Unlock" : "Admin lock";
  }, [isAdminLocked, scheduledLockEvent]);

  const handleClose = useCallback(() => {
    let hasChangesInEvents = false;

    if (temporaryLimitEvent && !hasChangesInEvents) {
      if (temporaryLimitDateRange?.from) {
        const schedule = createScheduleObject({
          type: "limit-change",
          effectiveDate: temporaryLimitDateRange.from,
          endDate: temporaryLimitDateRange?.to,
          limit: temporaryLimit,
        });
        hasChangesInEvents = compareSchedules(schedule, {
          type: temporaryLimitEvent.type,
          effectiveDate: temporaryLimitEvent.effectiveDate,
          endDate: temporaryLimitEvent.endDate,
          limit: temporaryLimitEvent.limit,
        });
      } else {
        hasChangesInEvents = true;
      }
    }

    if (scheduledCloseEvent && !hasChangesInEvents && autoCloseDate) {
      if (autoCloseDate) {
        const schedule = createScheduleObject({
          type: "close",
          effectiveDate: autoCloseDate,
        });
        hasChangesInEvents = compareSchedules(schedule, {
          type: scheduledCloseEvent.type,
          effectiveDate: scheduledCloseEvent.effectiveDate,
        });
      } else {
        hasChangesInEvents = true;
      }
    }
    if (scheduledLockEvent && !hasChangesInEvents) {
      if (lockStartDate) {
        const schedule = createScheduleObject({
          type: scheduledLockEvent.type,
          effectiveDate: lockStartDate,
          endDate: lockEndDate,
        });

        hasChangesInEvents = compareSchedules(schedule, {
          type: scheduledLockEvent.type,
          effectiveDate: scheduledLockEvent.effectiveDate,
          endDate: scheduledLockEvent?.endDate,
        });
      } else {
        hasChangesInEvents = true;
      }
    }
    if (hasChangesInEvents) {
      setIsDiscardChangesOpen(true);
    } else onClose();
  }, [
    autoCloseDate,
    lockEndDate,
    lockStartDate,
    onClose,
    scheduledCloseEvent,
    scheduledLockEvent,
    temporaryLimit,
    temporaryLimitDateRange?.from,
    temporaryLimitDateRange?.to,
    temporaryLimitEvent,
  ]);

  return (
    <>
      <Sidebar
        title="Card Controls"
        titleType={isAdvancedCardControlEditMode ? "h2" : "h1"}
        className={
          isAdvancedCardControlEditMode ? "w-[40.625rem] max-w-[40.625rem] p-6" : undefined
        }
        open={open}
        onClose={handleClose}
        actionButtons={[
          <Fragment key="cancel">
            {isAdvancedCardControlEditMode && step === "edit" && (
              <Button
                key="cancel"
                text="Cancel"
                variant="secondary"
                size="large"
                disabled={loading || isLoading}
                onClick={handleClose}
              />
            )}
          </Fragment>,
          <Fragment key="review">
            {isAdvancedCardControlEditMode && step === "edit" && (
              <Button
                key="review"
                text="Review"
                variant="primary"
                size="large"
                isLoading={loading || isLoading}
                onClick={() => setStep("review")}
              />
            )}
          </Fragment>,
          <Fragment key="back">
            {isAdvancedCardControlEditMode && step === "review" && (
              <Button
                key="back"
                text="Back"
                variant="secondary"
                size="large"
                disabled={loading || isLoading}
                onClick={() => setStep("edit")}
              />
            )}
          </Fragment>,
          <Fragment key="submit">
            {isAdvancedCardControlEditMode && step === "review" && (
              <Button
                key="submit"
                text="Save"
                variant="primary"
                size="large"
                isLoading={loading || isLoading}
                onClick={handleSubmit}
              />
            )}
          </Fragment>,
          <Fragment key="cancel-basic">
            {!isAdvancedCardControlEditMode && (
              <Button
                key="cancel"
                text="Cancel"
                variant="secondary"
                size="large"
                disabled={loading || isLoading}
                onClick={handleClose}
              />
            )}
          </Fragment>,
          <Fragment key="submit-basic">
            {!isAdvancedCardControlEditMode && (
              <Button
                key="submit"
                text="Save"
                variant="primary"
                size="large"
                isLoading={loading || isLoading}
                onClick={handleSubmit}
              />
            )}
          </Fragment>,
        ]}
      >
        {!isAdvancedCardControlEditMode && (
          <div className="!mt-0 flex flex-col gap-[1.125rem]">
            <div className="flex items-center gap-2">
              <Icon size="small" name="CreditCard" color="text-500" />
              <div className="flex items-center justify-center gap-1">
                <Text variant="medium" weight="bold">
                  {userName}
                </Text>
                <Text variant="medium">
                  {cardTypeText} {last4 && `(...${last4})`}
                </Text>
              </div>
            </div>
            <div className="flex flex-col items-start gap-[1.125rem] self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3.5">
              <div className="flex flex-col items-start gap-1 self-stretch">
                <div className="flex w-[18.75rem] flex-col items-start">
                  <Label text="Card limit" htmlFor="card-limit-input" required />

                  <Input
                    className={cn(
                      "rounded border border-solid outline-none",
                      errors.limit
                        ? "border-danger-600"
                        : "border-neutrals-300 focus:border-text-500",
                    )}
                    id="card-limit-input"
                    placeholder="Add amount"
                    type="number"
                    value={limit}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const { value } = e.target;

                      if (errors.limit) {
                        resetError("limit");
                      }
                      if (value && !Number.isNaN(Number(value))) {
                        setLimit(Number(value));
                      } else {
                        setLimit(undefined);
                      }
                    }}
                    iconAfter={<Icon size="small" color="text-500" name="DollarSign" />}
                  />
                </div>
                {errors.limit && (
                  <Text variant="subtext" color="danger-600">
                    {errors.limit}
                  </Text>
                )}
                <Text variant="subtext" color="text-400">
                  Remember to factor in tax, incidentals and emergency funds.
                </Text>
              </div>
              {!isOneTime && (
                <>
                  <div className="flex w-[18.75rem] flex-col items-start">
                    <Label text="Frequency" htmlFor="frequency-dropdown" required />
                    <DropdownMenu onOpenChange={setIsFrequencyOpen}>
                      <DropdownMenuTrigger asChild>
                        <button
                          id="frequency-dropdown"
                          className={cn(
                            "flex w-full !cursor-default items-center justify-between rounded border border-solid border-neutrals-300 bg-neutrals-50 px-3 py-1.5 active:cursor-default",
                            isFrequencyOpen ? "border-text-500" : "border-neutrals-300",
                          )}
                        >
                          {frequency}

                          <Icon
                            name={isFrequencyOpen ? "ChevronUp" : "ChevronDown"}
                            size="small"
                            color="text-500"
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-[18.75rem] px-0 py-3">
                        {frequenciesList.map((value) => (
                          <DropdownMenuItem
                            key={value}
                            className="px-4 py-2 hover:bg-primary-200"
                            onClick={() => handleFrequencyChange(value)}
                          >
                            <Text weight={frequency === value ? "bold" : "normal"}>{value}</Text>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {hasScheduledCardLimits && (
                    <TemporaryLimitSection
                      frequency={frequency}
                      open={isTemporaryLimitOpen}
                      dateRange={temporaryLimitDateRange}
                      onOpenChange={handleTemporaryLimitOpen}
                      onDateRangeChange={handleTemporaryLimitDateRangeChange}
                      onLimitChange={handleTemporaryLimitChange}
                      limit={temporaryLimit}
                      errors={errors}
                      conflictWarnings={warnings.temporaryLimit}
                      startDate={temporaryLimitEvent?.effectiveDate}
                      endDate={temporaryLimitEvent?.endDate}
                      isActiveSchedule={temporaryLimitEvent?.status === "active"}
                    />
                  )}
                </>
              )}
            </div>
            {!isOneTime && (hasScheduledCardClosure || hasScheduledCardLock) && (
              <div className="flex flex-col items-start gap-4 self-stretch">
                <Text variant="h2" weight="bold">
                  Advanced controls
                </Text>
                {hasScheduledCardClosure && (
                  <AutoCloseSection
                    open={isAutoCloseOpen}
                    onOpenChange={handleAutoCloseOpen}
                    error={errors.autoCloseDate}
                    onDateChange={handleAutoCloseDateChange}
                    autoCloseDate={autoCloseDate}
                    conflictWarnings={warnings.autoClose}
                    initialDate={parseDate(scheduledCloseEvent?.effectiveDate)}
                  />
                )}
                {hasScheduledCardLock && (
                  <LockSection
                    open={isLockOpen}
                    onOpenChange={handleLockOpen}
                    errors={errors}
                    onStartDateChange={handleLockStartDateChange}
                    onEndDateChange={handleLockEndDateChange}
                    startDate={lockStartDate}
                    action={lockAction}
                    endDate={lockEndDate}
                    conflictWarnings={warnings.lock}
                    initialStartDate={parseDate(scheduledLockEvent?.effectiveDate)}
                    initialEndDate={parseDate(scheduledLockEvent?.endDate)}
                    isActiveSchedule={scheduledLockEvent?.status === "active"}
                  />
                )}
              </div>
            )}
          </div>
        )}
        {isAdvancedCardControlEditMode && step === "edit" && (
          <div className="w-[37.625rem] space-y-6">
            <FormInputWrapper title="Card template" iconName="PencilRuler">
              <div className="w-[16rem]">
                <Dropdown
                  placeholder="Choose template"
                  onChange={(dropdownOption) => setTemplateID(dropdownOption?.value ?? null)}
                  value={templateDropdownValue}
                  options={dropdownOptions}
                  isLoading={isTemplatesListLoading}
                  isClearable={false}
                />
              </div>
            </FormInputWrapper>
            {cardBehavior !== CardBehavior.singleTransaction && (
              <FormInputWrapper title="How often can they spend?" iconName="CalendarDays">
                <CadenceInput
                  cadence={cadence!}
                  setCadence={setCadence}
                  isDisabled={templateDetails?.cadence != null}
                  disabledTooltip="This field cannot be edited as long as it is on a template."
                />
              </FormInputWrapper>
            )}
            <FormInputWrapper
              title="How much can they spend?"
              subtitle="Remember to factor in tax, incidentals, and emergency funds."
              iconName="DollarSign"
            >
              <CardLimitInput
                placeholder="Add amount"
                value={limit == null ? undefined : limit * 100}
                error={errors.limit}
                isDisabled={
                  templateDetails?.cardLimit != null || temporaryLimitEvent?.status === "active"
                }
                disabledTooltip={
                  templateDetails?.cardLimit == null
                    ? "This field cannot be edited as long as there is an active temporary limit."
                    : "This field cannot be edited as long as it is on a template."
                }
                onChange={(value: number | undefined) => {
                  setLimit(value == null ? undefined : value / 100);
                }}
              />
            </FormInputWrapper>
            {!isOneTime && (
              <CollapsableSection title="Advanced options">
                {hasScheduledCardLimits && (
                  <TemporaryLimitSection
                    frequency={frequency}
                    open={isTemporaryLimitOpen}
                    dateRange={temporaryLimitDateRange}
                    onOpenChange={handleTemporaryLimitOpen}
                    onDateRangeChange={handleTemporaryLimitDateRangeChange}
                    onLimitChange={handleTemporaryLimitChange}
                    limit={temporaryLimit}
                    errors={errors}
                    conflictWarnings={warnings.temporaryLimit}
                    startDate={temporaryLimitEvent?.effectiveDate}
                    endDate={temporaryLimitEvent?.endDate}
                    isActiveSchedule={temporaryLimitEvent?.status === "active"}
                  />
                )}
                {hasScheduledCardClosure && (
                  <AutoCloseSection
                    open={isAutoCloseOpen}
                    onOpenChange={handleAutoCloseOpen}
                    error={errors.autoCloseDate}
                    onDateChange={handleAutoCloseDateChange}
                    autoCloseDate={autoCloseDate}
                    conflictWarnings={warnings.autoClose}
                    initialDate={parseDate(scheduledCloseEvent?.effectiveDate)}
                  />
                )}
                {hasScheduledCardLock && (
                  <LockSection
                    open={isLockOpen}
                    onOpenChange={handleLockOpen}
                    errors={errors}
                    onStartDateChange={handleLockStartDateChange}
                    onEndDateChange={handleLockEndDateChange}
                    startDate={lockStartDate}
                    action={lockAction}
                    endDate={lockEndDate}
                    conflictWarnings={warnings.lock}
                    initialStartDate={parseDate(scheduledLockEvent?.effectiveDate)}
                    initialEndDate={parseDate(scheduledLockEvent?.endDate)}
                    isActiveSchedule={scheduledLockEvent?.status === "active"}
                  />
                )}
              </CollapsableSection>
            )}
          </div>
        )}
        {isAdvancedCardControlEditMode && step === "review" && (
          <div className="w-[37.625rem] space-y-6">
            {card.templateID !== templateID && (
              <div className="mt-2 flex flex-row items-center gap-1 rounded-lg border-2 border-solid border-accent-500 bg-accent-300 p-2">
                <Icon color="text-500" name="TriangleAlert" size="small" />
                <Text variant="body" color="warning-dark">
                  {templateID
                    ? "The following controls will replace the card’s previous controls."
                    : "Removing this card from a template will also remove any advanced limits and merchant restrictions."}
                </Text>
              </div>
            )}

            <div className="flex w-full flex-col items-start gap-3 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3">
              <Text variant="body" weight="bold" color="text-500">
                Card controls
              </Text>
              <InfoRow
                iconName="PencilRuler"
                title="Card template"
                value={template?.name ?? NO_TEMPLATE}
              />
              <FrequencyInfoItem label="Frequency" value={template?.cadence ?? cadence} />
              <CardLimitsInfoItem
                totalCardLimit={template?.cardLimit ?? (limit ?? 0) * 100}
                maxDailyLimit={template?.dailyLimit}
                singleTransactionLimit={template?.transactionLimit}
              />
            </div>

            {hasTemplateMerchantRules(template) && (
              <div className="flex w-full flex-col items-start gap-3 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3">
                <Text variant="body" weight="bold" color="text-500">
                  Merchant Rules
                </Text>
                <CardMerchantRules rules={template!.rules!} />
              </div>
            )}
          </div>
        )}
      </Sidebar>
      <DiscardChangesModal
        isOpen={isDiscardChangesOpen}
        onClose={() => setIsDiscardChangesOpen(false)}
        onConfirm={onClose}
      />
    </>
  );
};
