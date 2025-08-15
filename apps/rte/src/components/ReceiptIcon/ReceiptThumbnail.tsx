import { forwardRef, type ForwardedRef } from "react";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const StyledImage = styled.img`
  width: 42px;
  height: 42px;
  border-radius: 4.5px;
  border: 1px solid #f0f0f0;
  background: ${Colors.white};
`;

type ReceiptThumbnailProps = {
  src: string | null;
};

const ReceiptThumbnail = forwardRef<HTMLImageElement, ReceiptThumbnailProps>(
  ({ src }, ref: ForwardedRef<HTMLImageElement>) => {
    return <StyledImage src={src ?? ""} ref={ref} className="receipt-thumbnail" />;
  },
);

export default ReceiptThumbnail;
