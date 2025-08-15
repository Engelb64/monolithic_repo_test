import { useEffect, useState } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const { RangePicker } = DatePicker;

const RangePickerStyled = styled(RangePicker)`
  display: unset !important;

  .ant-calendar-picker-input {
    background-color: ${Colors.bg_gray} !important;
    border-radius: 6.25rem;
    padding-right: 1.6rem !important;
  }

  .ant-calendar-picker-input:not(:hover) {
    border-color: ${Colors.bg_gray} !important;
  }

  .ant-calendar-range-picker-separator {
    color: ${Colors.placeholder_gray} !important;
  }

  .ant-calendar-picker-clear {
    background: ${Colors.bg_gray} !important;
    margin-right: 1.4rem;
    margin-top: -0.53rem;
  }

  .ant-calendar-picker-icon {
    right: 1rem !important;
    top: 0.9rem !important;
    color: unset !important;
  }
`;

const DateRangePicker = ({ onChange, dateFormat, defaultValue, ...rest }) => {
  const [value, setValue] = useState();

  useEffect(
    () => {
      if (defaultValue) {
        const [from, to] = defaultValue;
        const range = [moment(from), moment(to)];
        setValue(range);
        handleDateRangeChange(range, false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultValue],
  );

  const handleDateRangeChange = (dateRange, runSearch = true) => {
    const [from, to] = dateRange;
    setValue(dateRange);
    if (!from || !to) {
      if (onChange && runSearch) onChange({ from: null, to: null });
      return;
    }
    const rangeValues = {
      from: from.startOf("day").format(),
      to: to.endOf("day").format(),
    };
    if (onChange && runSearch) onChange(rangeValues, dateRange);
  };

  return (
    <RangePickerStyled
      size="large"
      allowClear
      format={dateFormat}
      defaultValue={value}
      value={value}
      onChange={handleDateRangeChange}
      {...rest}
    />
  );
};

DateRangePicker.propTypes = {
  onChange: PropTypes.func,
  dateFormat: PropTypes.string,
  defaultValue: PropTypes.array,
};

DateRangePicker.defaultProps = {
  dateFormat: "MM/DD/YYYY",
};

export default DateRangePicker;
