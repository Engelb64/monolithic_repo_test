import { useCallback, useContext } from "react";
import _get from "lodash/get";

import { Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import { CardLimitInput } from "../AdvancedCardControl/CardLimitInput";
import { FormInputWrapper } from "../AdvancedCardControl/FormInputWrapper";
import type { FieldProps } from "./types";

const LimitField = ({ value, onChange }) => {
  return (
    <div className="mt-4">
      <FormInputWrapper
        title="How much can they spend?"
        subtitle="Remember to factor in tax, incidentals, and emergency funds."
        iconName="DollarSign"
      >
        <div className="w-[16rem]">
          <CardLimitInput
            placeholder="Add amount"
            value={value == null ? undefined : value * 100}
            onChange={(newLimit: number | undefined) => {
              onChange(newLimit == null ? undefined : newLimit / 100);
            }}
          />
        </div>
      </FormInputWrapper>
    </div>
  );
};

const LimitInputFieldV2 = ({ entity, field }: FieldProps) => {
  const { property, defaultValue, values } = field;
  const { form, onChange } = useContext(DynamicFormContext);
  const initialValue = _get(entity, property, defaultValue ?? undefined);

  const handleChange = useCallback(
    (newLimit) => {
      return onChange(field, { [property]: newLimit });
    },
    [field, onChange, property],
  );
  return (
    <Form.Field
      {...{
        as: LimitField,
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
        },
      }}
    />
  );
};

export default LimitInputFieldV2;
