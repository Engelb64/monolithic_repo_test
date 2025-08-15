import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import type { CardTemplate } from "@core/card-templates-sdk";
import { CardBehavior, type TCadence, type TCardBehavior } from "@core/cards-sdk";
import { Dropdown, type DropdownOption } from "@core/ui";

import {
  CardTemplateDtoSchema,
  TemplateListSchema,
} from "../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../services/rest/utils";
import { CadenceInput } from "../AdvancedCardControl/CadenceInput";
import { CardLimitInput } from "../AdvancedCardControl/CardLimitInput";
import { FormInputWrapper } from "../AdvancedCardControl/FormInputWrapper";

type AdvancedCardControlSectionProps = {
  cadence: TCadence;
  onLimitChange: (value: number | undefined) => void;
  setCadence: (value: TCadence) => void;
  setTemplate: (value: CardTemplate | null) => void;
  setTemplateID: (value: string | null) => void;
  template: CardTemplate | null;
  templateID: string | null;
  cardBehavior?: TCardBehavior;
  limit?: number;
  limitErrorMessage?: string;
};

export const AdvancedCardControlsSection = ({
  onLimitChange,
  limitErrorMessage,
  limit,
  cadence,
  setCadence,
  templateID,
  setTemplateID,
  template,
  setTemplate,
  cardBehavior,
}: AdvancedCardControlSectionProps) => {
  const { data: templatesList, isLoading: isTemplatesListLoading } = useQuery(
    ["templateList"],
    () =>
      wrapRequest({
        url: "/card-templates/v3.0/dropdown-list",
        method: "GET",
        schema: TemplateListSchema,
      }),
    {
      refetchOnMount: true,
    },
  );

  const dropdownOptions: DropdownOption[] = [
    { label: "No template", value: null },
    ...(templatesList || [])
      .filter((item) => {
        return item.cardBehavior === cardBehavior;
      })
      .map((item) => ({
        label: item.name,
        value: item.ID,
      })),
  ];

  const templateDropdownValue =
    dropdownOptions.find((option) => option?.value === templateID) || dropdownOptions[0];

  const { data: templateDetails } = useQuery(
    ["templateDetails", templateDropdownValue?.value],
    () =>
      wrapRequest({
        url: `/card-templates/v3.0/${templateDropdownValue?.value}`,
        method: "GET",
        schema: CardTemplateDtoSchema,
      }),
    { enabled: !!templateDropdownValue?.value },
  );

  useEffect(() => {
    if (templateDetails?.ID !== template?.ID) {
      setTemplate((templateDetails as CardTemplate) ?? null);
    }
    if (templateDetails?.cardLimit != null) {
      onLimitChange(templateDetails.cardLimit / 100);
    }
    if (templateDetails?.cadence != null) {
      setCadence(templateDetails.cadence as TCadence);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateDetails]);

  return (
    <div className="w-[37.625rem] space-y-6">
      <FormInputWrapper title="Which template will apply to this card?" iconName="PencilRuler">
        <div className="w-[16rem]">
          <Dropdown
            placeholder="Choose template"
            onChange={(dropdownOption) => setTemplateID(dropdownOption?.value ?? null)}
            value={templateDropdownValue}
            options={dropdownOptions}
            isLoading={isTemplatesListLoading}
            isClearable={false}
          />
        </div>
      </FormInputWrapper>
      {cardBehavior !== CardBehavior.singleTransaction && (
        <FormInputWrapper title="How often can they spend?" iconName="CalendarDays">
          <CadenceInput
            cadence={cadence}
            setCadence={setCadence}
            isDisabled={templateDetails?.cadence != null}
            disabledTooltip="This field cannot be edited as long as it is on a template."
          />
        </FormInputWrapper>
      )}
      <FormInputWrapper
        title="How much can they spend?"
        subtitle="Remember to factor in tax, incidentals, and emergency funds."
        iconName="DollarSign"
      >
        <CardLimitInput
          placeholder="Add amount"
          value={limit == null ? undefined : limit * 100}
          error={limitErrorMessage}
          isDisabled={templateDetails?.cardLimit != null}
          disabledTooltip="This field cannot be edited as long as it is on a template."
          onChange={(value: number | undefined) => {
            onLimitChange(value == null ? undefined : value / 100);
          }}
        />
      </FormInputWrapper>
    </div>
  );
};

export default AdvancedCardControlsSection;
