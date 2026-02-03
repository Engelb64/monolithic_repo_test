import { useCallback, useContext, useMemo, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Form, InputCurrencyNumber } from "@core/ui-legacy";
import { convertToDollars, convertToPennies, formatNumber } from "@core/ui-legacy/utils";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import { GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { isAmountExceedMaxLimit } from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import ChangeTransactionDetailsModal from "./ChangeTransactionDetailsModal";
import CurrencyConversionElement from "./CurrencyConversionElement";
import ReadOnlyField from "./ReadOnlyField";

const { Field } = Form;

const CurrencyField = ({ expense, field, isFieldUpdating }) => {
  const authUser = useContext(AuthUserContext);
  const orgID = authUser.organization.ID;
  const { defaultValue, isRequired, name, property, isEnabled } = field;
  const { isOOP, ID } = expense;
  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);
  const fieldID = `${ID}_${property}`;

  const isReimbursementsEnabled = userHasFeatures(authUser.toggles, [featureFlags.REIMBURSEMENTS]);

  const isFullTransactionData =
    !!expense?.merchant?.categoryCode &&
    (!!expense?.fields?.forex?.originatingCurrency?.amountRaw || !!expense?.amount) &&
    !!expense?.dateTime;

  const bookingType = expense?.fields?.travel?.booking?.type;
  const isNeedConfirm = expense?.fields?.travel?.booking?.[bookingType]?.length;

  const [showChangeDetailsModal, setShowChangeDetailsModal] = useState(false);

  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !orgID || !isReimbursementsEnabled,
    variables: {
      orgID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
  });

  const currencyCode = expense.fields?.forex?.originatingCurrency?.name || expense.currencyCode;

  const exchangeRate = expense.fields?.forex?.exchangeRate;
  const { isASplit } = expense;

  const amount = _get(expense, property, defaultValue ?? 0);
  const initialValue = useMemo(() => convertToDollars(amount) || 0, [amount]);

  const [newAmount, setNewAmount] = useState(initialValue);
  const [prevAmount, setPrevAmount] = useState(initialValue);

  const formattedAmount = formatNumber({
    currencyCode,
    value: amount,
    transform: (value) => convertToDollars(value),
  });

  const symbol = expense.fields?.forex?.billingCurrency?.symbol || "$";
  const isDirectReimbursable = orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable;
  const limit = isDirectReimbursable
    ? orgDwollaCustomerData?.orgDwollaCustomerInfo?.maxExpenseAmount
    : 1000000000;

  const formattedLimit = formatNumber({
    currencyCode,
    value: limit,
    decimalPrecision: 0,
    transform: (value) => convertToDollars(value),
  });

  const amountValidation = (value) => {
    if (expense.parentID && isAmountExceedMaxLimit(value, exchangeRate, limit)) {
      return `Split amount can not exceed ${symbol}100K`;
    }
    if (expense?.splits?.length && value === 0) {
      return "Parent amount can not equal 0";
    }
    if (expense.parentID && isAmountExceedMaxLimit(value, exchangeRate, -limit)) {
      return `Split amount can not be less than ${symbol}-100K`;
    }
    if (expense.parentID && value === 0) {
      return "Split can not have 0 amount";
    }
    if (isAmountExceedMaxLimit(value, exchangeRate, limit * 0.01)) {
      return `Amount cannnot exceed ${symbol}${formattedLimit}`;
    }
    if (isAmountExceedMaxLimit(value, exchangeRate, -1 * limit * 0.01)) {
      return `Amount cannnot be less than ${symbol}-${formattedLimit}`;
    }
    return "";
  };
  const hasFieldChanged = form.isFieldTouched(fieldID) && newAmount !== initialValue;

  if (hasFieldChanged && !isFieldUpdating) {
    updateExpense(field, ID, {
      [property]: convertToPennies(newAmount),
    });
  }

  const onClose = () => {
    form.setFieldsValue({
      [fieldID]: prevAmount,
    });

    setShowChangeDetailsModal(false);
  };

  const onOK = () => {
    setShowChangeDetailsModal(false);
    setPrevAmount(newAmount);
  };

  const saveChanges = useCallback(() => {
    const shouldConfirm = isOOP && isNeedConfirm && isFullTransactionData;
    if (hasFieldChanged && !isFieldUpdating) {
      if (shouldConfirm) {
        setShowChangeDetailsModal(true);
        return;
      }
      setPrevAmount(newAmount);
    }
  }, [
    hasFieldChanged,
    isFieldUpdating,
    isFullTransactionData,
    isNeedConfirm,
    isOOP,
    setPrevAmount,
    setShowChangeDetailsModal,
    newAmount,
  ]);

  const placeholder = useMemo(
    () =>
      formatNumber({
        value: 0,
        style: "currency",
        currencyDisplay: "narrowSymbol",
        currencyCode,
      }),
    [currencyCode],
  );

  if (!canEdit || !isEnabled) {
    return <ReadOnlyField expense={expense} field={field} text={formattedAmount} />;
  }

  return (
    <>
      <Field
        as={InputCurrencyNumber}
        options={{
          id: fieldID,
          initialValue,
          rules: [
            {
              required: isRequired,
              message: "Required field",
            },
            {
              type: "number",
              message: `${name} is not a number`,
            },
            {
              validator: (rule, value, cb) => {
                const err = amountValidation(value);
                if (err) cb(err);
                else cb();
              },
            },
          ],
          onChange: (value) => {
            setNewAmount(typeof value === "number" ? value : Number.parseFloat(value) || 0);
          },
        }}
        item={{
          label: name,
          form,
        }}
        element={{
          id: fieldID,
          placeholder,
          size: "large",
          autoFocus: true,
          "data-lpignore": true,
          formatNumberParams: {
            currencyCode,
            maxDecimalPlaces: 2,
            precision: newAmount % 1 === 0 ? null : 2,
            currencyDisplay: "narrowSymbol",
          },
          onBlur: saveChanges,
          onPressEnter: (e) => {
            e.preventDefault();
            saveChanges();
          },
        }}
      />
      <CurrencyConversionElement
        {...{
          forex: expense?.fields?.forex || {},
          isRender: isASplit,
        }}
      />
      {showChangeDetailsModal && <ChangeTransactionDetailsModal onOk={onOK} onClose={onClose} />}
    </>
  );
};

CurrencyField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default CurrencyField;
