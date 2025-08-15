import { useContext, useState } from "react";

import { metricEvents } from "@core/metric-events/browser";
import { Button, Modal, Text } from "@core/ui";

import MailIcon from "../../../assets/imgs/mail-open.svg?react";
import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";

export const CardPossessionConfirmationModal = () => {
  const { setShowThanksModal, setShowAddressConfirmationModal, banners, isCardReIssuanceEnabled } =
    useContext(CardExpirationContext);
  const isCardPossessionConfirmed = localStorage.getItem("ui-did-receive-card");

  const [showModal, setShowModal] = useState(
    Boolean(
      isCardReIssuanceEnabled &&
        banners?.cardReissuance["ui-did-receive-card"] &&
        isCardPossessionConfirmed !== "true",
    ),
  );

  const handleYes = () => {
    setShowModal(false);
    setShowThanksModal("show");
    localStorage.setItem("ui-did-receive-card", "true");
    metricEvents.cardRenewalReceived({
      "card renewal received confirmation": "received",
    });
  };

  const handleNo = () => {
    setShowModal(false);
    setShowAddressConfirmationModal(true);
  };

  return (
    <Modal
      open={showModal}
      leadingIcon={<MailIcon />}
      iconPosition="center"
      closeModal={() => {}} // User needs to take action
      actionButtons={[
        <Button key="No" variant="secondary" text="No, not yet" size="large" onClick={handleNo} />,
        <Button key="Yes" text="Yes, I have" size="large" onClick={handleYes} />,
      ]}
      extraSpacing
      className="min-h-[19.125rem] min-w-[36.85rem] auto-rows-min content-end gap-4"
    >
      <div className="mb-[3rem] flex justify-center">
        <Text variant="h2" weight="bold">
          Did you receive your replacement cards?
        </Text>
      </div>
    </Modal>
  );
};
