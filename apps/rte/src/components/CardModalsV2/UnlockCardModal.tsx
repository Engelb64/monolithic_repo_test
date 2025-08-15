import { useCallback, useMemo, useState } from "react";
import { useMutation as useTanstackMutation } from "@tanstack/react-query";
import { useMutation } from "react-apollo";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Icon, Modal, Text } from "@core/ui";

import AlertIcon from "../../assets/imgs/alert_triangle.svg";
import type { Cardholder, CardType } from "../../common/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { createCardSchedule, updateCardSchedule } from "../../services/rest/schedules/api";
import type { CardScheduleInput } from "../../services/rest/schedules/schedules";
import { cardStatusCodesEnums } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { LockSection } from "../CardControlsSidebar/sections/LockSection";
import {
  checkDatesForConflict,
  createScheduleObject,
  parseDate,
} from "../CardControlsSidebar/utils";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";
import { getScheduleInfoText } from "./utils";

type UnlockCardModalProps = {
  card: CardType;
  isOpen: boolean;
  onClose: () => void;
  cardholder?: Cardholder;
  onConfirm?: () => Promise<void> | void;
};

type CreateScheduleMutationProps = {
  cardID: string;
  schedule: CardScheduleInput;
};

type UpdateScheduleMutationProps = CreateScheduleMutationProps & {
  scheduleID: string;
};

const getSubtitle = (hasScheduledCardLock?: boolean, hasUpcomingSchedule?: boolean) => {
  if (!hasScheduledCardLock)
    return "This card can be used again immediately, but you can lock the card again at anytime.";
  return hasUpcomingSchedule
    ? "Unlocking this card will remove the upcoming unlock schedule. You can always add the schedule again when editing card controls. Do you wish to proceed?"
    : "The card will be active again and users will be able to make purchases. You can lock the card again at anytime.";
};

export const UnlockCardModal = ({
  cardholder,
  card,
  isOpen,
  onClose,
  onConfirm,
}: UnlockCardModalProps) => {
  const { firstName = "", lastName = "" } = cardholder ?? {};
  const { cardFormat, cardBehavior, last4, ID, scheduledEvents, isAdminLocked } = card;
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const isOneTime = cardBehavior === "singleTransaction";
  const cardName = `${firstName} ${lastName}`;

  const lockSchedule = useMemo(
    () => scheduledEvents?.find((event) => event.type === "admin-lock"),
    [scheduledEvents],
  );
  const unlockSchedule = useMemo(
    () => scheduledEvents?.find((event) => event.type === "admin-unlock"),
    [scheduledEvents],
  );

  const [errors, setErrors] = useState<{ lockEndDate?: string; lockStartDate?: string }>({});
  const [startDate, setStartDate] = useState<Date | undefined>(
    parseDate(unlockSchedule?.effectiveDate),
  );
  const [endDate, setEndDate] = useState<Date | undefined>(parseDate(unlockSchedule?.endDate));

  const [isScheduleSectionOpen, setIsScheduleSectionOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const cardTypeText = getCardTypeText(isVirtual, cardBehavior);

  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const createScheduleMutation = useTanstackMutation({
    mutationFn: ({ cardID, schedule }: CreateScheduleMutationProps) =>
      createCardSchedule(cardID, schedule),
    onSuccess: () => showSuccessToast("Card controls updated", "primary-500"),
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const updateScheduleMutation = useTanstackMutation({
    mutationFn: ({ cardID, scheduleID, schedule }: UpdateScheduleMutationProps) =>
      updateCardSchedule(cardID, scheduleID, schedule),
    onSuccess: () => showSuccessToast("Card controls updated", "primary-500"),
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const [updateCardStatus, { loading }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      showSuccessToast("Card unlocked", "primary-500");
    },
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const handleSave = useCallback(async () => {
    if (isScheduleSectionOpen) {
      if (!startDate) {
        setErrors((prevState) => ({ ...prevState, lockStartDate: "Please select a date" }));
        return;
      }
      if (endDate) {
        const isBefore = checkDatesForConflict({
          operator: "lt",
          dateToCompare: endDate,
          dateToCompareWithFrom: startDate,
        });

        if (isBefore) {
          setErrors((prevState) => ({
            ...prevState,
            lockEndDate: "The end date cannot be earlier than the start date",
          }));
          return;
        }
      }
    }

    try {
      setIsLoading(true);
      switch (true) {
        case Boolean(isScheduleSectionOpen && startDate && !unlockSchedule): {
          const schedule = createScheduleObject({
            type: "admin-unlock",
            effectiveDate: startDate!,
            endDate,
          });
          await createScheduleMutation.mutateAsync({ cardID: ID, schedule });
          break;
        }
        case Boolean(isScheduleSectionOpen && startDate && unlockSchedule): {
          const schedule = createScheduleObject({
            type: "admin-unlock",
            effectiveDate: startDate!,
            endDate,
          });
          await updateScheduleMutation.mutateAsync({
            cardID: ID,
            scheduleID: unlockSchedule!.id,
            schedule,
          });
          break;
        }
        default: {
          await updateCardStatus({
            variables: { id: ID, statusCode: cardStatusCodesEnums.Open, isAdminLocked: false },
          });
          break;
        }
      }

      if (onConfirm) await onConfirm();
    } catch (error) {
      window.console.error(error);
    } finally {
      setIsLoading(false);
      onClose();
    }
  }, [
    ID,
    createScheduleMutation,
    endDate,
    isScheduleSectionOpen,
    onClose,
    onConfirm,
    startDate,
    unlockSchedule,
    updateCardStatus,
    updateScheduleMutation,
  ]);

  const handleStartDateChange = useCallback(
    (date?: Date) => {
      if (errors.lockStartDate)
        setErrors((prevState) => ({ ...prevState, lockStartDate: undefined }));
      setStartDate(date);
    },
    [errors.lockStartDate],
  );

  const handleEndDateChange = useCallback(
    (date?: Date) => {
      if (errors.lockEndDate) setErrors((prevState) => ({ ...prevState, lockEndDate: undefined }));
      setEndDate(date);
    },
    [errors.lockEndDate],
  );

  const handleOpenChange = useCallback((open: boolean) => {
    if (!open) {
      setStartDate(undefined);
      setEndDate(undefined);
      setErrors({});
    }
    setIsScheduleSectionOpen(open);
  }, []);

  const showScheduleSection = hasScheduledCardLock && isAdminLocked && !isOneTime;

  const hasLockSchedules = Boolean(unlockSchedule || lockSchedule);

  return (
    <Modal
      className="min-w-[41.6875rem]"
      open={isOpen}
      closeModal={onClose}
      actionButtons={[
        <Button
          key="Cancel"
          text="Cancel"
          size="large"
          variant="secondary"
          disabled={loading || isLoading}
          onClick={onClose}
        />,
        <Button
          key="Unlock"
          text="Unlock"
          size="large"
          variant="primary"
          isLoading={loading || isLoading}
          onClick={handleSave}
        />,
      ]}
      title="Do you want to unlock this card?"
      subtitle={getSubtitle(hasScheduledCardLock, Boolean(unlockSchedule))}
    >
      <div className="mb-6 flex flex-col items-start gap-4 self-stretch">
        <div className="flex items-center gap-2">
          <Icon size="small" name="CreditCard" color="text-500" />
          <div className="flex items-center justify-center gap-1">
            <Text variant="medium" weight="bold" color="text-500">
              {cardName}
            </Text>
            <Text variant="medium" color="text-500">
              {cardTypeText} {last4 && `(...${last4})`}
            </Text>
          </div>
        </div>
        {showScheduleSection && unlockSchedule && (
          <div className="flex flex-col items-start gap-2 self-stretch">
            <div className="flex items-center gap-1">
              <img src={AlertIcon} alt="alert icon" />
              <Text variant="medium">
                Unlocking this card will remove the upcoming admin lock schedule.
              </Text>
            </div>
            <Text>
              {getScheduleInfoText("Unlock", unlockSchedule.effectiveDate, unlockSchedule.endDate)}
            </Text>
          </div>
        )}
        {showScheduleSection && lockSchedule && (
          <div className="flex flex-col items-start gap-2 self-stretch">
            <div className="flex items-center gap-1">
              <img src={AlertIcon} alt="alert icon" />
              <Text variant="medium">
                Unlocking this card will remove the upcoming admin lock schedule.
              </Text>
            </div>
            <Text>
              {getScheduleInfoText("Admin lock", lockSchedule.effectiveDate, lockSchedule.endDate)}
            </Text>
          </div>
        )}
        {showScheduleSection && !hasLockSchedules && (
          <LockSection
            action="Unlock"
            open={isScheduleSectionOpen}
            onEndDateChange={handleEndDateChange}
            onStartDateChange={handleStartDateChange}
            onOpenChange={handleOpenChange}
            conflictWarnings={[]}
            errors={errors}
            startDate={startDate}
            endDate={endDate}
            isActiveSchedule={unlockSchedule?.status === "active"}
          />
        )}
      </div>
    </Modal>
  );
};
