import { useCallback, useContext } from "react";
import { useMutation } from "react-apollo";

import { Button, Text } from "@core/ui";

import AlertIcon from "../../../assets/imgs/alert_triangle.svg";
import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { showErrorToast, showSuccessToast } from "../../../components/Toast";
import { GET_ME } from "../../../services/graphql/queries";
import { VERIFY_ADDRESS } from "../cardsExpiration.utils";

export const SPAddressVerificationBanner = () => {
  const {
    userAddress,
    shippingMonth,
    setShowAddressVerificationUI,
    showAddressVerificationUI,
    handleSPAddressVerification,
  } = useContext(CardExpirationContext);
  const [verifyAddress, { loading }] = useMutation(VERIFY_ADDRESS, {
    refetchQueries: [{ query: GET_ME }],
  });

  const { address, address2, city, state, postalCode, country } = userAddress ?? {};

  const billingAddress = `${address ?? address2}${
    address2 ? `, ${address2} ` : " "
  }${city}, ${state} ${postalCode}, ${country}`;

  const handleNo = useCallback(() => {
    handleSPAddressVerification();
  }, [handleSPAddressVerification]);

  const handleYes = async () => {
    try {
      await verifyAddress({
        variables: { input: { isVerified: true } },
      });
      setShowAddressVerificationUI(false);
      showSuccessToast("Shipping address verified");
    } catch {
      showErrorToast("Shipping address verification failed", "An error occurred please try again.");
    }
  };

  return showAddressVerificationUI ? (
    <div className="mb-2 mt-4 flex w-full justify-between rounded-lg border border-solid border-warning-500 bg-warning-300 p-3">
      <div className="flex items-start gap-x-2">
        <img src={AlertIcon} alt="alert icon" className="my-1 w-[1.125rem]" />
        <div>
          <Text weight="bold">
            {`Your physical cards are expiring soon and will ship out in ${shippingMonth}. Is this the correct
            address to send your replacement cards to?`}
          </Text>
          <Text>{billingAddress}</Text>
        </div>
      </div>
      <div className="m-2 flex items-center gap-x-2">
        <Button variant="ghost" text="No" onClick={handleNo} disabled={loading} />
        <Button variant="ghost" text="Yes" onClick={handleYes} disabled={loading} />
      </div>
    </div>
  ) : null;
};
