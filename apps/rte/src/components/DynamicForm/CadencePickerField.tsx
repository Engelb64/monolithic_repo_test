import { useCallback, useContext } from "react";
import _get from "lodash/get";

import { CadenceCycleMonthDays } from "@core/cards-sdk";
import { Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import { CadenceInput } from "../AdvancedCardControl/CadenceInput";
import { FormInputWrapper } from "../AdvancedCardControl/FormInputWrapper";
import type { FieldProps } from "./types";

const CadenceField = ({ value, onChange }) => {
  return (
    <div className="mt-4">
      <FormInputWrapper title="How often can they spend?" iconName="CalendarDays">
        <CadenceInput cadence={value} setCadence={onChange} />
      </FormInputWrapper>
    </div>
  );
};

const CadencePickerField = ({ entity, field }: FieldProps) => {
  const { property, defaultValue, values } = field;
  const { form, onChange } = useContext(DynamicFormContext);
  const initialValue = _get(entity, property, defaultValue ?? CadenceCycleMonthDays[1]);

  const handleChange = useCallback(
    (newCadence) => {
      return onChange(field, { [property]: newCadence });
    },
    [field, onChange, property],
  );
  return (
    <Form.Field
      {...{
        as: CadenceField,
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

export default CadencePickerField;
