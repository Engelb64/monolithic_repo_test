import type { CardType } from "../../../common/types";

export type CardInfoColumnProps = {
  card: CardType;
  onToggleCardSecurityInfo: () => void;
  setCardToActivate: (card: CardType) => void;
  setIsActivateCardWizard: (value: boolean) => void;
  cardSecurityInfo?: {
    securityCode: string;
    unmaskedCardNumber: string;
  };
};

export type CardNameProps = {
  card: CardType;
  cardFormat: string;
};
