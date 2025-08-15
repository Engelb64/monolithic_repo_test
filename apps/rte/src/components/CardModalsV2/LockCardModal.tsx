import { useCallback, useMemo, useState } from "react";
import { useMutation } from "react-apollo";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Icon, Modal, RadioGroup, RadioGroupItem, Separator, Text } from "@core/ui";

import AlertIcon from "../../assets/imgs/alert_triangle.svg";
import type { Cardholder, CardType } from "../../common/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";
import { ScheduleAdminLockModal } from "./ScheduleAdminLockModal";
import { getScheduleInfoText } from "./utils";

type LockType = "spender-lock" | "admin-lock";

type LockCardModalProps = {
  card: CardType;
  isOpen: boolean;
  onClose: () => void;
  cardholder?: Cardholder;
  onConfirm?: () => Promise<void> | void;
};

type MutationVariables = {
  id: string;
  statusCode: string;
  isAdminLocked?: boolean;
};

export const LockCardModal = ({
  cardholder,
  card,
  isOpen,
  onClose,
  onConfirm,
}: LockCardModalProps) => {
  const { firstName = "", lastName = "" } = cardholder ?? {};
  const { cardFormat, cardBehavior, last4, ID, statusCode, isAdminLocked, scheduledEvents } = card;
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const isOneTime = cardBehavior === "singleTransaction";

  const cardName = `${firstName} ${lastName}`;

  const hasAdminLock = useFlag("release-admin-lock");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const cardTypeText = getCardTypeText(isVirtual, cardBehavior);

  const lockSchedule = useMemo(
    () => scheduledEvents?.find((event) => event.type === "admin-lock"),
    [scheduledEvents],
  );
  const unlockSchedule = useMemo(
    () => scheduledEvents?.find((event) => event.type === "admin-unlock"),
    [scheduledEvents],
  );

  const initialLockType =
    statusCode === "Inactive" && !isAdminLocked ? "spender-lock" : "admin-lock";

  const [lockType, setLockType] = useState<LockType>(initialLockType);

  const [isScheduledLockModalOpen, setIsScheduledLockModalOpen] = useState(false);

  const [updateCardStatus, { loading }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      showSuccessToast("Card locked", "primary-500");
    },
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
  });

  const handleLockChange = useCallback((value: LockType) => {
    setLockType(value);
  }, []);

  const handleSave = useCallback(async () => {
    try {
      const variables: MutationVariables = { id: ID, statusCode: cardStatusCodesEnums.Inactive };
      if (hasAdminLock) {
        variables.isAdminLocked = lockType === "admin-lock";
      }
      await updateCardStatus({
        variables,
      });
      if (onConfirm) await onConfirm();
    } catch (e) {
      window.console.error(e);
    } finally {
      onClose();
    }
  }, [ID, hasAdminLock, updateCardStatus, onConfirm, lockType, onClose]);

  const handleScheduleSave = useCallback(async () => {
    try {
      if (onConfirm) await onConfirm();
    } catch (e) {
      window.console.error(e);
    } finally {
      onClose();
    }
  }, [onConfirm, onClose]);

  const hasActiveLockSchedule = lockSchedule && isAdminLocked;
  const hasUpcomingLockSchedule = lockSchedule && !isAdminLocked;
  const hasActiveUnlockSchedule = unlockSchedule && !isAdminLocked;
  const hasUpcomingUnlockSchedule = unlockSchedule && isAdminLocked;

  return (
    <>
      <Modal
        className="min-w-[41.6875rem]"
        open={isOpen && !isScheduledLockModalOpen}
        closeModal={onClose}
        actionButtons={[
          <Button
            key="Cancel"
            text="Cancel"
            size="large"
            variant="secondary"
            disabled={loading}
            onClick={onClose}
          />,
          <Button
            key="Lock"
            text="Lock"
            size="large"
            variant="primary"
            isLoading={loading}
            onClick={handleSave}
          />,
        ]}
        title="Do you want to lock this card?"
        subtitle="Locked cards will decline all charges, including recurring subscriptions. As an admin, you can unlock this card anytime."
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
          {hasAdminLock && (
            <RadioGroup
              value={lockType}
              onValueChange={handleLockChange}
              className="flex flex-col items-start gap-1 self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-2"
            >
              <div className="flex flex-col items-start self-stretch">
                <div className="items-center gap-2 self-stretch bg-neutrals-100 py-2">
                  <RadioGroupItem
                    value="spender-lock"
                    label="Allow the cardholder to unlock their card"
                  />
                </div>
                {lockType === "spender-lock" && hasActiveLockSchedule && (
                  <div className="flex flex-col items-start gap-2 self-stretch">
                    <div className="flex items-center gap-1 pl-6">
                      <img src={AlertIcon} alt="alert icon" />
                      <Text variant="medium">
                        This will remove the current admin lock schedule.
                      </Text>
                    </div>
                    <Text className="pl-6">
                      {getScheduleInfoText(
                        "Admin lock",
                        lockSchedule.effectiveDate,
                        lockSchedule.endDate,
                      )}
                    </Text>
                  </div>
                )}
                {lockType === "spender-lock" && hasUpcomingUnlockSchedule && (
                  <div className="flex flex-col items-start gap-2 self-stretch">
                    <div className="flex items-center gap-1 pl-6">
                      <img src={AlertIcon} alt="alert icon" />
                      <Text variant="medium">
                        This will remove the upcoming admin lock schedule.
                      </Text>
                    </div>
                    <Text className="pl-6">
                      {getScheduleInfoText(
                        "Unlock",
                        unlockSchedule.effectiveDate,
                        unlockSchedule.endDate,
                      )}
                    </Text>
                  </div>
                )}
              </div>
              <Separator color="neutrals-200" orientation="horizontal" />
              <div className="flex flex-col items-start self-stretch">
                <div className="items-center gap-2 self-stretch bg-neutrals-100 py-2">
                  <RadioGroupItem
                    value="admin-lock"
                    label="Do not allow the cardholder to unlock their card"
                  />
                </div>
                {lockType === "admin-lock" && hasUpcomingLockSchedule && (
                  <div className="flex flex-col items-start gap-2 self-stretch">
                    <div className="flex items-center gap-1 pl-6">
                      <img src={AlertIcon} alt="alert icon" />
                      <Text variant="medium">
                        This will remove the upcoming admin lock schedule.
                      </Text>
                    </div>
                    <Text className="pl-6">
                      {getScheduleInfoText(
                        "Admin lock",
                        lockSchedule.effectiveDate,
                        lockSchedule.endDate,
                      )}
                    </Text>
                  </div>
                )}
                {lockType === "admin-lock" && hasActiveUnlockSchedule && (
                  <div className="flex flex-col items-start gap-2 self-stretch">
                    <div className="flex items-center gap-1 pl-6">
                      <img src={AlertIcon} alt="alert icon" />
                      <Text variant="medium">
                        This will remove the current admin lock schedule.
                      </Text>
                    </div>
                    <Text className="pl-6">
                      {getScheduleInfoText(
                        "Unlock",
                        unlockSchedule.effectiveDate,
                        unlockSchedule.endDate,
                      )}
                    </Text>
                  </div>
                )}
                {lockType === "admin-lock" &&
                  hasScheduledCardLock &&
                  !hasActiveLockSchedule &&
                  !hasUpcomingUnlockSchedule &&
                  !hasUpcomingLockSchedule &&
                  !hasActiveUnlockSchedule &&
                  !isAdminLocked &&
                  !isOneTime && (
                    <Button
                      variant="ghost"
                      text="Set admin lock schedule"
                      iconNameRight="ChevronRight"
                      iconPosition="right"
                      size="large"
                      onClick={() => setIsScheduledLockModalOpen(true)}
                    />
                  )}
                {lockType === "admin-lock" && hasActiveLockSchedule && (
                  <Button
                    variant="ghost"
                    text="Edit admin lock schedule"
                    iconNameRight="ChevronRight"
                    iconPosition="right"
                    size="large"
                    onClick={() => setIsScheduledLockModalOpen(true)}
                  />
                )}
              </div>
            </RadioGroup>
          )}
        </div>
      </Modal>
      <ScheduleAdminLockModal
        card={card}
        onClose={() => setIsScheduledLockModalOpen(false)}
        onConfirm={handleScheduleSave}
        cardholder={cardholder}
        isOpen={isScheduledLockModalOpen}
      />
    </>
  );
};
