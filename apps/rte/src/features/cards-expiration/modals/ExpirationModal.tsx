import { useContext } from "react";
import dayjs from "dayjs";

import { Button, Modal, Text } from "@core/ui";

import CalendarIcon from "../../../assets/imgs/calendar.svg?react";
import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { DATE_FORMAT } from "../cardsExpiration.utils";

export const ExpirationModal = () => {
  const { setShowSidebar, expirationYYMM, modalStatus, setModalStatus } =
    useContext(CardExpirationContext);

  const handleRemindMeLater = () => {
    setModalStatus("dismissed");
  };

  const handleContinue = () => {
    setModalStatus("dismissed");
    setShowSidebar(true);
  };

  const expirationDate = dayjs(expirationYYMM, "YYMM").utc().endOf("month").format(DATE_FORMAT);

  return (
    <Modal
      open={modalStatus === "true"}
      leadingIcon={<CalendarIcon />}
      iconPosition="center"
      closeModal={() => {}} // User needs to take action
      extraSpacing
      actionButtons={[
        <Button
          key="Reminder"
          variant="ghost"
          text="Remind me later"
          size="large"
          onClick={handleRemindMeLater}
        />,
        <Button key="Continue" text="Continue" size="large" onClick={handleContinue} />,
      ]}
      className="min-h-[22.45rem] min-w-[36.85rem] auto-rows-min content-end gap-4"
    >
      <div className="mb-6 space-y-3 text-center">
        <Text variant="h1" weight="bold">
          All cards will expire soon
        </Text>
        <Text color="text-400">
          All cards will expire on <span className="text-text-500">{expirationDate}</span>. To get
          started, we need you to choose a preferred shipping method for where replacement cards
          will be sent to.
        </Text>
      </div>
    </Modal>
  );
};
