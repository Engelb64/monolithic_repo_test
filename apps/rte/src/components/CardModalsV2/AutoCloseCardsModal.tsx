import { useCallback, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import dayjs from "dayjs";

import { Button, DatePicker, Modal, Text } from "@core/ui";

import type { CardType } from "../../common/types";
import { createCardSchedulesBulk } from "../../services/rest/schedules/api";
import { Label } from "../CardControlsSidebar/components/Label";
import { createScheduleObject, normalizeDate } from "../CardControlsSidebar/utils";
import { showErrorToast, showSuccessToast } from "../Toast";

type CloseCardsModalProps = {
  cards: CardType[];
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => Promise<void> | void;
};

const getScheduleInfoText = (isMultiple: boolean, date?: Date) => {
  if (!date) return `Close card${isMultiple ? "s" : ""} on ...`;
  return `Close card${isMultiple ? "s" : ""} on ${normalizeDate(date, "MMM D, YYYY")}.`;
};

export const AutoCloseCardsModal = ({
  cards,
  isOpen,
  onClose,
  onConfirm,
}: CloseCardsModalProps) => {
  const [date, setDate] = useState<Date>();
  const [error, setError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const createSchedulesMutation = useMutation({
    mutationFn: createCardSchedulesBulk,
    onSuccess: () => showSuccessToast("Card controls updated", "primary-500"),
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const handleSave = useCallback(async () => {
    if (!date) {
      setError(true);
      return;
    }
    setIsLoading(true);
    try {
      const schedule = createScheduleObject({
        type: "close",
        effectiveDate: date,
      });
      const input = cards.map(({ ID }) => ({ cardID: ID, schedules: [schedule] }));
      await createSchedulesMutation.mutateAsync(input);
      setIsLoading(false);
      if (onConfirm) await onConfirm();
    } catch (err) {
      setIsLoading(false);

      window.console.error(err);
    } finally {
      onClose();
    }
  }, [cards, createSchedulesMutation, date, onClose, onConfirm]);

  const handleDateChange = useCallback((newDate?: Date) => {
    setError(false);
    setDate(newDate);
  }, []);

  const handleClose = useCallback(() => {
    setError(false);
    setDate(undefined);
    onClose();
  }, [onClose]);

  const isMultiple = cards.length > 1;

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
          key="Save"
          text="Save"
          size="large"
          variant="primary"
          isLoading={isLoading}
          onClick={handleSave}
        />,
      ]}
      title={`Set a date to auto-close ${isMultiple ? "cards" : "card"}`}
      subtitle={`Set a date for when ${
        isMultiple ? "cards" : "the card"
      } will automatically close. You will be sent a reminder prior to the date ${
        isMultiple ? "that they" : "when it"
      } will close.`}
    >
      <div className="flex flex-col items-start gap-[1.125rem] self-stretch">
        <div className="flex flex-col items-start self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-[1.125rem]">
          <div className="flex w-[18.75rem] flex-col items-start">
            <Label text="Effective date" required />

            <DatePicker
              onChange={handleDateChange}
              disableSelection={{ before: dayjs().toDate() }}
              placeholder="Add date"
              error={error}
            />
          </div>
          {error && (
            <Text variant="subtext" color="danger-600">
              Please select a date
            </Text>
          )}
        </div>
        <Text>{getScheduleInfoText(isMultiple, date)}</Text>
      </div>
    </Modal>
  );
};
