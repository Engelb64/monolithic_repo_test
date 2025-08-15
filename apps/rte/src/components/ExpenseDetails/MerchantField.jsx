import { useContext, useEffect, useRef, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import Plus from "../../assets/imgs/plus-for-merchant-field.svg?react";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { GET_MERCHANTS } from "../../services/graphql/queries";
import DataSelector from "../DataSelector";
import ChangeTransactionDetailsModal from "./ChangeTransactionDetailsModal";
import ReadOnlyField from "./ReadOnlyField";

const AddNewMerchantButtonStyled = styled.div`
  padding: 1rem;
  cursor: pointer;
  color: #1763e5;
  border: 1px solid #f0f0f0;

  :hover {
    background-color: #f0f5fe;
  }
`;

const StyledPlus = styled(Plus)`
  margin-bottom: 0.3rem;
  margin-right: 0.5rem;
`;

const MerchantField = ({ expense, field, isFieldUpdating }) => {
  const {
    defaultValue,
    isEnabled,
    isRequired = false,
    name = "",
    property,
    readProperty,
  } = field ?? {};
  const initialValue = _get(expense, readProperty ?? property, defaultValue ?? null);

  const isFullTransactionData =
    !!expense?.merchant?.categoryCode &&
    (!!expense?.fields?.forex?.originatingCurrency?.amountRaw || !!expense?.amount) &&
    !!expense?.dateTime;
  const { isOOP, ID: expenseID, fields } = expense;
  const bookingType = fields?.travel?.booking?.type;
  const isNeedConfirm = fields?.travel?.booking?.[bookingType]?.length;

  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);

  const [prevMerchantName, setPrevMerchantName] = useState(initialValue?.name);
  const [showChangeDetailsModal, setShowChangeDetailsModal] = useState(false);
  const [isExpenseUpdating, setIsExpenseUpdating] = useState(false);

  useEffect(() => {
    if (!isFieldUpdating && initialValue?.name !== form.getFieldValue(property)) {
      form.setFieldsValue({ [property]: initialValue?.name });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialValue?.name, property, isFieldUpdating]);

  const onClose = () => {
    form.setFieldsValue({
      [property]: prevMerchantName,
    });
    setShowChangeDetailsModal(false);
  };

  const onOK = () => {
    setShowChangeDetailsModal(false);
    const merchantID = _get(form.getFieldsValue(), property, null);
    if (merchantID) {
      updateExpense(field, expenseID, {
        merchantID,
      });

      setPrevMerchantName(merchantID);
    } else {
      form.setFieldsValue({
        [property]: prevMerchantName,
      });
    }
  };

  const onUpdateExpense = (merchantName, merchantID) => {
    if (isOOP && isNeedConfirm && isFullTransactionData) {
      setShowChangeDetailsModal(true);
      return;
    }

    updateExpense(field, expenseID, {
      merchantName,
      merchantID,
    });

    setPrevMerchantName(merchantName);
  };

  const isFocusOnPopup = useRef(false);

  const saveMerchantName = async (newMerchantName) => {
    const isWhiteSpaceOnly = /^\s+$/.test(newMerchantName);
    if (isWhiteSpaceOnly) return;
    const regexGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const isGuid = regexGuid.test(newMerchantName);
    if (newMerchantName && initialValue?.name !== newMerchantName && !isGuid) {
      setIsExpenseUpdating(true);
      form.setFieldsValue({
        [property]: newMerchantName,
      });
      await updateExpense(field, expenseID, { merchantName: newMerchantName });
      setIsExpenseUpdating(false);
    }
  };

  const useCustomMerchantButton = (merchantName, options) => {
    const showAddButton = !options.some(
      (option) => option.name.toLowerCase().trim() === merchantName.toLowerCase().trim(),
    );

    return (
      showAddButton && (
        <AddNewMerchantButtonStyled
          onMouseDown={() => {
            return saveMerchantName(merchantName);
          }}
        >
          <StyledPlus />
          Use custom merchant
        </AddNewMerchantButtonStyled>
      )
    );
  };

  if (!canEdit || !isEnabled) {
    return (
      <ReadOnlyField
        {...{
          expense,
          field,
        }}
      />
    );
  }

  return (
    <>
      <Form.Field
        as={DataSelector}
        options={{
          id: property,
          initialValue,
          rules: [
            {
              required: isRequired,
              message: "Required field",
              transform: (val) => (typeof val === "string" ? val : val?.name),
            },
            {
              whitespace: true,
              message: "Invalid merchant name",
              transform: (val) => (typeof val === "string" ? val : val?.name),
            },
          ],
          onChange: (value, option) => {
            if (value.name) {
              if (value.ID === initialValue?.ID || isExpenseUpdating) return;
              onUpdateExpense(value.name, value.ID);
            }
            if (typeof value !== "string" || value === initialValue?.ID || isExpenseUpdating) {
              return;
            }
            onUpdateExpense(option?.props?.title, value);
          },
        }}
        item={{
          label: name,
          text: initialValue?.name,
          form,
        }}
        element={{
          loading: isExpenseUpdating || isFieldUpdating,
          size: "large",
          notFoundContent: null,
          queryDataField: "merchants",
          query: GET_MERCHANTS,
          serverSearchKey: "prefix",
          autoFocus: true,
          placeholder: "Enter a merchant",
          addNewButton: useCustomMerchantButton,
          saveOnTabClick: true,
          highlightedFirstSearchedOption: true,
          saveOnBlur: true,
          clearSearch: !isExpenseUpdating,
          useValueInsteadActiveItemForPlaceholder: true,
          isFocusOnPopup,
          initialValue,
          onBlur: () => {
            if (!isExpenseUpdating && !isFieldUpdating) {
              form.setFieldsValue({
                [property]: initialValue?.name,
              });
            }
          },
          onInputKeyDown: (e) => {
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && form.getFieldValue(property)) {
              form.setFieldsValue({
                [property]: null,
              });
            }
          },
          onMouseLeavePopup: () => {
            isFocusOnPopup.current = false;
          },
          onMouseEnterPopup: () => {
            isFocusOnPopup.current = true;
          },
        }}
      />
      {showChangeDetailsModal && <ChangeTransactionDetailsModal onOk={onOK} onClose={onClose} />}
    </>
  );
};

MerchantField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default MerchantField;
