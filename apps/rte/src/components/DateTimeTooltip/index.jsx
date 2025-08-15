import moment from "moment-timezone";
import PropTypes from "prop-types";

import { Tooltip } from "@core/ui-legacy";

const DateTimeTooltip = ({ children, dateTime, placement, format, ...rest }) => {
  const formattedDate = moment(dateTime).format(format);
  return (
    <Tooltip title={formattedDate} placement={placement} {...rest}>
      {children}
    </Tooltip>
  );
};

DateTimeTooltip.propTypes = {
  children: PropTypes.node,
  dateTime: PropTypes.string.isRequired,
  placement: PropTypes.string,
  format: PropTypes.string,
};

DateTimeTooltip.defaultProps = {
  placement: "right",
  format: "hh:mm:ss a ddd MM/DD/YYYY",
};

export default DateTimeTooltip;
