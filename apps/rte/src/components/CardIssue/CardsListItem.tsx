import { useCallback } from "react";

import { Text } from "@core/ui";

import type { CardBehavior } from "../../common/types";
import { CardThumbnail } from "../CardThumbnail";

type CardsListItemProps = {
  cardBehavior: CardBehavior;
  description: string;
  isVirtual: boolean;
  title: string;
  disabled?: boolean;
  tabIndex?: number;
  onClick?: ({ isVirtual, cardBehavior }) => void;
  renderLabel?: () => JSX.Element;
};

export const CardsListItem = ({
  isVirtual,
  cardBehavior,
  title,
  description,
  onClick,
  renderLabel,
  disabled,
  tabIndex,
}: CardsListItemProps) => {
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const Comp = onClick ? "button" : "div";

  const handleClick = useCallback(() => {
    onClick?.({ isVirtual, cardBehavior });
  }, [isVirtual, cardBehavior, onClick]);

  return (
    <Comp
      className={`flex items-center gap-3 self-stretch rounded border-[1.5px] border-solid border-neutrals-200 ${
        onClick ? "bg-neutrals-50" : "bg-neutrals-100"
      } px-3 py-4 ${disabled ? "pointer-events-none cursor-not-allowed opacity-70" : ""}`}
      onClick={onClick && handleClick}
      disabled={disabled}
      style={onClick && { cursor: "pointer" }}
      tabIndex={tabIndex}
    >
      <CardThumbnail isVirtual={isVirtual} cardBehavior={cardBehavior} />
      <div className="flex flex-[1_0_0] flex-col items-start">
        <div className="flex items-center justify-between self-stretch">
          <Text
            variant={onClick ? "body" : "medium"}
            weight={onClick ? "normal" : "bold"}
            color={onClick ? "text-500" : "text-400"}
          >
            {title}
          </Text>
          {renderLabel?.()}
        </div>
        <Text
          className="text-left"
          variant={onClick ? "subtext" : "body"}
          color={onClick ? "text-400" : "text-500"}
        >
          {description}
        </Text>
      </div>
    </Comp>
  );
};
