import { useMemo } from "react";

import type { CardType } from "../../../common/types";
import { CARD_TYPE } from "../../../utils/constants";
import { ExpenseStatuses } from "../../../utils/expense";
import { CardInfoContainer, CardName, CardNameSubtitle, GrayCell } from "./styles";
import type { ColumnProps } from "./types";

const getCardType = ({
  cardFormat,
  cardBehavior,
}: Pick<CardType, "cardBehavior" | "cardFormat">) => {
  if (cardFormat === CARD_TYPE.PHYSICAL) return "Physical card";
  return cardBehavior === "singleTransaction" ? "One-time virtual card" : "Virtual card";
};

const CardColumn = ({ expense }: ColumnProps) => {
  const isDim = expense.status === ExpenseStatuses.PendingSettlement;

  const subtitle = useMemo(() => {
    if (!expense.card) {
      return null;
    }

    return `${getCardType(expense.card)} ${expense.card.last4 ? `(...${expense.card.last4})` : ""}`;
  }, [expense]);

  if (expense.isOOP) {
    const title = "Out of pocket";

    return isDim ? <GrayCell>{title}</GrayCell> : <div>{title}</div>;
  }

  if (!expense.card) {
    return null;
  }

  return (
    <CardInfoContainer>
      <CardName {...{ isDim }}>{expense.card.fullName ?? expense.user?.fullName}</CardName>
      <CardNameSubtitle {...{ isDim }}>{subtitle}</CardNameSubtitle>
    </CardInfoContainer>
  );
};

export default CardColumn;
