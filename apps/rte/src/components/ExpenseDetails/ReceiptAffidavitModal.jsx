import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Divider, FormattedNumber, Modal } from "@core/ui-legacy";
import Inline from "@core/ui-legacy/components/Inline";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";

const ExpenseTypeStyled = styled.label`
  color: ${Colors.monumental};
  font-weight: 500;
  font-size: 0.75rem;
`;

const MerchantNameStyled = styled.label`
  font-size: 0.875rem;
`;

const AmountStyled = styled(FormattedNumber)`
  font-size: 0.875rem;
`;

const DividerStyled = styled(Divider)`
  background-color: ${Colors.midnight} !important;
  margin: 0.625rem 0 !important;
`;

const ReceiptAffidavitModal = ({ expense, field, isFieldUpdating, onClose }) => {
  const { ID, amount, expenseType, merchant, currencyCode } = expense;

  const [updatingExpense, setUpdatingExpense] = useState(false);
  const { updateExpense, form } = useContext(ExpenseDetailsContext);

  useEffect(
    () => {
      if (updatingExpense && !isFieldUpdating) {
        onClose();
        setUpdatingExpense(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isFieldUpdating],
  );

  const handleReceiptAffidavit = async () => {
    setUpdatingExpense(true);
    await updateExpense(field, ID, {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
    });
    form.setFieldsValue({
      receipt: [
        {
          receiptAffidavit: {
            receiptAffidavitAvailable: true,
          },
        },
      ],
    });
    setUpdatingExpense(false);
    onClose();
  };

  return (
    <Modal
      visible
      title="Missing receipt affidavit"
      okText="Accept"
      onOk={handleReceiptAffidavit}
      okButtonProps={{ type: "primary", loading: isFieldUpdating }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      <>
        <p>
          I submit that this is a business expense and that I have lost my receipt for this expense.
        </p>
        <div>
          <ExpenseTypeStyled>{expenseType?.name ?? null}</ExpenseTypeStyled>
        </div>
        <Inline
          left={<MerchantNameStyled>{merchant?.name ?? null}</MerchantNameStyled>}
          right={<AmountStyled value={amount} currencyCode={currencyCode} />}
        />
        <DividerStyled />
      </>
    </Modal>
  );
};

ReceiptAffidavitModal.propTypes = {
  expense: PropTypes.object.isRequired,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
  onClose: PropTypes.func,
};

export default ReceiptAffidavitModal;
