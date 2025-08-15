import { Avatar } from "@core/ui-legacy";

import PhysicalCardIcon from "../../../assets/imgs/physical-card-img.svg";
import VirtualCardIcon from "../../../assets/imgs/virtual-card-img.svg";
import type { CardFormat } from "../../../common/types";
import { RedText } from "./styles";

type CardRequestForColumnProps = {
  cardFormat: CardFormat;
  requestedFor: {
    ID: string;
    name: string;
  };
  firstName?: string;
  lastName?: string;
};

const CardRequestForColumn = ({
  cardFormat,
  requestedFor,
  firstName,
  lastName,
}: CardRequestForColumnProps) => (
  <Avatar
    {...{
      userID: requestedFor.ID,
      userColor: "unset",
      src: cardFormat === "virtual" ? VirtualCardIcon : PhysicalCardIcon,
      value: requestedFor.name,
      name: requestedFor.name,
      label: <RedText>New card</RedText>,
      header: [firstName, lastName].filter(Boolean).join(" ") || requestedFor.name,
    }}
  />
);

export default CardRequestForColumn;
