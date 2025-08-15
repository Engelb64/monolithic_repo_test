import { CardBehavior, type TCardBehavior } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Icon, Text } from "@core/ui";

import { CardThumbnail } from "../../../components/CardThumbnail";

const CardBehaviorCard = ({ children, onClick }) => {
  return (
    <button
      className="relative m-0 flex w-[24.75rem] appearance-none flex-col rounded border-[1px] border-solid border-neutrals-300 bg-transparent p-0 px-3 py-4 outline-none focus:outline-none focus:ring-0"
      onClick={onClick}
    >
      {children}
    </button>
  );
};

const CardDescriptionBlock = ({ children }) => {
  return (
    <div className="flex min-h-[7rem] w-[100%] flex-col items-start gap-2 rounded-lg bg-neutrals-100 p-2">
      {children}
    </div>
  );
};

const CardDescriptionPoint = ({ text, iconName }) => {
  return (
    <div className="flex items-center gap-2">
      <Icon
        name={iconName}
        customSize={{ container: "h-4 w-4", icon: 16 }}
        color="primary-400"
        background="transparent"
      />
      <Text variant="subtext" color="text-500">
        {text}
      </Text>
    </div>
  );
};

const CardBehaviorStep = ({ onSelect }: { onSelect: (cardBehavior: TCardBehavior) => void }) => {
  const hasSingleUse = useFlag("release-one-time-card");

  return (
    <div>
      <Text variant="body" color="text-500" className="mb-4" weight="bold">
        What type of card are you creating this template for?
      </Text>
      <div className="flex justify-between gap-3">
        <CardBehaviorCard onClick={() => onSelect(CardBehavior.customCycle)}>
          <CardThumbnail isVirtual cardBehavior={CardBehavior.customCycle} />
          <div className="absolute left-6 top-6">
            <CardThumbnail isVirtual={false} cardBehavior={CardBehavior.customCycle} />
          </div>
          <Text variant="body" color="text-500" className="mb-4 mt-6" weight="bold">
            Physical and Virtual Cards
          </Text>
          <CardDescriptionBlock>
            <Text variant="subtext" color="text-500">
              On this template, you can set:
            </Text>
            <CardDescriptionPoint text="Reset frequency" iconName="CalendarDays" />
            <CardDescriptionPoint
              text="Total card limit, max daily limit, or single transaction limit"
              iconName="DollarSign"
            />
            <CardDescriptionPoint text="Merchant category restrictions" iconName="Store" />
          </CardDescriptionBlock>
        </CardBehaviorCard>
        {hasSingleUse && (
          <CardBehaviorCard onClick={() => onSelect(CardBehavior.singleTransaction)}>
            <CardThumbnail isVirtual cardBehavior={CardBehavior.singleTransaction} />
            <Text variant="body" color="text-500" className="mb-4 mt-6" weight="bold">
              Single Purchase Virtual Cards
            </Text>
            <CardDescriptionBlock>
              <Text variant="subtext" color="text-500">
                On this template, you can set:
              </Text>
              <CardDescriptionPoint text="Total card limit" iconName="DollarSign" />
              <CardDescriptionPoint text="Merchant category restrictions" iconName="Store" />
            </CardDescriptionBlock>
          </CardBehaviorCard>
        )}
      </div>
    </div>
  );
};

export default CardBehaviorStep;
