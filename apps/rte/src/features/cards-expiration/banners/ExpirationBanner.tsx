import { useContext } from "react";
import dayjs from "dayjs";

import { Icon, Text } from "@core/ui";

import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import type { BannerField } from "../../../components/CardIssue/DetailsStep";
import { DATE_FORMAT, EXPIRATION_BANNER_TEXT } from "../cardsExpiration.utils";

type ExpirationBannerProps = {
  field: BannerField;
};

export const ExpirationBanner = ({ field }: ExpirationBannerProps) => {
  const { name } = field;
  const { expirationYYMM, banners, isCardReIssuanceEnabled } = useContext(CardExpirationContext);

  const showExpirationBanner =
    isCardReIssuanceEnabled && banners?.cardReissuance["ui-approaching-new-expiration-admin"];
  const text =
    name &&
    EXPIRATION_BANNER_TEXT[name]?.replace(
      "{{Date}}",
      dayjs(expirationYYMM, "YYMM").utc().endOf("month").format(DATE_FORMAT),
    );

  return showExpirationBanner ? (
    <div className="mt-4 flex w-full justify-between rounded-lg border border-solid border-primary-400 bg-primary-200 p-3">
      <div className="flex gap-x-2">
        <Icon name="CircleAlert" color="primary-400" size="small" />
        <Text variant="medium">{text}</Text>
      </div>
    </div>
  ) : null;
};
