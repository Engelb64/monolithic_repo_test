import { memo, useCallback, useMemo } from "react";

import DeleteDetachSVG from "../../assets/imgs/delete-detach.svg?react";
import ExpandSvg from "../../assets/imgs/expand.svg?react";
import ReceiptAffidavitSVG from "../../assets/imgs/receipt-affidavit.svg?react";
import RotateLeftSVG from "../../assets/imgs/rotate-left.svg?react";
import UploadSVG from "../../assets/imgs/upload.svg?react";
import xSVG from "../../assets/imgs/x.svg?react";
import { getIsPDF } from "../../utils";
import { ROTATIONS } from "../Receipt/ReceiptImg";
import ReceiptsBinButton from "../ReceiptsBinPanel/ReceiptsBinButtonV2";
import type { CurrentReceipts } from "./ExpenseReceiptsCarouselV2";
import {
  CarouselHeader,
  CarouselHeaderTop,
  CarouselHeaderTopLabel,
  HeaderIcon,
  StatusBarActionsWrapper,
  TitleActions,
  TooltipIcon,
} from "./ReceiptStatusBarV2.utils";
import type { IReceipt } from "./Types";

type ReceiptStatusBarProps = {
  canEdit: boolean;
  currentReceipts: CurrentReceipts;
  hasReceipts: boolean;
  receiptLoading: boolean;
  showReceiptModal: () => void;
  unsortedReceipts: IReceipt[];
  isReceiptValidationError?: boolean;
  onClose?: () => void;
  onReceiptAffidavit?: () => void;
  openFileDialog?: () => void;
  orientations?: Record<string, number>;
  receiptAffidavitAvailable?: boolean;
  receiptRequired?: boolean;
  refetch?: () => Promise<void>;
  setOrientations?: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  toggleShowDeleteDetachModal?: () => void;
  uploadingReceipt?: boolean;
};

const ReceiptStatusBar = ({
  receiptAffidavitAvailable,
  uploadingReceipt,
  openFileDialog,
  onReceiptAffidavit,
  canEdit,
  receiptRequired,
  orientations,
  setOrientations,
  currentReceipts,
  receiptLoading,
  unsortedReceipts,
  toggleShowDeleteDetachModal,
  refetch,
  isReceiptValidationError,
  hasReceipts,
  onClose,
  showReceiptModal,
}: ReceiptStatusBarProps) => {
  const { activeIndex, receipts } = currentReceipts;
  // This is a fallback to when we delete the last receipts from the carousel and we still have the dialog open
  const activeReceipt = useMemo(() => {
    return activeIndex === null
      ? { fileID: "none", URI: "none", type: "none" }
      : receipts[activeIndex];
  }, [activeIndex, receipts]);

  const smartReceiptIsActive = activeReceipt?.fileID.includes("smart-receipt");

  const dataReady = useMemo(() => {
    return !receiptLoading && !!unsortedReceipts;
  }, [receiptLoading, unsortedReceipts]);

  const noReceipts = dataReady && receipts.length === 0;

  const handleRotateLeft = useCallback(async () => {
    const { expires } = receipts[activeIndex]!;
    const nowMs = Date.now();
    const now = Math.floor(nowMs / 1000);

    if (now >= +expires && refetch) {
      await refetch();
    }

    if (setOrientations) {
      setOrientations((item) => {
        const { fileID } = receipts[activeIndex]!;
        const curr = orientations![fileID] || 0;
        const newOrientations = { ...item };
        switch (curr) {
          case ROTATIONS.NONE:
            // move top to left
            newOrientations[fileID] = ROTATIONS.LEFT_1;
            break;
          case ROTATIONS.LEFT_1:
            // move top from left to bottom
            newOrientations[fileID] = ROTATIONS.LEFT_2;
            break;
          case ROTATIONS.LEFT_2:
            // move top from bottom to right
            newOrientations[fileID] = ROTATIONS.LEFT_3;
            break;
          case ROTATIONS.LEFT_3:
            // move top from right to top
            newOrientations[fileID] = ROTATIONS.NONE;
            break;
          default:
            newOrientations[fileID] = ROTATIONS.LEFT_1;
        }
        return newOrientations;
      });
    }
  }, [activeIndex, orientations, receipts, refetch, setOrientations]);

  const isReceiptRequired =
    !receiptAffidavitAvailable && isReceiptValidationError && !hasReceipts && receiptRequired;

  return (
    <CarouselHeader>
      <CarouselHeaderTop>
        {onClose && <HeaderIcon component={xSVG} onClick={onClose} />}
      </CarouselHeaderTop>
      <CarouselHeaderTopLabel>
        {canEdit && (
          <TitleActions
            uploadingReceipt={uploadingReceipt}
            isReceiptRequired={isReceiptRequired}
            withReceipts={dataReady && receipts.length > 0}
            receipts={receipts}
            activeIndex={activeIndex}
          />
        )}
      </CarouselHeaderTopLabel>
      <StatusBarActionsWrapper className={noReceipts ? "bg-none" : ""}>
        {canEdit && <ReceiptsBinButton isSmartReceipt noReceipts={noReceipts} />}
        {canEdit && receipts.length > 0 && (
          <TooltipIcon component={UploadSVG} onClick={openFileDialog} title="Add receipt" />
        )}
        {dataReady && receipts.length > 0 && canEdit && (
          <TooltipIcon
            component={DeleteDetachSVG}
            onClick={toggleShowDeleteDetachModal}
            title="Remove receipt"
          />
        )}
        {setOrientations && dataReady && receipts.length > 0 && (
          <TooltipIcon
            component={RotateLeftSVG}
            onClick={() => {
              void handleRotateLeft();
            }}
            title="Rotate"
            disabled={smartReceiptIsActive || getIsPDF(activeReceipt?.type)}
          />
        )}
        {dataReady && receipts.length > 0 && showReceiptModal && (
          <TooltipIcon
            component={ExpandSvg}
            onClick={showReceiptModal}
            title="Fullscreen"
            aria-label="View receipt in full screen"
          />
        )}
        {noReceipts && (
          <TooltipIcon
            component={ReceiptAffidavitSVG}
            onClick={onReceiptAffidavit}
            title="Missing receipts?"
          />
        )}
      </StatusBarActionsWrapper>
    </CarouselHeader>
  );
};

export default memo(ReceiptStatusBar);
