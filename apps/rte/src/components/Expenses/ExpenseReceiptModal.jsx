import { memo, useMemo } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { ImageCarousel, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import emoji3 from "../../assets/imgs/emoji3.png";
import useExpenseReceipts from "../../common/useExpenseReceipts";
import { getIsPDF } from "../../utils";
import PdfLoader from "../Receipt/PdfLoader";
import ReceiptImg from "../Receipt/ReceiptImg";
import ReceiptModal from "./ReceiptModal";

const CarouselWrapper = styled.div`
  width: 100%;
  position: relative;
  margin-bottom: 0;
  margin-top: auto;
  height: calc(100% - 4rem);

  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > .ant-spin-container {
    max-height: 100%;
  }

  & > .ant-spin-nested-loading .ant-spin-spinning {
    border: 0 !important;
  }

  & .slick-slide > div {
    max-height: 90vh;
    overflow-y: auto;
  }

  & canvas:hover {
    cursor: pointer;
  }
`;

const ReceiptWrapper = styled.span`
  position: relative;
  width: 100%;
  min-height: 100%;
  background-color: ${Colors.white};
  text-align: center;
  display: inline-flex !important;
`;

const CarouselWrapperForModal = styled(CarouselWrapper)`
  & .slick-slide > div {
    height: 90vh;
  }
  & ${ReceiptWrapper} {
    align-items: center;
  }
`;

const LoaderWrapper = styled.div`
  height: 90vh;
  display: flex;
  justify-content: center;
  align-items: center;
`;

const ErrorWrapper = styled.div`
  height: 24vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
`;

const ErrorTextWrapper = styled.div`
  color: ${Colors.monumental};
  font-size: 1rem;
`;

const ExpenseReceiptModal = ({ expenseData, onClose }) => {
  const {
    getReceipts,
    getReceiptsCalled,
    getReceiptsLoading: receiptLoading,
    error: receiptError,
    receipts: unsortedReceipts,
  } = useExpenseReceipts({
    expenseId: expenseData.ID,
    getMapScreenshot: expenseData.getMapScreenshot,
  });

  if (!getReceiptsCalled) {
    getReceipts();
  }

  const currentReceipts = useMemo(
    () => {
      const hasReceipts = !!get(unsortedReceipts, "length");

      if (!hasReceipts) {
        return [];
      }
      const sortedReceipts = unsortedReceipts.sort(
        (one, two) => new Date(two.uploadDate) - new Date(one.uploadDate),
      );
      return sortedReceipts;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [receiptLoading, receiptError, unsortedReceipts],
  );

  const renderReceipt = (receipt, isPdf, isModalView) => {
    const fileName = receipt.fileID.split("/").pop();
    const receiptElementID = `receipt-${isPdf ? "pdf" : "image"}-${fileName.replace(/\s/gu, "_")}`;

    if (isPdf) {
      return <PdfLoader id={receiptElementID} data-testid={receiptElementID} src={receipt.URI} />;
    }

    return (
      <ReceiptImg
        id={receiptElementID}
        data-testid={receiptElementID}
        key={receipt.URI}
        src={receipt.URI}
        backgroundSize="cover"
        withZoom
        isModalView={isModalView}
      />
    );
  };

  const renderReceiptSpinner = () => (
    <LoaderWrapper>
      <Spin />
    </LoaderWrapper>
  );

  const renderReceiptError = () => (
    <ErrorWrapper>
      <img alt="Error emoji" src={emoji3} height={48} style={{ marginBottom: "10px" }} />
      <ErrorTextWrapper>An error occurred loading this receipt. Please try again.</ErrorTextWrapper>
    </ErrorWrapper>
  );

  const renderReceipts = (isModalView = false) => {
    if (receiptLoading) {
      return renderReceiptSpinner();
    }

    if (!currentReceipts?.length || receiptError) {
      return renderReceiptError();
    }

    const items = currentReceipts.map((receipt) => {
      const isPdf = getIsPDF(receipt.type);
      return (
        <ReceiptWrapper key={receipt.URI}>
          {renderReceipt(receipt, isPdf, isModalView)}
        </ReceiptWrapper>
      );
    });

    return <ImageCarousel items={items} />;
  };

  return (
    <ReceiptModal onClose={onClose} visible>
      <CarouselWrapperForModal>{renderReceipts(true)}</CarouselWrapperForModal>
    </ReceiptModal>
  );
};

ExpenseReceiptModal.propTypes = {
  expenseData: PropTypes.object,
  onClose: PropTypes.func,
};

export default memo(ExpenseReceiptModal);
