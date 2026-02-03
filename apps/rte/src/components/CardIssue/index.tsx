import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useMutation } from "@tanstack/react-query";
import type { PureQueryOptions } from "apollo-client";
import type { DocumentNode } from "graphql";
import { Mutation, useQuery } from "react-apollo";

import type { CardTemplate } from "@core/card-templates-sdk";
import {
  CadenceCycleMonthDays,
  CardBehavior as CardBehaviorOptions,
  type TCadence,
} from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Button, Sidebar, type DateRange } from "@core/ui";

import type { CardBehavior, CardFormat, CardLimitFrequency, CardType } from "../../common/types";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import API from "../../services/rest/api";
import { createCardSchedulesBulk } from "../../services/rest/schedules/api";
import type { CardScheduleInput } from "../../services/rest/schedules/schedules";
import type { User } from "../../services/rest/users/users";
import { cardBehaviorEnum, shippingOptions } from "../../utils/cards";
import { CARD_TYPE } from "../../utils/constants";
import { useCompareDates } from "../CardControlsSidebar/hooks/useCompareDates";
import {
  useValidation as useScheduledEventsValidation,
  type ValidationErrors as ScheduledEventsValidationErrors,
} from "../CardControlsSidebar/hooks/useValidation";
import { createScheduleObject, getEndOfCycleLimit } from "../CardControlsSidebar/utils";
import { showErrorToast, showSuccessToast } from "../Toast";
import { CardsList } from "./CardsList";
import { DetailsStep } from "./DetailsStep";
import { useValidation } from "./hooks/useValidation";
import { ReviewStep } from "./ReviewStep";
import type { CardHolder, MutationType, MutationValues } from "./types";
import { getCardTitle } from "./utils";

type CardIssueProps = {
  authUser: IAuthUser;
  handleRequest: (issueCard: MutationType, values: MutationValues) => Promise<void>;
  isCardholderEditable: boolean;
  mutation: DocumentNode;
  onClose: () => void;
  open: boolean;
  query: PureQueryOptions;
  onOk?: (userFullName?: string, isVirtual?: boolean) => unknown;
  user?: User;
};

type Step = {
  actions: ReactElement[];
  title: string;
  description?: string;
};

const stepsTitle = ["Card type", "Details", "Review"];

const getCardBehavior = (
  cardBehavior: CardBehavior,
  frequency: CardLimitFrequency,
): CardBehavior => {
  if (
    cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION ||
    cardBehavior === cardBehaviorEnum.CUSTOM_CYCLE
  )
    return cardBehavior;
  return frequency === "Never resets" ? cardBehaviorEnum.NEVER_RESET : cardBehavior;
};

export const CardIssue = ({
  open,
  onClose,
  user,
  authUser,
  isCardholderEditable = true,
  mutation,
  handleRequest,
  onOk,
  query,
}: CardIssueProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const { errors, resetError, validateFields } = useValidation();
  const { warnings, checkForConflicts } = useCompareDates();

  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  const {
    errors: scheduledEventsErrors,
    resetError: resetScheduledEventsError,
    validateFields: validateScheduledEventsData,
  } = useScheduledEventsValidation();
  const [cardFormat, setCardFormat] = useState<CardFormat>();
  const [cardBehavior, setCardBehavior] = useState<CardBehavior>();
  const [cadence, setCadence] = useState<TCadence>(CadenceCycleMonthDays[1]);
  const [templateID, setTemplateID] = useState<string | null>(null);
  const [template, setTemplate] = useState<CardTemplate | null>(null);
  const [cardHolder, setCardHolder] = useState<CardHolder>({
    billingAddress: undefined,
    cardHolderFirstName: user?.firstName,
    cardHolderFullName: user?.fullName,
    cardHolderID: user?.ID,
    cardHolderLastName: user?.lastName,
    customFirstName: undefined,
    customLastName: undefined,
  });
  const [shippingMethod, setShippingMethod] = useState(shippingOptions.STANDARD);
  const [limit, setLimit] = useState<number>();
  const [isAdminLocked, setIsAdminLocked] = useState(false);
  const [isCustomNameChecked, setIsCustomNameChecked] = useState(false);

  const [frequency, setFrequency] = useState<CardLimitFrequency>("Monthly");

  const [temporaryLimitDateRange, setTemporaryLimitDateRange] = useState<DateRange>();
  const [temporaryLimit, setTemporaryLimit] = useState<number | undefined>();
  const [isTemporaryLimitOpen, setIsTemporaryLimitOpen] = useState(false);

  const [isAutoCloseOpen, setIsAutoCloseOpen] = useState(false);
  const [autoCloseDate, setAutoCloseDate] = useState<Date | undefined>();

  const [isLockOpen, setIsLockOpen] = useState(false);
  const [lockStartDate, setLockStartDate] = useState<Date | undefined>();
  const [lockEndDate, setLockEndDate] = useState<Date | undefined>();

  const { refetch: refetchCards } = useQuery(query.query, {
    fetchPolicy: "network-only",
    variables: query.variables,
    skip: true,
  });
  const createSchedulesMutation = useMutation({
    mutationFn: createCardSchedulesBulk,
  });

  useEffect(() => {
    const values = {
      temporaryLimitDateRange,
      lockEndDate,
      autoCloseDate,
      lockStartDate,
    };
    // If admin lock card upon issuance
    if (isAdminLocked) {
      values.lockStartDate = new Date();
      values.lockEndDate = undefined;
    }
    checkForConflicts(values);
  }, [
    autoCloseDate,
    checkForConflicts,
    isAdminLocked,
    lockEndDate,
    lockStartDate,
    temporaryLimitDateRange,
  ]);

  const resetScheduledEventsState = useCallback(() => {
    setTemporaryLimitDateRange(undefined);
    setTemporaryLimit(undefined);
    setIsTemporaryLimitOpen(false);
    setIsAutoCloseOpen(false);
    setAutoCloseDate(undefined);
    setLockStartDate(undefined);
    setLockEndDate(undefined);
    setIsLockOpen(false);
    setIsAdminLocked(false);
    Object.keys(scheduledEventsErrors).forEach((key) =>
      resetScheduledEventsError(key as keyof ScheduledEventsValidationErrors),
    );
  }, [resetScheduledEventsError, scheduledEventsErrors]);

  useEffect(() => {
    if (open) {
      previousActiveElementRef.current = (document.activeElement as HTMLElement) || null;
    } else if (previousActiveElementRef.current) {
      const element = previousActiveElementRef.current;
      if (element && document.body.contains(element)) {
        setTimeout(() => {
          if (element && document.body.contains(element)) {
            element.focus();
          }
        }, 100);
      }
      previousActiveElementRef.current = null;
    }
  }, [open]);

  const closeSidebar = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleNextStep = useCallback(() => {
    setCurrentStep(currentStep + 1);
  }, [currentStep, setCurrentStep]);

  const handlePrevStep = useCallback(() => {
    const newStep = currentStep - 1;
    if (newStep === 0) {
      resetScheduledEventsState();
    }

    setCurrentStep(newStep);
  }, [currentStep, resetScheduledEventsState]);

  const createScheduledEventsInput = useCallback(() => {
    const schedules: CardScheduleInput[] = [];

    if (
      isTemporaryLimitOpen &&
      temporaryLimitDateRange?.from &&
      temporaryLimitDateRange?.to &&
      temporaryLimit
    ) {
      const schedule = createScheduleObject({
        type: "limit-change",
        effectiveDate: temporaryLimitDateRange?.from,
        endDate: temporaryLimitDateRange?.to,
        limit: temporaryLimit,
      });
      schedules.push(schedule);
    }
    if (isAutoCloseOpen && autoCloseDate) {
      const schedule = createScheduleObject({
        type: "close",
        effectiveDate: autoCloseDate,
      });
      schedules.push(schedule);
    }
    if (isLockOpen && !isAdminLocked && lockStartDate) {
      const schedule = createScheduleObject({
        type: "admin-lock",
        effectiveDate: lockStartDate,
        endDate: lockEndDate,
      });
      schedules.push(schedule);
    }
    return schedules;
  }, [
    autoCloseDate,
    isAdminLocked,
    isAutoCloseOpen,
    isLockOpen,
    isTemporaryLimitOpen,
    lockEndDate,
    lockStartDate,
    temporaryLimit,
    temporaryLimitDateRange?.from,
    temporaryLimitDateRange?.to,
  ]);

  const handleIssueCardSuccess = useCallback(
    async (cardID: string) => {
      showSuccessToast("Card issued", "primary-500");

      const scheduledEvents = createScheduledEventsInput();

      if (scheduledEvents.length) {
        try {
          await createSchedulesMutation.mutateAsync([
            {
              cardID,
              schedules: scheduledEvents,
            },
          ]);
        } catch (error) {
          showErrorToast("Something went wrong. Please try again later");
          window.console.error(error);
        }
      }
      await refetchCards();

      const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
      if (isVirtual) {
        // eslint-disable-next-line promise/prefer-await-to-then
        API.sendIssueVCEmail(user?.ID || cardHolder.cardHolderID).catch((e) =>
          window.console.error(e),
        );
      }
      if (onOk) onOk(user?.fullName, isVirtual);
      onClose();
    },
    [
      cardFormat,
      cardHolder.cardHolderID,
      createSchedulesMutation,
      createScheduledEventsInput,
      onClose,
      onOk,
      refetchCards,
      user?.ID,
      user?.fullName,
    ],
  );

  const handleIssueCardError = useCallback(() => {
    showErrorToast("Something went wrong. Please try again later");
    onClose();
  }, [onClose]);

  const handleUpdateCardDetailsStep = useCallback(() => {
    const isValid = validateFields({
      cardHolder,
      limit,
      isCustomNameChecked,
    });
    const areEventsValid = validateScheduledEventsData({
      limit,
      isTemporaryLimitOpen,
      temporaryLimit,
      temporaryLimitDateRange,
      autoCloseDate,
      isAutoCloseOpen,
      isLockOpen: isLockOpen && !isAdminLocked, // If admin lock card upon issuance - ignore event
      lockStartDate,
      lockEndDate,
    });
    if (isValid && areEventsValid) handleNextStep();
  }, [
    autoCloseDate,
    cardHolder,
    handleNextStep,
    isAdminLocked,
    isAutoCloseOpen,
    isCustomNameChecked,
    isLockOpen,
    isTemporaryLimitOpen,
    limit,
    lockEndDate,
    lockStartDate,
    temporaryLimit,
    temporaryLimitDateRange,
    validateFields,
    validateScheduledEventsData,
  ]);

  const handleIssueCard = useCallback(
    async (issueCard: MutationType) => {
      setIsLoading(true);
      const {
        cardHolderID,
        customFirstName,
        cardHolderFirstName,
        customLastName,
        cardHolderLastName,
      } = cardHolder;

      const values: MutationValues = {
        cardLimit: limit,
        shippingMethod,
        cardFormat,
        firstName: customFirstName ?? cardHolderFirstName,
        lastName: customLastName ?? cardHolderLastName,
        userID: cardHolderID,
        isAdminLocked,
        cardBehavior: getCardBehavior(cardBehavior!, frequency),
      };

      if (templateID) {
        values.templateID = templateID;
      }
      if (cardBehavior === CardBehaviorOptions.customCycle && cadence) {
        values.cadence = cadence;
      }

      await handleRequest(issueCard, values);
    },

    [
      cardBehavior,
      cardFormat,
      cardHolder,
      frequency,
      handleRequest,
      isAdminLocked,
      limit,
      shippingMethod,
    ],
  );

  const handleTemporaryLimitOpen = useCallback(
    (value: boolean) => {
      if (scheduledEventsErrors.temporaryLimit) resetScheduledEventsError("temporaryLimit");
      if (scheduledEventsErrors.temporaryLimitDateRange)
        resetScheduledEventsError("temporaryLimitDateRange");
      setIsTemporaryLimitOpen(value);

      if (value && frequency === "Monthly") {
        setTemporaryLimitDateRange(getEndOfCycleLimit());
      } else {
        setTemporaryLimit(undefined);
        setTemporaryLimitDateRange(undefined);
      }
    },
    [
      scheduledEventsErrors.temporaryLimit,
      scheduledEventsErrors.temporaryLimitDateRange,
      frequency,
      resetScheduledEventsError,
    ],
  );

  const handleTemporaryLimitDateRangeChange = useCallback(
    (range?: DateRange) => {
      if (scheduledEventsErrors.temporaryLimitDateRange)
        resetScheduledEventsError("temporaryLimitDateRange");
      setTemporaryLimitDateRange(range);
    },
    [scheduledEventsErrors.temporaryLimitDateRange, resetScheduledEventsError],
  );

  const handleTemporaryLimitChange = useCallback(
    (value?: number) => {
      if (scheduledEventsErrors.temporaryLimit) resetScheduledEventsError("temporaryLimit");
      setTemporaryLimit(value);
    },
    [scheduledEventsErrors.temporaryLimit, resetScheduledEventsError],
  );

  const handleFrequencyChange = useCallback(
    (value: CardLimitFrequency) => {
      if (scheduledEventsErrors.temporaryLimit) resetScheduledEventsError("temporaryLimit");
      if (scheduledEventsErrors.temporaryLimitDateRange)
        resetScheduledEventsError("temporaryLimitDateRange");

      setFrequency(value);
      if (value === "Monthly") {
        setTemporaryLimitDateRange(getEndOfCycleLimit());
      } else {
        setTemporaryLimitDateRange(undefined);
      }
    },
    [
      scheduledEventsErrors.temporaryLimit,
      scheduledEventsErrors.temporaryLimitDateRange,
      resetScheduledEventsError,
    ],
  );

  const handleAutoCloseOpen = useCallback(
    (value: boolean) => {
      if (scheduledEventsErrors.autoCloseDate) resetScheduledEventsError("autoCloseDate");
      setIsAutoCloseOpen(value);

      if (!value) {
        setAutoCloseDate(undefined);
      }
    },
    [scheduledEventsErrors.autoCloseDate, resetScheduledEventsError],
  );

  const handleAutoCloseDateChange = useCallback(
    (date?: Date) => {
      if (scheduledEventsErrors.autoCloseDate) resetScheduledEventsError("autoCloseDate");
      setAutoCloseDate(date);
    },
    [scheduledEventsErrors.autoCloseDate, resetScheduledEventsError],
  );

  const handleLockOpen = useCallback(
    (value: boolean) => {
      if (scheduledEventsErrors.lockStartDate) resetScheduledEventsError("lockStartDate");
      if (scheduledEventsErrors.lockEndDate) resetScheduledEventsError("lockEndDate");

      setIsLockOpen(value);

      if (!value) {
        setLockStartDate(undefined);
        setLockEndDate(undefined);
        setIsAdminLocked(false);
      }
    },
    [
      scheduledEventsErrors.lockEndDate,
      scheduledEventsErrors.lockStartDate,
      resetScheduledEventsError,
    ],
  );

  const handleLockStartDateChange = useCallback(
    (date?: Date) => {
      if (scheduledEventsErrors.lockStartDate) resetScheduledEventsError("lockStartDate");
      setLockStartDate(date);
    },
    [scheduledEventsErrors.lockStartDate, resetScheduledEventsError],
  );

  const handleLockEndDateChange = useCallback(
    (date?: Date) => {
      if (scheduledEventsErrors.lockEndDate) resetScheduledEventsError("lockEndDate");

      setLockEndDate(date);
    },
    [scheduledEventsErrors.lockEndDate, resetScheduledEventsError],
  );

  const steps: Step[] = useMemo(
    () => [
      {
        title: "Select a card to issue",
        actions: [
          <Button
            key="cancel"
            text="Cancel"
            variant="secondary"
            size="large"
            onClick={closeSidebar}
            tabIndex={0}
          />,
        ],
      },
      {
        title: `Issue ${getCardTitle(cardFormat, cardBehavior)} Card`,
        actions: [
          <Button
            key="back"
            text="Back"
            variant="secondary"
            size="large"
            onClick={handlePrevStep}
            tabIndex={0}
          />,
          <Button
            key="next"
            text="Next"
            variant="primary"
            size="large"
            onClick={handleUpdateCardDetailsStep}
            tabIndex={0}
          />,
        ],
      },
      {
        title: "Review",
        description:
          "Please review the card details before issuing. The user will be notified by email once issued.",
        actions: [
          <Button
            key="back"
            text="Back"
            variant="secondary"
            size="large"
            disabled={isLoading}
            onClick={handlePrevStep}
            tabIndex={0}
          />,
          <Mutation
            key="issue-card"
            mutation={mutation}
            onCompleted={(data: { issueCard: CardType }) => {
              // eslint-disable-next-line promise/prefer-await-to-then
              handleIssueCardSuccess(data.issueCard.ID).catch((e) => window.console.error(e));
            }}
            onError={() => {
              handleIssueCardError();
            }}
          >
            {(issueCard: MutationType, { loading }: { loading: boolean }) => (
              <Button
                key="issue-card"
                text="Issue card"
                variant="primary"
                size="large"
                isLoading={loading || isLoading}
                onClick={async () => await handleIssueCard(issueCard)}
                tabIndex={0}
              />
            )}
          </Mutation>,
        ],
      },
    ],
    [
      cardBehavior,
      cardFormat,
      closeSidebar,
      handleIssueCard,
      handleIssueCardError,
      handleIssueCardSuccess,
      handlePrevStep,
      handleUpdateCardDetailsStep,
      isLoading,
      mutation,
    ],
  );

  const { title, actions, description } = useMemo(() => steps[currentStep]!, [currentStep, steps]);

  return (
    <Sidebar
      title={title}
      titleType={hasAdvancedCardControls ? "h2" : "h1"}
      className={hasAdvancedCardControls ? "w-[40.625rem] max-w-[40.625rem] p-6" : undefined}
      description={description}
      steps={stepsTitle}
      currentStep={currentStep}
      open={open}
      onClose={closeSidebar}
      actionButtons={actions}
    >
      {currentStep === 0 && (
        <CardsList
          onSelect={(format: CardFormat, behavior: CardBehavior) => {
            setCardFormat(format);
            setCardBehavior(behavior);
            setFrequency(behavior === "singleTransaction" ? "Never resets" : "Monthly");
            handleNextStep();
          }}
        />
      )}
      {currentStep === 1 && (
        <DetailsStep
          authUser={authUser}
          validationErrors={errors}
          cardBehavior={cardBehavior}
          cardFormat={cardFormat}
          cardHolder={cardHolder}
          isAdminLocked={isAdminLocked}
          limit={limit}
          setLimit={setLimit}
          isCustomNameChecked={isCustomNameChecked}
          isCardholderEditable={isCardholderEditable}
          resetError={resetError}
          setCardHolder={setCardHolder}
          setIsAdminLocked={setIsAdminLocked}
          setIsCustomNameChecked={setIsCustomNameChecked}
          scheduledEventsErrors={scheduledEventsErrors}
          scheduledEventsWarnings={warnings}
          frequency={frequency}
          temporaryLimit={temporaryLimit}
          temporaryLimitDateRange={temporaryLimitDateRange}
          isTemporaryLimitOpen={isTemporaryLimitOpen}
          onFrequencyChange={handleFrequencyChange}
          onTemporaryLimitChange={handleTemporaryLimitChange}
          onTemporaryLimitDateRangeChange={handleTemporaryLimitDateRangeChange}
          onTemporaryLimitOpen={handleTemporaryLimitOpen}
          isAutoCloseOpen={isAutoCloseOpen}
          autoCloseDate={autoCloseDate}
          onAutoCloseDateChange={handleAutoCloseDateChange}
          onAutoCloseOpen={handleAutoCloseOpen}
          isLockOpen={isLockOpen}
          lockEndDate={lockEndDate}
          lockStartDate={lockStartDate}
          onAdminLockEndDateChange={handleLockEndDateChange}
          onAdminLockOpen={handleLockOpen}
          onAdminLockStartDateChange={handleLockStartDateChange}
          cadence={cadence}
          setCadence={setCadence}
          templateID={templateID}
          setTemplateID={setTemplateID}
          template={template}
          setTemplate={setTemplate}
        />
      )}
      {currentStep === 2 && (
        <ReviewStep
          authUser={authUser}
          user={user}
          limit={limit}
          cardHolder={cardHolder}
          isAdminLocked={isAdminLocked}
          setShippingMethod={setShippingMethod}
          shippingMethod={shippingMethod}
          cardBehavior={cardBehavior}
          cardFormat={cardFormat}
          frequency={frequency}
          temporaryLimit={temporaryLimit}
          temporaryLimitDateRange={temporaryLimitDateRange}
          autoCloseDate={autoCloseDate}
          lockStartDate={lockStartDate}
          lockEndDate={lockEndDate}
          cadence={cadence}
          template={template}
        />
      )}
    </Sidebar>
  );
};
