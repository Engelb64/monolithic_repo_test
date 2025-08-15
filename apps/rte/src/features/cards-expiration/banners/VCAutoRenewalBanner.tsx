import { useContext, useState } from "react";

import { Button, Icon, Text } from "@core/ui";

import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { VC_AUTORENEWAL_BANNER_DETAILS } from "../cardsExpiration.utils";

type AutoRenewalDetailsKey = keyof typeof VC_AUTORENEWAL_BANNER_DETAILS;

export const VCAutoRenewalBanner = ({ expirationYYMM, last4 }: VCAutoRenewalProps) => {
  const { banners, isCardReIssuanceEnabled } = useContext(CardExpirationContext);

  const shouldDisplayBanners = [
    {
      name: "ui-card-renewal-notification" as AutoRenewalDetailsKey,
      isWithinTimeline: banners?.cardReissuance["ui-card-renewal-notification"],
    },
    {
      name: "ui-new-expiration-detected" as AutoRenewalDetailsKey,
      isWithinTimeline: banners?.cardReissuance["ui-new-expiration-detected"],
    },
  ];

  const stage = shouldDisplayBanners.find((banner) => banner.isWithinTimeline);
  const isBannerDismissed = localStorage.getItem(`${stage?.name}-${last4}`) === "true";
  const [isBannerVisible, setIsBannerVisible] = useState(
    isCardReIssuanceEnabled && stage?.isWithinTimeline && !isBannerDismissed,
  );
  if (!stage) return null;

  const bannerDetails = VC_AUTORENEWAL_BANNER_DETAILS[stage.name];

  const onClose = () => {
    if (last4) localStorage.setItem(`${stage.name}-${last4}`, "true");
    setIsBannerVisible(false);
  };

  return isBannerVisible && bannerDetails ? (
    <div className="mt-4 flex w-full justify-between rounded-lg border border-solid border-primary-400 bg-primary-200 p-3">
      <div className="flex gap-x-2">
        <Icon
          name={bannerDetails.iconName}
          color="primary-400"
          background="transparent"
          className="my-1 w-min"
          size="small"
        />
        <div>
          <Text weight="bold">{bannerDetails.title}</Text>
          <Text>{bannerDetails.text}</Text>
        </div>
      </div>
      <div className="-m-0.5">
        <Button variant="ghost" iconName="X" iconPosition="only" onClick={onClose} />
      </div>
    </div>
  ) : null;
};

export type VCAutoRenewalProps = {
  expirationYYMM: string;
  last4?: string;
};
