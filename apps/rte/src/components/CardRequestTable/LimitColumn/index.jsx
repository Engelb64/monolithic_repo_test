import _ from "lodash";
import PropTypes from "prop-types";

import { FormattedNumber } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

const LimitColumn = ({ limit }) => (
  <FormattedNumber
    {...{
      value: convertToDollars(limit),
      transform: _.identity,
      decimalPrecision: 0,
    }}
  />
);

LimitColumn.propTypes = {
  limit: PropTypes.number,
};

export default LimitColumn;
