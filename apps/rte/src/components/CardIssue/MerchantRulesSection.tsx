import type { CardTemplate } from "@core/card-templates-sdk";
import { Text } from "@core/ui";

import { CardMerchantRules } from "../AdvancedCardControl/CardMerchantRules";

type MerchantRulesSectionProps = {
  template?: CardTemplate | null;
};

export const MerchantRulesSection = ({ template }: MerchantRulesSectionProps) => {
  return (
    <div className="flex w-full flex-col items-start gap-3 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3">
      <Text variant="body" weight="bold" color="text-500">
        Merchant Rules
      </Text>
      <CardMerchantRules rules={template!.rules!} />
    </div>
  );
};
