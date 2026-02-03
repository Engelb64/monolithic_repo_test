import BgLogoPhysical from "../../assets/imgs/card-bg-logo-physical.svg";
import BgLogoVirtualOneTime from "../../assets/imgs/card-bg-logo-virtual-one-time.svg";
import BgLogoVirtual from "../../assets/imgs/card-bg-logo-virtual.svg";
import CenterLogoDark from "../../assets/imgs/card-center-logo-dark-small.svg?react";
import CenterLogoLight from "../../assets/imgs/card-center-logo-light-small.svg?react";
import MasterCardLogo from "../../assets/imgs/mastercard-logo.svg?react";
import type { CardBehavior } from "../../common/types";
import { cardBehaviorEnum } from "../../utils";

type CardThumbnailProps = {
  cardBehavior: CardBehavior;
  isVirtual: boolean;
};

const getCardBackgroundColor = (isVirtual: boolean, cardBehavior?: CardBehavior): string => {
  if (!isVirtual) return "bg-primary-500";
  if (cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION) return "bg-secondary-250";
  return "bg-primary-300";
};

const getCardBackgroundImage = (isVirtual: boolean, cardBehavior?: CardBehavior): string => {
  if (!isVirtual) return BgLogoPhysical;
  if (cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION) return BgLogoVirtualOneTime;
  return BgLogoVirtual;
};

export const CardThumbnail = ({ isVirtual, cardBehavior }: CardThumbnailProps) => {
  const CenterLogo = isVirtual ? CenterLogoDark : CenterLogoLight;
  const backgroundColor = getCardBackgroundColor(isVirtual, cardBehavior);
  const backgroundImage = getCardBackgroundImage(isVirtual, cardBehavior);

  return (
    <div
      className={`h-[2.325rem] w-[3.75rem] rounded-sm bg-right ${backgroundColor}`}
      style={{
        boxShadow: "0px 1px 2px 0px rgba(0, 0, 0, 0.30), 0px 1px 3px 1px rgba(0, 0, 0, 0.15)",
        backgroundImage: `url(${JSON.stringify(backgroundImage)})`,
      }}
    >
      <div className="flex h-[2.325rem] w-[3.75rem] shrink-0 flex-col items-start gap-2.5 p-1">
        <div className="flex flex-[1_0_0] flex-col items-end justify-end self-stretch">
          <div className="flex items-end justify-between self-stretch">
            <CenterLogo role="img" aria-hidden="true" />
            <MasterCardLogo role="img" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};
