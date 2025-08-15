import { useCallback, useMemo, useState } from "react";
import { useMutation } from "react-apollo";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Icon, Modal, Text } from "@core/ui";

import AlertIcon from "../../assets/imgs/alert_circle_fill.svg?react";
import AlertTriangleIcon from "../../assets/imgs/alert_triangle.svg";
import type { Cardholder, CardType } from "../../common/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { normalizeDate } from "../CardControlsSidebar/utils";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";
import { AutoCloseCardsModal } from "./AutoCloseCardsModal";

type CloseCardModalProps = {
  card: CardType;
  isOpen: boolean;
  onClose: () => void;
  cardholder?: Cardholder;
  onConfirm?: () => Promise<void> | void;
};

export const CloseCardModal = ({
  card,
  cardholder,
  isOpen,
  onClose,
  onConfirm,
}: CloseCardModalProps) => {
  const { firstName = "", lastName = "" } = cardholder ?? {};
  const { cardFormat, cardBehavior, last4, ID, scheduledEvents } = card;
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const isOneTime = cardBehavior === "singleTransaction";

  const cardName = `${firstName} ${lastName}`;

  const [isAutoCloseModalOpen, setIsAutoCloseModalOpen] = useState(false);

  const cardTypeText = getCardTypeText(isVirtual, cardBehavior);

  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");

  const activeSchedule = useMemo(
    () => scheduledEvents?.find((event) => event.type === "close"),
    [scheduledEvents],
  );

  const [updateCardStatus, { loading }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      showSuccessToast("Card closed", "primary-500");
    },
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const handleSave = useCallback(async () => {
    try {
      await updateCardStatus({
        variables: { id: ID, statusCode: cardStatusCodesEnums.Closed },
      });
      if (onConfirm) await onConfirm();
    } catch (error) {
      window.console.error(error);
    } finally {
      onClose();
    }
  }, [ID, onClose, onConfirm, updateCardStatus]);

  const actionButtons = useMemo(() => {
    const primaryButton =
      hasScheduledCardClosure && !activeSchedule && !isOneTime ? (
        <Button
          key="auto-close"
          text="Set auto-close date"
          size="large"
          variant="secondary"
          disabled={loading}
          onClick={() => setIsAutoCloseModalOpen(true)}
        />
      ) : (
        <Button
          key="Cancel"
          text="Cancel"
          size="large"
          variant="secondary"
          disabled={loading}
          onClick={onClose}
        />
      );
    return [
      primaryButton,
      <Button
        key="Close"
        text="Close"
        size="large"
        variant="destructive"
        isLoading={loading}
        onClick={handleSave}
      />,
    ];
  }, [activeSchedule, handleSave, hasScheduledCardClosure, loading, onClose]);

  const subtitle = activeSchedule ? (
    <>
      <b>Closing this card now will remove the upcoming auto-close schedule</b>. This card will be
      permanently removed from the user&apos;s account and this action <b>cannot be undone</b>.
    </>
  ) : (
    <>
      This card will be permanently removed from the user&apos;s account and{" "}
      <b>this action cannot be undone</b>.
    </>
  );

  return (
    <>
      <Modal
        className="min-w-[41.6875rem]"
        open={isOpen && !isAutoCloseModalOpen}
        closeModal={onClose}
        actionButtons={actionButtons}
        title="Do you want to close this card?"
        subtitle={subtitle}
        leadingIcon={<AlertIcon />}
        showHeaderCloseButton={!activeSchedule}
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
          {activeSchedule && (
            <div className="flex flex-col items-start gap-2">
              <div className="flex items-center gap-1">
                <img src={AlertTriangleIcon} alt="alert icon" />
                <Text variant="medium">
                  Closing this card will remove the upcoming auto-close schedule.
                </Text>
              </div>
              <Text>{normalizeDate(activeSchedule.effectiveDate, "MMM D, YYYY")}</Text>
            </div>
          )}
        </div>
      </Modal>
      <AutoCloseCardsModal
        cards={[card]}
        onClose={() => setIsAutoCloseModalOpen(false)}
        onConfirm={onClose}
        isOpen={isAutoCloseModalOpen}
      />
    </>
  );
};
