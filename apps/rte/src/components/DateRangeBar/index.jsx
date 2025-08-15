import { useState } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import DateRangePicker from "../DateRangePicker";
import Link from "../Link";

const LinkStyled = styled(Link)`
  display: inline-block !important;
  margin-right: 1rem;
  color: ${({ active }) => (active ? Colors.link_blue : Colors.placeholder_gray)};

  & > button {
    font-size: 1rem;
    font-style: normal;
    font-weight: 600;
    line-height: 1.5rem;
  }

  &:hover {
    ${({ active }) =>
      active
        ? "opacity: 0.9;"
        : `opacity: 1 !important;
          color: ${Colors.midnight};`}
  }
`;

const DateRangePickerStyled = styled(DateRangePicker)`
  display: inline-block !important;
  width: 256px;

  .ant-calendar-picker-input {
    padding-left: 1rem !important;

    & .ant-calendar-range-picker-input {
      width: calc(50% - 0.65rem);
    }
  }
`;

export const DateRangeObject = PropTypes.shape({
  label: PropTypes.string.isRequired,
  start: PropTypes.object,
  end: PropTypes.object,
});

export const MonthToDate = {
  label: "Month-to-date",
  start: moment().startOf("month"),
  end: moment().endOf("day"),
};

export const QuarterToDate = {
  label: "Quarter-to-date",
  start: moment().startOf("quarter"),
  end: moment().endOf("day"),
};

export const YearToDate = {
  label: "Year-to-date",
  start: moment().startOf("year"),
  end: moment().endOf("day"),
};

const DateRangeBar = ({ links, onChange, defaultRange }) => {
  const [activeLink, setActiveLink] = useState(defaultRange?.label ?? MonthToDate.label);
  const [dateRange, setDateRange] = useState(defaultRange || MonthToDate);

  const handleLinkClick = (obj) => {
    setActiveLink(obj.label);
    setDateRange(obj);
    onChange(obj);
  };

  const handleDateRangePickerChange = (dates) => {
    const obj = {
      label: "",
      start: moment(dates.from),
      end: moment(dates.to),
    };
    setActiveLink(null);
    setDateRange(obj);
    onChange(obj);
  };

  return (
    <>
      {links.map((link) => (
        <LinkStyled
          id={`date-range-link-${link.label}`}
          key={link.label}
          onClick={() =>
            handleLinkClick({
              label: link.label,
              start: link.start,
              end: link.end,
            })
          }
          active={link.label === activeLink}
        >
          {link.label}
        </LinkStyled>
      ))}
      <DateRangePickerStyled
        id="date-range-bar-date-range-picker"
        onChange={handleDateRangePickerChange}
        value={[dateRange.start, dateRange.end]}
        allowClear={false}
      />
    </>
  );
};

DateRangeBar.propTypes = {
  links: PropTypes.arrayOf(DateRangeObject),
  onChange: PropTypes.func,
  defaultRange: PropTypes.object,
};

DateRangeBar.defaultProps = {
  links: [MonthToDate, QuarterToDate, YearToDate],
};

export default DateRangeBar;
