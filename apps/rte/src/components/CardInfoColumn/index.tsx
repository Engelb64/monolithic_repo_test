import { useCallback, useMemo, type MouseEvent } from "react";

import {
  DarkGrayLabel,
  LinkStyled,
  PendingIcon,
  StyledSkeleton,
  SupplementaryLabel,
} from "./styles";
import type {
  CardInfoColumnProps,
  CurrentCardsLabelProps,
  PendingCardRequestsLabelProps,
} from "./types";

const CurrentCardsLabel = ({ cardsAmount }: CurrentCardsLabelProps) => {
  const text = useMemo(() => {
    switch (cardsAmount) {
      case 0:
        return "No card";
      case 1:
        return "1 current card";
      default:
        return `${cardsAmount} current cards`;
    }
  }, [cardsAmount]);

  if (cardsAmount === 0) {
    return <DarkGrayLabel>{text}</DarkGrayLabel>;
  }

  return <div>{text}</div>;
};

const PendingCardRequestsLabel = ({ pendingCardRequests }: PendingCardRequestsLabelProps) => {
  const text = useMemo(() => {
    if (pendingCardRequests === 1) {
      return "1 request pending";
    }

    return `${pendingCardRequests} requests pending`;
  }, [pendingCardRequests]);

  if (pendingCardRequests <= 0) {
    return null;
  }

  return (
    <SupplementaryLabel>
      <PendingIcon />
      {text}
    </SupplementaryLabel>
  );
};

const CardInfoColumn = ({
  user,
  loading,
  cardCount,
  pendingCardRequestCount,
  actionLabel,
  onAction,
  actionDisabled,
}: CardInfoColumnProps) => {
  const handleClick = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      e.stopPropagation();

      if (!actionDisabled) {
        onAction(user);
      }
    },
    [actionDisabled, onAction, user],
  );

  if (user.archived) {
    return null;
  }

  if (user.loginRestricted) {
    return <DarkGrayLabel>No Center access</DarkGrayLabel>;
  }

  if (loading) {
    return <StyledSkeleton {...{ paragraph: { rows: 1, width: 116 }, title: false }} />;
  }

  if (cardCount === 0 && pendingCardRequestCount === 0) {
    return (
      <LinkStyled {...{ onClick: handleClick, $disabled: !!actionDisabled }}>
        {actionLabel}
      </LinkStyled>
    );
  }

  return (
    <>
      <CurrentCardsLabel {...{ cardsAmount: cardCount }} />
      <PendingCardRequestsLabel {...{ pendingCardRequests: pendingCardRequestCount }} />
    </>
  );
};

export default CardInfoColumn;
