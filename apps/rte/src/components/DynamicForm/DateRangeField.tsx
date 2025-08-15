import { useCallback, useContext, useEffect, useMemo } from "react";
import dayjs from "dayjs";

import { DatePickerWithRange, type DateRange } from "@core/ui";
import { Form } from "@core/ui-legacy";
import { cn } from "@core/ui/lib/utils";

import DynamicFormContext from "../../common/DynamicFormContext";
import type { FieldProps } from "./types";

const getDateRangeOptions = () => {
  const now = dayjs().startOf("day");
  const today = now.toDate();
  return [
    {
      label: "Next 7 days",
      values: { from: today, to: now.add(7, "days").toDate() },
    },
    {
      label: "Next 30 days",
      values: { from: today, to: now.add(30, "days").toDate() },
    },
    {
      label: "Next 3 months",
      values: { from: today, to: now.add(3, "months").toDate() },
    },
    {
      label: "Next 6 months",
      values: { from: today, to: now.add(6, "months").toDate() },
    },
    {
      label: "Next 12 months",
      values: { from: today, to: now.add(12, "months").toDate() },
    },
  ];
};

const DateRangeField = ({ field }: FieldProps) => {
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

  useEffect(() => {
    return () => form.resetFields([property]);
  }, [form, property]);

  const dateRangeOptions = useMemo(() => getDateRangeOptions(), []);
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
    (range?: DateRange) => {
      onChange(field, { [property]: range });
    },
    [field, onChange, property],
  );

  return (
    <Form.Field
      {...{
        as: DatePickerWithRange,
        options: {
          id: property,
          initialValue: defaultValue,
          rules: filedRulesNormalizer(rules, isRequired),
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
          dateRangeOptions,
          disableSelection,
          placeholder,
        },
      }}
    />
  );
};

export default DateRangeField;
