import { useCallback, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import dayjs from "dayjs";

import { Button, DatePicker, Icon, Modal, Text } from "@core/ui";

import type { Cardholder, CardType } from "../../common/types";
import { createCardSchedule, updateCardSchedule } from "../../services/rest/schedules/api";
import type { CardScheduleInput } from "../../services/rest/schedules/schedules";
import { CARD_TYPE } from "../../utils/constants";
import { Label } from "../CardControlsSidebar/components/Label";
import {
  checkDatesForConflict,
  createScheduleObject,
  getDisabledDates,
  normalizeDate,
} from "../CardControlsSidebar/utils";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";

type Props = {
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

const getScheduleInfoText = (startDate?: Date, endDate?: Date) => {
  let datePart = "..";
  if (startDate) {
    datePart = normalizeDate(startDate, "MMM D, YYYY");
  }
  if (endDate) {
    datePart += ` to ${normalizeDate(endDate, "MMM D, YYYY")}`;
  }
  return `Admin lock card from ${datePart}.`;
};

export const ScheduleAdminLockModal = ({ card, cardholder, isOpen, onClose, onConfirm }: Props) => {
  const { firstName = "", lastName = "" } = cardholder ?? {};
  const { cardFormat, cardBehavior, last4, isAdminLocked, scheduledEvents, ID } = card;
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const cardName = `${firstName} ${lastName}`;

  const { initialEndDate, initialStartDate, scheduleID } = useMemo(() => {
    const result: { initialEndDate?: Date; initialStartDate?: Date; scheduleID?: string } = {};
    const activeSchedule = scheduledEvents?.find((event) => event.type === "admin-lock");

    if (isAdminLocked && activeSchedule) {
      result.scheduleID = activeSchedule.id;
      result.initialStartDate = dayjs(activeSchedule.effectiveDate).startOf("day").toDate();
      if (activeSchedule.endDate) {
        result.initialEndDate = dayjs(activeSchedule.endDate).startOf("day").toDate();
      }
    }
    return result;
  }, [isAdminLocked, scheduledEvents]);

  const [errors, setErrors] = useState<{ endDate?: string; startDate?: string }>({});
  const [startDate, setStartDate] = useState<Date | undefined>(initialStartDate);
  const [endDate, setEndDate] = useState<Date | undefined>(initialStartDate);
  const [isLoading, setIsLoading] = useState(false);

  const cardTypeText = getCardTypeText(isVirtual, cardBehavior);

  const disableSelection = useMemo(() => getDisabledDates(), []);

  const createScheduleMutation = useMutation({
    mutationFn: ({ cardID, schedule }: CreateScheduleMutationProps) =>
      createCardSchedule(cardID, schedule),
  });

  const updateScheduleMutation = useMutation({
    mutationFn: ({ cardID, scheduleID: eventID, schedule }: UpdateScheduleMutationProps) =>
      updateCardSchedule(cardID, eventID, schedule),
  });

  const handleSave = useCallback(async () => {
    if (!startDate) {
      setErrors((prevState) => ({ ...prevState, startDate: "Please select a date" }));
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
          endDate: "The end date cannot be earlier than the start date",
        }));
        return;
      }
    }

    const schedule = createScheduleObject({
      type: "admin-lock",
      effectiveDate: startDate,
      endDate,
    });

    try {
      setIsLoading(true);
      await (scheduleID
        ? updateScheduleMutation.mutateAsync({ cardID: ID, scheduleID, schedule })
        : createScheduleMutation.mutateAsync({ cardID: ID, schedule }));
      showSuccessToast("Card controls updated", "primary-500");
      if (onConfirm) await onConfirm();
    } catch (e) {
      window.console.error(e);
      showErrorToast("Something went wrong. Please try again later");
    } finally {
      setIsLoading(false);
      onClose();
    }
  }, [
    startDate,
    endDate,
    scheduleID,
    updateScheduleMutation,
    ID,
    createScheduleMutation,
    onConfirm,
    onClose,
  ]);

  const handleStartDateChange = useCallback(
    (date?: Date) => {
      if (errors.startDate) setErrors((prevState) => ({ ...prevState, startDate: undefined }));
      setStartDate(date);
    },
    [errors.startDate],
  );

  const handleEndDateChange = useCallback(
    (date?: Date) => {
      if (errors.endDate) setErrors((prevState) => ({ ...prevState, endDate: undefined }));
      setEndDate(date);
    },
    [errors.endDate],
  );

  const handleClose = useCallback(() => {
    setStartDate(undefined);
    setEndDate(undefined);
    setErrors({});
    onClose();
  }, [onClose]);

  return (
    <Modal
      className="min-w-[41.6875rem]"
      open={isOpen}
      closeModal={handleClose}
      actionButtons={[
        <Button
          key="Cancel"
          text="Cancel"
          size="large"
          variant="secondary"
          disabled={isLoading}
          onClick={handleClose}
        />,
        <Button
          key="Schedule"
          text="Schedule"
          size="large"
          variant="primary"
          isLoading={isLoading}
          onClick={handleSave}
        />,
      ]}
      title="Set a schedule to admin lock card"
      subtitle="Set a schedule for when you want this card to be locked."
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
        <div className="flex items-start gap-3.5 self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-[1.125rem]">
          <div className="flex flex-[1_0_0] flex-col items-start self-stretch">
            <Label text="Start date" required />
            <DatePicker
              placeholder="Add date"
              onChange={handleStartDateChange}
              disableSelection={disableSelection}
              initialDate={initialStartDate}
              disabled={Boolean(initialStartDate)}
              error={Boolean(errors.startDate)}
            />
            {errors.startDate && (
              <Text variant="subtext" color="danger-600">
                {errors.startDate}
              </Text>
            )}
          </div>
          <div className="flex flex-[1_0_0] flex-col items-start self-stretch">
            <Label text="End date (optional)" required={false} />

            <DatePicker
              placeholder="Add date"
              onChange={handleEndDateChange}
              disableSelection={disableSelection}
              initialDate={initialEndDate}
              error={Boolean(errors.endDate)}
            />
            {errors.endDate && (
              <Text variant="subtext" color="danger-600">
                {errors.endDate}
              </Text>
            )}
          </div>
        </div>
        <Text>{getScheduleInfoText(startDate || initialStartDate, endDate || initialEndDate)}</Text>
      </div>
    </Modal>
  );
};
