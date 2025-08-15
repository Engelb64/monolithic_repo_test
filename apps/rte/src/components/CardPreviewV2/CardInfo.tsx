import { useMemo } from "react";

import { Badge, Text } from "@core/ui";

import CenterLogoDark from "../../assets/imgs/card-center-logo-dark.svg?react";
import CenterLogoLight from "../../assets/imgs/card-center-logo-light.svg?react";
import useIsCardNameOverflowing from "../../common/useIsCardNameOverflowing";
import CardNameTooltip from "../CardNameTooltip";
import { CardStatusBadge } from "./CardStatusBadge";
import { type CardPreviewProps } from "./index";
import { convertAmountToDollars } from "./utils";

type CardInfoProps = Omit<CardPreviewProps, "cardBehavior">;

export const CardInfo = ({
  isVirtual,
  name,
  amount,
  cardLast4,
  statuses,
  amountDescription,
  isAdminLocked,
  isPendingClose,
}: CardInfoProps) => {
  const { cardNameRef, isOverflowing } = useIsCardNameOverflowing();
  const textColor = isVirtual ? "text-500" : "text-50";
  const CenterLogo = isVirtual ? CenterLogoDark : CenterLogoLight;
  const amountInDollars = useMemo(() => `$${convertAmountToDollars(amount)}`, [amount]);
  const textColorClassName = `text-${textColor}`;
  return (
    <div
      className={`flex h-[11.25rem] w-[18.125rem] shrink-0 flex-col items-start gap-[0.625rem] p-[0.75rem] ${textColorClassName} ${
        isPendingClose ? "opacity-60" : "opacity-100"
      }`}
    >
      <div className="flex flex-[1_0_0] flex-col items-start self-stretch">
        <div className="flex items-center self-stretch">
          <CardNameTooltip name={name} isOverflowing={isOverflowing}>
            <Text
              ref={cardNameRef}
              className="flex flex-[1_0_0]"
              color={textColor}
              weight="bold"
              ellipsis
            >
              {name}
            </Text>
          </CardNameTooltip>

          <Text color={textColor} weight="bold">
            {amountInDollars}
          </Text>
        </div>
        <div className="flex items-start justify-between self-stretch">
          <Text variant="subtext" color={textColor}>
            **** {cardLast4}
          </Text>
          <Text variant="subtext" color={textColor}>
            {amountDescription}
          </Text>
        </div>
      </div>
      <div className="flex flex-[1_0_0] flex-col items-end justify-end self-stretch">
        <div className="flex items-end justify-between self-stretch">
          <CenterLogo />
          <div className="flex flex-col items-end justify-end gap-1">
            {isPendingClose ? (
              <Badge text="PENDING CLOSURE" variant="neutral" />
            ) : (
              statuses.map((status) => (
                <CardStatusBadge key={status} status={status} isAdminLocked={isAdminLocked} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
