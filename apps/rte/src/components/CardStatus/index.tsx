import { Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import type { CardStatus as CardStatusType } from "../../common/types";

type CardStatusProps = {
  statusCode: CardStatusType;
  statusLabel?: string;
};

const getStatusColor = (status: CardStatusType) => {
  switch (status) {
    case "Open":
      return Colors.success_green;
    case "Lost":
    case "NoWithdrawals":
    case "Inactive":
    case "FraudBlocked":
      return Colors.danger_red;
    default:
      return Colors.midnight;
  }
};

const CardStatus = ({ statusCode, statusLabel, ...otherProps }: CardStatusProps) => {
  return (
    <Inline
      flex={false}
      left="Card status:"
      right={statusLabel}
      leftStyle={{ color: Colors.monumental }}
      rightStyle={{ color: getStatusColor(statusCode) }}
      {...otherProps}
    />
  );
};

export default CardStatus;
