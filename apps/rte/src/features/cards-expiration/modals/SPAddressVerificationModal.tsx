import { useCallback, useContext, useState } from "react";
import { useMutation } from "react-apollo";

import { Button, Modal, Text } from "@core/ui";

import CalendarIcon from "../../../assets/imgs/calendar.svg?react";
import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { showErrorToast, showSuccessToast } from "../../../components/Toast";
import { GET_ME } from "../../../services/graphql/queries";
import { VERIFY_ADDRESS } from "../cardsExpiration.utils";

export const SPAddressVerificationModal = () => {
  const {
    userAddress,
    shippingMonth,
    showAddressVerificationUI,
    setShowAddressVerificationUI,
    handleSPAddressVerification,
  } = useContext(CardExpirationContext);
  const [verifyAddress] = useMutation(VERIFY_ADDRESS, { refetchQueries: [{ query: GET_ME }] });

  const { address, address2, city, state, postalCode, country } = userAddress ?? {};

  const [isModalVisible, setIsModalVisible] = useState(Boolean(showAddressVerificationUI));

  const handleYes = async () => {
    try {
      await verifyAddress({
        variables: { input: { isVerified: true } },
      });
      setShowAddressVerificationUI(false);
      setIsModalVisible(false);
      showSuccessToast("Shipping address verified");
    } catch {
      showErrorToast("Shipping address verification failed", "An error occurred please try again.");
    }
  };

  const handleNo = useCallback(() => {
    setIsModalVisible(false);

    handleSPAddressVerification();
  }, [handleSPAddressVerification]);

  const handleClose = () => {
    setIsModalVisible(false);
  };

  return (
    <Modal
      open={isModalVisible}
      leadingIcon={<CalendarIcon />}
      iconPosition="center"
      closeModal={handleClose}
      closeOnClickOutside={false}
      width="small"
      showCloseButton
      actionButtons={[
        <Button
          key="No"
          variant="secondary"
          text="No, edit address"
          size="large"
          onClick={handleNo}
        />,
        <Button key="Yes" text="Yes, that&rsquo;s correct" size="large" onClick={handleYes} />,
      ]}
      className="min-h-[22.45rem] min-w-[32.625rem] auto-rows-min content-end gap-4"
    >
      <div className="mb-[1rem] flex justify-center">
        <Text variant="h1" weight="bold">
          Verify your address
        </Text>
      </div>
      <div className="mb-3 text-center">
        <Text color="text-500">{`Your cards are expiring soon and will ship out in ${shippingMonth}.`}</Text>
        <Text color="text-500">Is this the correct address to send your replacement cards to?</Text>
      </div>
      <div className="mb-6 rounded-lg bg-neutral-100 p-4">
        {userAddress && (
          <>
            <Text color="text-500">{address ?? address2}</Text>
            <Text color="text-400">
              {city}, {state} {postalCode}, {country}
            </Text>
          </>
        )}
      </div>
    </Modal>
  );
};
