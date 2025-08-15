import { useContext, useState } from "react";
import get from "lodash/get";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import ReadOnlyField from "../ReadOnlyField";
import ChangeTransactionDetailsModal from "./ChangeTransactionDetailsModal";

const DatePickerStyled = styled(DatePicker)`
  display: block !important;
  width: 12.5rem;

  svg {
    vertical-align: unset;
  }

  .ant-calendar-picker-icon {
    font-size: 14px;
  }
`;

const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

const { Field } = Form;

const DateField = ({ expense, field }) => {
  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);
  const { amount, dateTime, fields, isMileage, isOOP, ID, merchant } = expense;
  const { isEnabled, isRequired, name, property } = field;
  const defaultLabel = isMileage ? "Date" : "Transaction date";
  const label = property === "dateTime" ? defaultLabel : name;
  const date = get(expense, property);
  const initialValue = moment(date);

  const isFullTransactionData =
    !!merchant?.categoryCode &&
    (!!fields?.forex?.originatingCurrency?.amountRaw || !!amount) &&
    !!dateTime;
  const bookingType = fields?.travel?.booking?.type;
  const isNeedConfirm = fields?.travel?.booking?.[bookingType]?.length;

  const [prevDateTime, setPrevDateTime] = useState(initialValue);
  const [showChangeDetailsModal, setShowChangeDetailsModal] = useState(false);

  /* The difference between DATE_TIME_GQL from baseExpenseFormFields.js and DATE_TIME_MILEAGE_GQL are:
     - no fields.forex.*
     - no amount, which would be needed for forex OOP, which changes when foreign exchange rate differs day to day
  */

  if (!canEdit || !isEnabled) {
    return (
      <ReadOnlyField
        required={isRequired}
        label={label}
        text={
          date ? (
            moment(date).format("MMMM DD, YYYY")
          ) : (
            <NoValueLabel>No transaction date added</NoValueLabel>
          )
        }
      />
    );
  }

  const onClose = () => {
    form.setFieldsValue({
      [property]: prevDateTime,
    });
    setShowChangeDetailsModal(false);
  };

  const onOK = () => {
    setShowChangeDetailsModal(false);
    const dateTimeValue = get(form.getFieldsValue(), property, null);
    if (dateTimeValue) {
      updateExpense(field, ID, { [property]: dateTimeValue });

      setPrevDateTime(dateTimeValue);
    } else {
      form.setFieldsValue({
        [property]: prevDateTime,
      });
    }
  };

  const onUpdateExpense = (dateTimeValue) => {
    if (isOOP && isNeedConfirm && isFullTransactionData) {
      setShowChangeDetailsModal(true);
      return;
    }

    updateExpense(field, ID, { [property]: dateTimeValue });

    setPrevDateTime(dateTimeValue);
  };

  return (
    <>
      <Field
        as={DatePickerStyled}
        options={{
          id: property,
          rules: [
            {
              required: isRequired,
              message: "Required field",
            },
          ],
          onChange: (value) => {
            // value is either a string or null. Ignore a null.
            if (value && !value.isSame(initialValue)) {
              onUpdateExpense(value);
            }
          },
          initialValue,
        }}
        item={{
          label,
          form,
        }}
        element={{
          size: "large",
          allowClear: false,
          format: "MMMM DD, YYYY",
          disabledDate: (current) =>
            // Can not select days in the future
            current && current > moment().endOf("day"),
          // This is not a unit test, so following eslint rule does not apply
          // eslint-disable-next-line unicorn/prefer-query-selector
          getCalendarContainer: property && (() => document.getElementById(property)),
        }}
      />
      {showChangeDetailsModal && <ChangeTransactionDetailsModal onOk={onOK} onClose={onClose} />}
    </>
  );
};

DateField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default DateField;
