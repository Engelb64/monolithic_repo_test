import { useFlag } from "@core/feature-flags/clients";
import { Badge } from "@core/ui";

import type { CardBehavior, CardFormat } from "../../common/types";
import { cardBehaviorEnum } from "../../utils/cards";
import { CARD_TYPE } from "../../utils/constants";
import { CardsListItem } from "./CardsListItem";

type CardVariant = {
  cardBehavior: CardBehavior;
  description: string;
  isVirtual: boolean;
  title: string;
  renderLabel?: () => JSX.Element;
};

const getVariants = ({
  showVC,
  hasAdvancedCardControls,
}: {
  hasAdvancedCardControls?: boolean;
  showVC?: boolean;
}) => [
  {
    isVirtual: false,
    cardBehavior: hasAdvancedCardControls
      ? cardBehaviorEnum.CUSTOM_CYCLE
      : cardBehaviorEnum.STANDARD,
    title: "Physical Card",
    description: "Mail a CenterCard to be used after activation.",
  },
  {
    isVirtual: true,
    cardBehavior: hasAdvancedCardControls
      ? cardBehaviorEnum.CUSTOM_CYCLE
      : cardBehaviorEnum.STANDARD,
    title: "Virtual Card",
    disabled: !showVC,
    description: showVC
      ? "Spend instantly, with the same controls as a physical CenterCard."
      : "Virtual card creation is currently disabled",
  },
  {
    isVirtual: true,
    cardBehavior: cardBehaviorEnum.SINGLE_TRANSACTION,
    title: "One-Time Virtual Card",
    description: "Available immediately, One-Time Virtual Cards close after a single transaction.",
    renderLabel: () => <Badge text="SINGLE PURCHASE" variant="primary" color="primary-500" />,
  },
];

type CardsListProps = {
  onSelect: (cardType: CardFormat, cardBehavior: CardBehavior) => void;
};

export const CardsList = ({ onSelect }: CardsListProps) => {
  const showVC = useFlag("release-manage-virtual-cards");
  const hasSingleUse = useFlag("release-one-time-card");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const variants = getVariants({ showVC, hasAdvancedCardControls });
  const items =
    hasSingleUse && showVC
      ? variants
      : variants.filter((item) => item.cardBehavior !== cardBehaviorEnum.SINGLE_TRANSACTION);

  return (
    <div className="flex flex-col items-start gap-3 self-stretch">
      {items.map(
        ({ disabled, isVirtual, cardBehavior, title, description, renderLabel }, index) => (
          <CardsListItem
            key={title}
            isVirtual={isVirtual}
            cardBehavior={cardBehavior}
            title={title}
            description={description}
            disabled={disabled}
            renderLabel={renderLabel}
            tabIndex={index}
            onClick={() => {
              const cardType = isVirtual ? CARD_TYPE.VIRTUAL : CARD_TYPE.PHYSICAL;
              onSelect(cardType, cardBehavior);
            }}
          />
        ),
      )}
    </div>
  );
};
