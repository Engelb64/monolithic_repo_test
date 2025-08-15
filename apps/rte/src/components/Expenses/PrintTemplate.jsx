import { forwardRef, memo } from "react";
import PropTypes from "prop-types";

import PrintableExpense from "./PrintableExpense";

const PrintTemplate = forwardRef(({ expenses, forms, customFields }, ref) =>
  expenses ? (
    <div ref={ref}>
      {expenses.map((expense) => (
        <PrintableExpense {...{ expense, forms, customFields, key: expense.ID }} />
      ))}
    </div>
  ) : null,
);

PrintTemplate.propTypes = {
  expenses: PropTypes.array.isRequired,
  forms: PropTypes.array.isRequired,
  customFields: PropTypes.array.isRequired,
};

export default memo(PrintTemplate);
