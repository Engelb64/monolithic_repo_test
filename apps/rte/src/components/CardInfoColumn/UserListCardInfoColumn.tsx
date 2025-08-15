import { Permissions } from "@core/access-checker";
import {
  Icon,
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";

import CardInfoColumn from ".";
import { useHasAccessToUserCard } from "../../utils/entitlements";
import { INSUFFICIENT_PERMISSION_LEVEL_TEXT } from "../InsufficientPermissionLevelTooltip";
import type { CardInfoColumnProps } from "./types";

const UserListCardInfoColumn = ({
  user,
  loading,
  cardCount,
  pendingCardRequestCount,
  actionLabel,
  onAction,
  actionDisabled,
}: CardInfoColumnProps) => {
  const canReadUserCards = useHasAccessToUserCard(Permissions.cards.read, user);
  const canIssueCardForUser = useHasAccessToUserCard(Permissions.cards.action.issue, user);

  if (!canReadUserCards) {
    return (
      <div className="flex items-center gap-1">
        <Text>No access</Text>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center">
                <Icon name="Info" size="xsmall" color="text-400" />
              </div>
            </TooltipTrigger>
            <TooltipContent align="center" className="max-w-[21.875rem] px-4 py-2 shadow-card">
              <Text className="text-wrap" color="primary-600" variant="subtext">
                {INSUFFICIENT_PERMISSION_LEVEL_TEXT}
              </Text>
              <TooltipArrow className="fill-white" />
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    );
  }

  return (
    <CardInfoColumn
      user={user}
      loading={loading}
      cardCount={cardCount}
      pendingCardRequestCount={pendingCardRequestCount}
      actionLabel={actionLabel}
      onAction={onAction}
      actionDisabled={actionDisabled || !canIssueCardForUser}
    />
  );
};

export default UserListCardInfoColumn;
