import { useContext } from "react";
import _get from "lodash/get";
import moment from "moment-timezone";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import ReadOnlyField from "./ReadOnlyField";
import type { FieldProps } from "./types";

const DatePickerStyled = styled(DatePicker)`
  width: 100%;
  max-width: 350px;

  svg {
    vertical-align: unset;
  }

  .ant-calendar-picker-icon {
    font-size: 14px;
  }
`;

const DateField = ({ entity, field }: FieldProps) => {
  const { form, canEdit, onChange } = useContext(DynamicFormContext);
  const { isEnabled, isRequired, name, property, options } = field;
  const date = _get(entity, property!) as string;
  const initialValue = date ? moment.tz(date, "America/Chicago") : undefined;

  const { startDateOffset, endDateOffset, placeholder } = options || {};

  if (!canEdit || !isEnabled) {
    return (
      <ReadOnlyField
        entity={entity}
        field={field}
        text={date ? initialValue!.format("MMMM DD, YYYY") : undefined}
      />
    );
  }

  return (
    <Form.Field
      as={DatePickerStyled}
      options={{
        id: property!,
        rules: [
          {
            required: isRequired,
            message: "Required field",
          },
        ],
        onChange: ((value: moment.Moment) => {
          // in AntD v3 DatePicker value is either a moment object or null. Ignore a null.
          if (value && !(value as unknown as moment.Moment).isSame(initialValue)) {
            onChange(field, { [property]: value.format("YYYY-MM-DD") });
          }
        }) as unknown as (string) => void,
        initialValue,
      }}
      item={{
        label: name,
        form,
      }}
      element={{
        size: "large",
        allowClear: false,
        format: "MMMM DD, YYYY",
        placeholder,
        disabledDate: (current) => {
          if (!current) {
            return false;
          }
          // TODO: update to luxon after migration off of Ant Design v3 (ui-legacy)
          // Can not select days too far in the past or in the future outside of allowed range
          if (
            startDateOffset != null &&
            current < moment().add(startDateOffset, "days").startOf("day")
          ) {
            return true;
          }
          if (
            current >
            moment()
              .add(endDateOffset ?? 0, "days")
              .endOf("day")
          ) {
            return true;
          }
          return false;
        },
        getCalendarContainer:
          property && (() => document.querySelector(`#${CSS.escape(property)}`)),
      }}
    />
  );
};

export default DateField;
