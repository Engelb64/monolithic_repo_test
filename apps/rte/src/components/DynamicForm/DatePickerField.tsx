import { useCallback, useContext, useMemo } from "react";
import dayjs from "dayjs";

import { DatePicker } from "@core/ui";
import { Form } from "@core/ui-legacy";
import { cn } from "@core/ui/lib/utils";

import DynamicFormContext from "../../common/DynamicFormContext";
import type { FieldProps } from "./types";

const DatePickerField = ({ field }: FieldProps) => {
  const {
    name,
    property,
    isEnabled,
    isRequired,
    defaultValue,
    validationRules: rules,
    decorator,
    options,
  } = field ?? {};
  const { form, onChange, filedRulesNormalizer } = useContext(DynamicFormContext);
  const { startDateOffset, endDateOffset, placeholder } = options || {};

  const disableSelection = useMemo(() => {
    const range: {
      after?: Date;
      before?: Date;
    } = {};

    if (startDateOffset !== undefined) {
      range.before = dayjs().add(Number(startDateOffset), "day").toDate();
    }
    if (endDateOffset !== undefined) {
      range.after = dayjs().add(Number(endDateOffset), "day").toDate();
    }
    return range;
  }, [endDateOffset, startDateOffset]);

  const handleSelect = useCallback(
    (date?: Date) => {
      onChange(field, { [property]: date });
    },
    [field, onChange, property],
  );
  return (
    <Form.Field
      {...{
        as: DatePicker,
        options: {
          id: property,
          initialValue: defaultValue,
          rules: filedRulesNormalizer(rules, isRequired, form),
          onChange: handleSelect as unknown as (string) => void,
        },
        item: {
          label: name,
          form,
        },
        element: {
          disabled: !isEnabled,
          variant: "input",
          required: isRequired,
          className: cn("w-full", decorator),
          disableSelection,
          placeholder,
        },
      }}
    />
  );
};

export default DatePickerField;
