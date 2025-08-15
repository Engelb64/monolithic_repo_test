import type { TCadence } from "@core/cards-sdk";
import { Card } from "@core/ui";

import type { CardTemplateDtoType } from "../../../services/rest/cardTemplates/cardTemplates";
import { CardLimits } from "../../AdvancedCardControl/CardLimits";
import { FrequencyInfoItem } from "../../AdvancedCardControl/FrequencyInfoItem";
import { InfoItem } from "../../InfoItem";

const CardControlsSection = ({ templateDetails }: { templateDetails: CardTemplateDtoType }) => (
  <Card variant="section" title="Card Controls" className="w-full">
    <div className="flex flex-col items-start gap-6">
      <InfoItem
        variant="icon"
        label="Card Template"
        value={templateDetails.name}
        iconName="PencilRuler"
      />
      <FrequencyInfoItem label="Frequency" value={templateDetails.cadence as TCadence} />
      {templateDetails.cardLimit && (
        <CardLimits
          maxDailyLimit={templateDetails.dailyLimit}
          singleTransactionLimit={templateDetails.transactionLimit}
          totalCardLimit={templateDetails.cardLimit}
        />
      )}
    </div>
  </Card>
);

export default CardControlsSection;
