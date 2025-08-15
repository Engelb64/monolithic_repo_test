import { useCallback, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import _get from "lodash/get";

import { CardBehavior } from "@core/cards-sdk";
import { Dropdown, type DropdownOption } from "@core/ui";
import { Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import { TemplateListSchema } from "../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../services/rest/utils";
import { FormInputWrapper } from "../AdvancedCardControl/FormInputWrapper";
import type { FieldProps } from "./types";

const TemplateField = ({ value, onChange, isOneTimeCard }) => {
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
      .filter((template) => {
        if (isOneTimeCard) {
          return template.cardBehavior === CardBehavior.singleTransaction;
        }
        return template.cardBehavior !== CardBehavior.singleTransaction;
      })
      .map((template) => ({
        label: template.name,
        value: template.ID,
      })),
  ];

  const templateDropdownValue =
    dropdownOptions.find((option) => option?.value === value) || dropdownOptions[0];

  return (
    <div className="mt-4">
      <FormInputWrapper title="Which template will apply to this card?" iconName="PencilRuler">
        <div className="w-[16rem]">
          <Dropdown
            placeholder="Choose template"
            onChange={(dropdownOption) => onChange(dropdownOption?.value ?? null)}
            value={templateDropdownValue}
            options={dropdownOptions}
            isLoading={isTemplatesListLoading}
            isClearable={false}
          />
        </div>
      </FormInputWrapper>
    </div>
  );
};

const TemplateDropdownField = ({ entity, field }: FieldProps) => {
  const { property, defaultValue, values } = field;
  const { form, onChange } = useContext(DynamicFormContext);
  const initialValue = _get(entity, property, defaultValue ?? null);
  const isOneTimeCard = entity?.cardBehavior === CardBehavior.singleTransaction;

  const handleChange = useCallback(
    (newTemplateID) => {
      return onChange(field, { [property]: newTemplateID });
    },
    [field, onChange, property],
  );
  return (
    <Form.Field
      {...{
        as: TemplateField,
        options: {
          id: property,
          initialValue,
        },
        item: {
          label: "",
          form,
        },
        element: {
          values,
          onChange: handleChange,
          isOneTimeCard,
        },
      }}
    />
  );
};

export default TemplateDropdownField;
