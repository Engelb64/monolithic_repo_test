import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";

import { Text } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import { CardTemplateDtoSchema } from "../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../services/rest/utils";
import { CardLimits } from "../AdvancedCardControl/CardLimits";
import { CardMerchantRules } from "../AdvancedCardControl/CardMerchantRules";

const TemplateControlsComponent = () => {
  const { form } = useContext(DynamicFormContext);

  const selectedTemplateID = form.getFieldValue("templateID");

  const { data: templateDetails, isLoading: isTemplateDetailsLoading } = useQuery(
    ["templateDetails", selectedTemplateID],
    () =>
      wrapRequest({
        url: `/card-templates/v3.0/${selectedTemplateID}`,
        method: "GET",
        schema: CardTemplateDtoSchema,
      }),
    { enabled: !!selectedTemplateID },
  );

  if (isTemplateDetailsLoading || !templateDetails) {
    return <Spin wrapperClassName="bg-neutrals-100" />;
  }

  return (
    <div>
      <CardLimits
        maxDailyLimit={templateDetails.dailyLimit}
        totalCardLimit={templateDetails.cardLimit}
        singleTransactionLimit={templateDetails.transactionLimit}
      />
      <Text variant="body" weight="bold" color="text-500" className="mb-2 mt-4">
        Merchant rules
      </Text>
      <CardMerchantRules rules={templateDetails!.rules!} />
    </div>
  );
};

export default TemplateControlsComponent;
