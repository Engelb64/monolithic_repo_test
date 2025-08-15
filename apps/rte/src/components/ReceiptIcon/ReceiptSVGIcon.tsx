import styled from "styled-components";

import Affidavit from "../../assets/imgs/Affidavit.svg?react";
import MileageReceipt from "../../assets/imgs/MileageReceipt.svg?react";
import NoMileageReceipt from "../../assets/imgs/noMileageReciept.svg?react";
import NoReceipt from "../../assets/imgs/noReceipt.svg?react";
import PdfReceipt from "../../assets/imgs/Pdf_Receipt.svg?react";
import HasReceipt from "../../assets/imgs/Receipt.svg?react";
import { MIME_TYPES } from "../../utils/constants";
import type { ReceiptIconProps } from "./index";

type ReceiptSVGIconProps = Omit<ReceiptIconProps, "onClick" | "thumbnailURI">;

const NoReceiptWrapper = styled.div`
  cursor: default !important;
`;

const ReceiptSVGIcon = ({
  isMileage,
  hasReceipts,
  receiptAffidavit,
  typesOfReceipts,
}: ReceiptSVGIconProps) => {
  const generateIconType = () => {
    if (receiptAffidavit?.receiptAffidavitAvailable) return "affidavit";
    if (typesOfReceipts.length > 1) return "has-receipt";
    if (typesOfReceipts.includes(MIME_TYPES.pdf)) return "pdf";
    if (isMileage && hasReceipts) return "mileage";
    if (isMileage && !hasReceipts) return "no-mileage";
    if (hasReceipts) return "has-receipt";
    return "no-receipt";
  };

  const renderIcon = (typeIcon: string) => {
    switch (typeIcon) {
      case "mileage":
        return <MileageReceipt role="img" />;
      case "no-mileage":
        return (
          <NoReceiptWrapper>
            <NoMileageReceipt role="img" />
          </NoReceiptWrapper>
        );
      case "affidavit":
        return (
          <NoReceiptWrapper>
            <Affidavit role="img" />
          </NoReceiptWrapper>
        );
      case "pdf":
        return <PdfReceipt role="img" />;
      case "has-receipt":
        return <HasReceipt role="img" />;
      default:
        return (
          <NoReceiptWrapper>
            <NoReceipt role="img" />
          </NoReceiptWrapper>
        );
    }
  };

  return renderIcon(generateIconType());
};

export default ReceiptSVGIcon;
