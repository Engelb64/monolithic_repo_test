import { useEffect, useState } from "react";
import styled from "styled-components";

import useExpenseReceipts from "../../common/useExpenseReceipts";
import ExpenseReceiptsCarouselV2, {
  type CurrentReceipts,
} from "../ExpenseDetails/ExpenseReceiptsCarouselV2";
import ReceiptStatusBarV2 from "../ExpenseDetails/ReceiptStatusBarV2";

const Wrapper = styled.div`
  position: fixed;
  top: 64px;
  right: 0;
  height: calc(100vh - 64px);
  width: 672px;
  background: #606060;
  z-index: 1000;

  .ant-form-item,
  .ant-form-item-control-wrapper,
  .ant-form-item-control {
    height: 100% !important;
  }

  .ant-form-item-control {
    line-height: 1.3125rem !important;
  }
`;

const initialCurrentReceipts: CurrentReceipts = {
  activeIndex: 0,
  receipts: [],
};

const ExpenseReceiptPreview = ({ expense, onClose }) => {
  const { ID, user, getMapScreenshot } = expense;

  const [isModalVisible, setShowReceiptModalOpen] = useState(false);
  const showReceiptModal = () => {
    setShowReceiptModalOpen(true);
  };
  const closeReceiptModal = () => setShowReceiptModalOpen(false);

  const expenseReceiptsCarouselData = {
    expenseId: ID,
    userId: user?.ID,
  };

  // Get refs from context to render Receipt header and body

  const [currentReceipts, setCurrentReceipts] = useState(initialCurrentReceipts);
  const receiptCount = currentReceipts.receipts.length;

  const {
    getReceipts,
    getReceiptsCalled,
    getReceiptsLoading: receiptLoading,
    receipts: unsortedReceipts,
    error: receiptError,
  } = useExpenseReceipts({
    expenseId: ID,
    getMapScreenshot,
  });

  if (!getReceiptsCalled) {
    getReceipts();
  }

  const hasReceipts = unsortedReceipts?.length ?? 0;

  useEffect(() => {
    if (receiptLoading || receiptError) {
      return;
    }

    if (!hasReceipts && !receiptCount) return;

    if (!hasReceipts && receiptCount) {
      setCurrentReceipts({
        activeIndex: 0,
        receipts: [],
      });
    }
    if (hasReceipts) {
      setCurrentReceipts(({ activeIndex = 0 }) => ({
        activeIndex: Math.min(Math.max(activeIndex, 0), unsortedReceipts.length - 1),
        receipts: unsortedReceipts,
      }));
    }
  }, [receiptLoading, receiptError, unsortedReceipts, receiptCount, hasReceipts]);

  return (
    <Wrapper>
      <ReceiptStatusBarV2
        hasReceipts={!!hasReceipts}
        canEdit={false}
        currentReceipts={currentReceipts}
        receiptLoading={receiptLoading}
        unsortedReceipts={unsortedReceipts}
        onClose={onClose}
        showReceiptModal={showReceiptModal}
      />
      <ExpenseReceiptsCarouselV2
        isModalVisible={isModalVisible}
        closeReceiptModal={closeReceiptModal}
        data={expenseReceiptsCarouselData}
        canEdit={false}
        currentReceipts={currentReceipts}
        setCurrentReceipts={setCurrentReceipts}
        loading={receiptLoading}
        error={receiptError}
        unsortedReceipts={unsortedReceipts}
        user={user}
      />
    </Wrapper>
  );
};

export default ExpenseReceiptPreview;
