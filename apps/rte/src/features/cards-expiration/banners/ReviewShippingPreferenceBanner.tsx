import { useContext } from "react";

import { Button, Icon, Text } from "@core/ui";

import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { DATE_FORMAT, useStepEndDate } from "../cardsExpiration.utils";

export const ReviewShippingPreferenceBanner = () => {
  const { setShowSidebar, expirationYYMM, setCurrentStep, banners, isCardReIssuanceEnabled } =
    useContext(CardExpirationContext);

  const endDate = useStepEndDate({
    expirationYYMM,
    type: "ui-set-shipping-preference-edit",
    endDaysDefault: 120,
  });

  const showBanner =
    isCardReIssuanceEnabled && banners?.cardReissuance["ui-set-shipping-preference-edit"];
  if (!showBanner) return null;

  const handleReview = () => {
    setCurrentStep("review");
    setShowSidebar(true);
  };

  return (
    <div className="mb-4 flex w-full items-center justify-between rounded-lg border border-solid border-primary-400 bg-primary-200 p-3">
      <div className="flex items-center gap-x-2">
        <Icon
          name="Mailbox"
          color="primary-400"
          background="transparent"
          className="my-1.5 w-min"
          size="small"
        />
        <Text>
          {`All cards are expiring soon. Review your shipping preference before ${endDate.format(
            DATE_FORMAT,
          )}`}
          .
        </Text>
      </div>
      <Button variant="ghost" text="Review" onClick={handleReview} />
    </div>
  );
};
