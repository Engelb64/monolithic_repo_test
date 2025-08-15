import PropTypes from "prop-types";
import styled from "styled-components";

import { Button } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DeleteButton from "../DeleteButton";

const ActionBar = styled.div`
  border-top: 1px solid ${Colors.fog_gray};
  padding: 1rem;
  text-align: left;
  display: flex;
`;

const AddToExpenseButton = styled(Button)`
  margin-right: 1rem;
`;

const ReceiptBinActionBar = ({
  onAttach,
  onDelete,
  placement,
  attachingReceipt,
  deletingReceipt,
  ...rest
}) => {
  const renderDeleteConfirmation = () => {
    const hasMultipleReceipts = placement === "drawer";
    return (
      <span>
        Are you sure you want
        <br />
        {hasMultipleReceipts ? "to remove these receipts" : "to remove this receipt?"}
      </span>
    );
  };

  return (
    <ActionBar {...rest} className="receipt-bin-actions">
      <AddToExpenseButton
        onClick={onAttach}
        disabled={!onAttach}
        type="primary"
        id={`${placement}-add-receipt-to-expense`}
        size="large"
        loading={attachingReceipt}
      >
        Add to expense
      </AddToExpenseButton>
      <DeleteButton
        onConfirm={onDelete}
        disabled={!onDelete}
        id={`${placement}-delete-receipt`}
        size="large"
        buttonText="Delete"
        loading={deletingReceipt}
        confirmTitle={renderDeleteConfirmation()}
        normalButton
      />
    </ActionBar>
  );
};

ReceiptBinActionBar.propTypes = {
  onAttach: PropTypes.func,
  onDelete: PropTypes.func,
  placement: PropTypes.oneOf(["drawer", "modal"]).isRequired,
  attachingReceipt: PropTypes.bool,
  deletingReceipt: PropTypes.bool,
};

export default ReceiptBinActionBar;
