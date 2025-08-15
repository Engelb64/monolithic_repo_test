import { memo, useEffect } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Card, ImageCarousel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { getIsPDF } from "../../utils";
import ComponentError from "../ComponentError";
import DeleteDetachModal from "../Expenses/DeleteDetachModal";
import ReceiptModal from "../Expenses/ReceiptModal";
import ReceiptNoReceiptPlaceholder from "../Expenses/ReceiptNoReceiptPlaceholder";
import PdfLoader from "../Receipt/PdfLoader";
import ReceiptImg from "../Receipt/ReceiptImg";

const media = generateMedia({
  medium: "62.75rem",
});

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  position: relative;
  height: 800px;
  max-height: 100vh;
  ${media.greaterThan("medium")`
    height: 100%;
  `};
`;

const CarouselWrapper = styled.div`
  width: 100%;
  position: relative;
  margin-bottom: 0;
  margin-top: auto;
  height: 100%;

  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > .ant-spin-container {
    height: 100%;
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

const ReceiptCard = styled(Card)`
  height: 100%;
  width: 100%;

  .ant-card-body {
    padding: 0 !important;
  }
`;

const CarouselLoader = styled(ReceiptCard)`
  border: 0 !important;
`;

const ReceiptMessageWrapper = styled.div`
  text-align: center;
  margin: auto;
`;

const ExpenseReceiptsCarousel = ({
  data: { expenseId, receiptAffidavitAvailable },
  uploadingReceipt,
  openFileDialog,
  receiptRequired,
  orientations,
  currentReceipts,
  setCurrentReceipts,
  error,
  loading,
  unsortedReceipts,
  showDeleteDetachModal,
  toggleShowDeleteDetachModal,
  delegateOf,
  canEdit,
  user,
  isModalVisible,
  setShowReceiptModalOpen,
}) => {
  useEffect(
    () => {
      if (loading || error) {
        return;
      }
      const hasReceipts = (unsortedReceipts?.length ?? 0) > 0;
      if (!hasReceipts && !currentReceipts.receipts.length) return;

      if (!hasReceipts && currentReceipts.receipts.length) {
        setCurrentReceipts({
          activeIndex: null,
          receipts: [],
        });
      }
      if (hasReceipts) {
        const sortedReceipts = unsortedReceipts.sort(
          (first, second) => new Date(second.uploadDate) - new Date(first.uploadDate),
        );
        setCurrentReceipts(({ activeIndex = 0 }) => ({
          activeIndex: Math.min(Math.max(activeIndex, 0), sortedReceipts.length - 1),
          receipts: sortedReceipts,
        }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [error, loading, unsortedReceipts],
  );

  if (error) {
    return <ComponentError {...{ bordered: false, size: "large" }} />;
  }

  const { activeIndex, receipts } = currentReceipts;
  const activeReceipt =
    activeIndex === null ? { fileID: "none", URI: "none" } : receipts[activeIndex]; // This is a fallback to when we delete the last receipts from the carousel and we still have the dialog open

  const dataReady = !loading && unsortedReceipts;

  const handleSetActiveIndex = (index) => {
    setCurrentReceipts({ ...currentReceipts, activeIndex: index });
  };

  const showReceiptModal = () => {
    setShowReceiptModalOpen(true);
  };
  const closeReceiptModal = () => setShowReceiptModalOpen(false);

  const renderReceipt = ({ fileID, URI }, isPdf, isModalView = false) => {
    const fileName = fileID.split("/").pop();
    const receiptElementID = `receipt-${isPdf ? "pdf" : "image"}-${fileName.replace(/\s/gu, "_")}`;
    if (isPdf) {
      return (
        <PdfLoader
          {...{
            id: receiptElementID,
            "data-testid": receiptElementID,
            src: URI,
            onClick: showReceiptModal,
            isFullScreen: isModalVisible,
          }}
        />
      );
    }

    return (
      <ReceiptImg
        {...{
          id: receiptElementID,
          "data-testid": receiptElementID,
          key: URI,
          src: URI,
          orientation: orientations[fileID] || 0,
          onClick: showReceiptModal,
          backgroundSize: "cover",
          withZoom: true,
          isModalView,
        }}
      />
    );
  };

  const renderReceiptUploadSlide = (receiptMissing) => (
    <ReceiptNoReceiptPlaceholder
      {...{
        receiptRequired,
        receiptMissing,
        uploadingReceipt,
        onClick: openFileDialog,
        canEdit,
      }}
    />
  );

  const renderReceipts = (isModalView = false) => {
    const items = [];

    if (!receipts.length) {
      return renderReceiptUploadSlide();
    }

    if (receipts && receipts.length > 0) {
      receipts.forEach((receipt) => {
        const isPdf = getIsPDF(receipt.type);
        const slide = (
          <ReceiptWrapper key={receipt.URI}>
            {renderReceipt(receipt, isPdf, isModalView)}
          </ReceiptWrapper>
        );
        return items.push(slide);
      });
    }

    return (
      <ImageCarousel items={items} afterChange={handleSetActiveIndex} activeIndex={activeIndex} />
    ); //
  };

  let receiptContainer = (
    <ReceiptWrapper isWhite>
      <ReceiptMessageWrapper>No receipts added</ReceiptMessageWrapper>
    </ReceiptWrapper>
  );

  if (!dataReady) {
    receiptContainer = <CarouselLoader loading />;
  } else if (unsortedReceipts.length === 0) {
    receiptContainer = renderReceiptUploadSlide(receiptAffidavitAvailable);
  } else if (unsortedReceipts.length > 0) {
    receiptContainer = renderReceipts();
  }

  return (
    <Wrapper>
      <CarouselWrapper {...{ fullHeight: !dataReady || receipts.length === 0 }}>
        {receiptContainer}
      </CarouselWrapper>
      {showDeleteDetachModal && (
        <DeleteDetachModal
          {...{
            fileId: activeReceipt.fileID,
            expenseId,
            delegateOf,
            user,
            onClose: toggleShowDeleteDetachModal,
          }}
        />
      )}
      <ReceiptModal onClose={closeReceiptModal} visible={isModalVisible}>
        <CarouselWrapperForModal {...{ fullHeight: !dataReady || receipts.length === -1 }}>
          {renderReceipts(true)}
        </CarouselWrapperForModal>
      </ReceiptModal>
    </Wrapper>
  );
};

ExpenseReceiptsCarousel.propTypes = {
  data: PropTypes.shape({
    expenseId: PropTypes.string,
    userId: PropTypes.string,
    receiptAffidavitAvailable: PropTypes.bool,
  }).isRequired,
  uploadingReceipt: PropTypes.bool,
  openFileDialog: PropTypes.func,
  orientations: PropTypes.object,
  currentReceipts: PropTypes.object,
  setCurrentReceipts: PropTypes.func,
  error: PropTypes.object,
  loading: PropTypes.bool,
  unsortedReceipts: PropTypes.arrayOf(
    PropTypes.shape({
      URI: PropTypes.string,
      expires: PropTypes.string,
      fileID: PropTypes.string,
      type: PropTypes.string,
      uploadDate: PropTypes.string,
    }),
  ),
  showDeleteDetachModal: PropTypes.bool,
  toggleShowDeleteDetachModal: PropTypes.func,
  delegateOf: PropTypes.string,
  receiptRequired: PropTypes.bool,
  canEdit: PropTypes.bool,
  user: PropTypes.object,
  setShowReceiptModalOpen: PropTypes.func,
  isModalVisible: PropTypes.bool,
};

export default memo(ExpenseReceiptsCarousel);
