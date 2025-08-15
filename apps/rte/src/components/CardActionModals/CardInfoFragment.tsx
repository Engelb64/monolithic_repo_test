import CardIcon from "../../assets/imgs/card-icon.svg";
import type { CardFormat } from "../../common/types";
import {
  CardInfoSectionStyled,
  CardNameHolder,
  ImgStyled,
} from "../../features/CardsPage/styledComponents";
import { getFirstLatterUppercase } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";

type CardInfoSectionProps = {
  card: {
    cardFormat?: CardFormat;
    last4?: string;
  };
  userName: string;
};

const CardInfoSection = ({ userName, card }: CardInfoSectionProps) => (
  <CardInfoSectionStyled>
    <CardNameHolder>
      <ImgStyled
        {...{
          src: CardIcon,
          alt: "Card",
          width: "14px",
          height: "14px",
        }}
      />
      {userName}
    </CardNameHolder>
    {` ${getFirstLatterUppercase(card.cardFormat ?? CARD_TYPE.PHYSICAL)} ${
      card?.last4 ? `card (...${card?.last4})` : ""
    }`}
  </CardInfoSectionStyled>
);

export default CardInfoSection;
