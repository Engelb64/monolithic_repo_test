import { useContext, useState } from "react";
import _isNil from "lodash/isNil";
import _isObject from "lodash/isObject";
import PropTypes from "prop-types";

import { Popover } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useGetCurrencyFullName from "../../common/useGetCurrencyFullName";
import CurrencyConversionElement from "./CurrencyConversionElement";
import DropDownListField from "./DropDownListField";

const CurrencyNameField = ({ expense, field }) => {
  const { isASplit } = expense;
  const [splitBtnPopover, setSplitBtnPopover] = useState(false);
  const getCurrencyFullName = useGetCurrencyFullName();

  const { loadingFieldsRef } = useContext(ExpenseDetailsContext);
  const isFieldDisabled =
    (expense.isOOP && expense?.splits?.length) ||
    loadingFieldsRef?.current?.includes(field.property);

  return (
    <>
      <Popover
        content={
          <span>
            In order to change the currency, you must go back and <br />
            delete all splits.
          </span>
        }
        placement="topLeft"
        overlayClassName="popover-hint"
        visible={splitBtnPopover}
        align={{
          offset: [0, 16],
        }}
      >
        <DropDownListField
          expense={expense}
          field={field}
          elementProps={{
            disabled: isFieldDisabled,
            onMouseEnter: () => {
              if (isFieldDisabled) setSplitBtnPopover(true);
            },
            onMouseLeave: () => setSplitBtnPopover(false),
          }}
          transformValue={(v) => {
            if (_isNil(v)) {
              return v;
            }

            if (!_isObject(v)) {
              return `${v} - ${getCurrencyFullName(v)}`;
            }

            return {
              ...v,
              name: `${v.name} - ${getCurrencyFullName(v.name)}`,
            };
          }}
          revertValueTransformation={(v) => {
            if (_isNil(v)) {
              return v;
            }

            if (!_isObject(v)) {
              return v.slice(0, 3);
            }

            return {
              ...v,
              name: v.name.slice(0, 3),
            };
          }}
        />
      </Popover>
      <CurrencyConversionElement
        {...{
          forex: expense?.fields?.forex || {},
          isRender: !isASplit,
        }}
      />
    </>
  );
};

CurrencyNameField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default CurrencyNameField;
