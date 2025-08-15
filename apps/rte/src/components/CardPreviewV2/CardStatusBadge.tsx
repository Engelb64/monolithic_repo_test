import { Badge } from "@core/ui";

import type { CardStatus } from "../../common/types";
import { getBadgeVariant, getStatusText } from "./utils";

type CardStatusProps = {
  status: CardStatus;
  isAdminLocked?: boolean;
};

export const CardStatusBadge = ({ status, isAdminLocked }: CardStatusProps) => {
  const statusText = getStatusText(status, isAdminLocked);
  const variant = getBadgeVariant(status);
  return <Badge variant={variant} text={statusText} />;
};
