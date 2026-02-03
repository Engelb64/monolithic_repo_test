import { memo, useEffect } from "react";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Carousel } from "@core/ui";
import { Card } from "@core/ui-legacy";

import type { IAuthUser } from "../../features/UserInfoPage/types";
import { getIsPDF } from "../../utils";
import ComponentError from "../ComponentError";
import { DeleteDetachReceiptModal } from "../Expenses/DeleteDetachModalV2";
import ReceiptModalV2 from "../Expenses/ReceiptModalV2";
import ReceiptNoReceiptPlaceholder from "../Expenses/ReceiptNoReceiptPlaceholder";
import PdfLoader from "../Receipt/PdfLoader";
import ReceiptImg from "../Receipt/ReceiptImg";
import type { IReceipt } from "./Types";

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
  max-width: calc(100vw - 2.5rem);
  position: relative;
  margin-bottom: 0;
  margin-top: auto;
  height: 100%;

  & > div {
    height: 100%;
  }

  & > div > div {
    height: 100%;
  }

  .ant-spin-nested-loading,
  .ant-spin-nested-loading .ant-spin-container {
    max-height: 100%;
    height: 100%;
  }

  .ant-spin-container {
    overflow-y: auto;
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

const CarouselWrapperForModal = styled(CarouselWrapper)`
  max-height: calc(100vh - 2rem);

  .ant-spin-container {
    overflow-y: auto;
  }

  padding-top: 2.5rem;
`;

const ReceiptWrapper = styled.span`
  position: relative;
  width: 100%;
  min-height: 100%;
  max-height: 100%;
  text-align: center;
  display: inline-flex;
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

export type CurrentReceipts = {
  activeIndex: number;
  receipts: IReceipt[];
};

type ExpenseReceiptsCarouselProps = {
  canEdit: boolean;
  closeReceiptModal: () => void;
  currentReceipts: CurrentReceipts;
  data: {
    expenseId: string;
    userId: string;
    receiptAffidavitAvailable?: boolean;
  };
  error: boolean | null;
  isModalVisible: boolean;
  loading: boolean;
  setCurrentReceipts: React.Dispatch<React.SetStateAction<CurrentReceipts>>;
  unsortedReceipts: IReceipt[];
  user: IAuthUser;
  delegateOf?: string;
  isReceiptValidationError?: boolean;
  openFileDialog?: () => void;
  orientations?: Record<string, number>;
  receiptRequired?: boolean;
  showDeleteDetachModal?: boolean;
  toggleShowDeleteDetachModal?: () => void;
  uploadingReceipt?: boolean;
};

const ExpenseReceiptsCarousel = ({
  data: { expenseId, receiptAffidavitAvailable },
  uploadingReceipt,
  openFileDialog,
  receiptRequired,
  orientations = {},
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
  isModalVisible = false,
  closeReceiptModal,
}: ExpenseReceiptsCarouselProps) => {
  useEffect(() => {
    if (loading || error) {
      return;
    }
    const hasReceipts = (unsortedReceipts?.length ?? 0) > 0;
    if (!hasReceipts && !currentReceipts.receipts.length) return;

    if (!hasReceipts && currentReceipts.receipts.length) {
      setCurrentReceipts({
        activeIndex: 0,
        receipts: [],
      });
      return;
    }

    setCurrentReceipts(({ activeIndex = 0 }) => ({
      activeIndex: Math.min(Math.max(activeIndex, 0), unsortedReceipts.length - 1),
      receipts: unsortedReceipts,
    }));
  }, [currentReceipts.receipts.length, error, loading, setCurrentReceipts, unsortedReceipts]);
  if (error) {
    return <ComponentError bordered={false} size="large" />;
  }

  const { activeIndex, receipts } = currentReceipts;
  const activeReceipt =
    activeIndex === null ? { fileID: "none", URI: "none" } : receipts[activeIndex]; // This is a fallback to when we delete the last receipts from the carousel and we still have the dialog open

  const dataReady = !loading && unsortedReceipts;

  const handleSetActiveIndex = (index) => {
    if (index === activeIndex || index === null) return;
    setCurrentReceipts({ ...currentReceipts, activeIndex: index });
  };

  let receiptContainer = (
    <ReceiptWrapper>
      <ReceiptMessageWrapper>No receipts added</ReceiptMessageWrapper>
    </ReceiptWrapper>
  );

  if (!dataReady) {
    receiptContainer = (
      <CarouselLoader loading>
        <div />
      </CarouselLoader>
    );
  } else if (unsortedReceipts.length === 0) {
    receiptContainer = (
      <ReceiptNoReceiptPlaceholder
        receiptRequired={receiptRequired}
        receiptMissing={receiptAffidavitAvailable}
        uploadingReceipt={uploadingReceipt}
        onClick={openFileDialog}
        canEdit={canEdit}
        isSmartReceipt
      />
    );
  } else if (unsortedReceipts.length > 0) {
    receiptContainer = (
      <Carousel
        wrapperClassName="h-200 w-200"
        opts={{ startIndex: activeIndex, loop: false }}
        onChange={handleSetActiveIndex}
        buttonNextClassName="right-10 bg-neutrals-600 focus:ring-2 focus:ring-primary-500"
        buttonPreviousClassName="left-10 bg-neutrals-600 focus:ring-2 focus:ring-primary-500"
        aria-label="Receipt images"
        role="region"
      >
        {receipts.map((receipt) => {
          return (
            <ReceiptWrapper key={receipt.fileID}>
              {getIsPDF(receipt.type) ? (
                <PdfLoader
                  isFullScreen={isModalVisible}
                  isSmartReceipt
                  id={`receipt-image-${receipt.fileID.split("/").pop()!.replace(/\s/gu, "_")}`}
                  src={receipt.URI}
                />
              ) : (
                <ReceiptImg
                  id={`receipt-image-${receipt.fileID.split("/").pop()!.replace(/\s/gu, "_")}`}
                  key={receipt.URI}
                  src={receipt.URI}
                  orientation={orientations[receipt.fileID] || 0}
                  backgroundSize="cover"
                  withZoom
                  isModalView={false}
                  isSmartReceipt
                />
              )}
            </ReceiptWrapper>
          );
        })}
      </Carousel>
    );
  }

  return (
    <Wrapper>
      <CarouselWrapper>{receiptContainer}</CarouselWrapper>
      {toggleShowDeleteDetachModal && (
        <DeleteDetachReceiptModal
          fileId={activeReceipt?.fileID}
          expenseId={expenseId}
          delegateOf={delegateOf}
          user={user}
          onClose={toggleShowDeleteDetachModal}
          open={!!showDeleteDetachModal}
        />
      )}
      <ReceiptModalV2
        receipts={receipts}
        activeIndex={activeIndex}
        closeModal={closeReceiptModal}
        open={isModalVisible}
      >
        <CarouselWrapperForModal>{receiptContainer}</CarouselWrapperForModal>
      </ReceiptModalV2>
    </Wrapper>
  );
};

export default memo(ExpenseReceiptsCarousel);
