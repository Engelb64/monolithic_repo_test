import type { CardBehavior, CardStatus } from "../../common/types";
import type { SecurityInfo } from "../CardPreview/types";
import { CardContainer } from "./CardContainer";
import { CardInfo } from "./CardInfo";
import { CardSecurityInfo } from "./CardSecurityInfo";
import { getCardBackgroundUrl } from "./utils";

export type CardPreviewProps = {
  amount: number;
  amountDescription: string;
  cardBehavior: CardBehavior;
  isVirtual: boolean;
  name: string;
  statuses: CardStatus[];
  cardLast4?: string;
  isAdminLocked?: boolean;
  isPendingClose?: boolean;
  securityInfo?: SecurityInfo;
};

export const CardPreview = ({
  isVirtual,
  name,
  amount,
  amountDescription = "Available",
  cardLast4,
  cardBehavior,
  statuses,
  securityInfo,
  isAdminLocked,
  isPendingClose,
}: CardPreviewProps) => {
  const backgroundUrl = getCardBackgroundUrl(isVirtual, cardBehavior);

  return (
    <CardContainer isPendingClose={isPendingClose} backgroundUrl={backgroundUrl}>
      {securityInfo ? (
        <CardSecurityInfo isVirtual={isVirtual} securityInfo={securityInfo} name={name} />
      ) : (
        <CardInfo
          statuses={statuses}
          isVirtual={isVirtual}
          amount={amount}
          name={name}
          cardLast4={cardLast4}
          amountDescription={amountDescription}
          isAdminLocked={isAdminLocked}
          isPendingClose={isPendingClose}
        />
      )}
    </CardContainer>
  );
};

export default CardPreview;
