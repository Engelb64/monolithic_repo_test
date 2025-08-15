import _forEach from "lodash/forEach";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DragDropIcon from "../../assets/imgs/drag-drop.svg?react";
import useReceiptsBin from "../../common/useReceiptsBin";
import { RECEIPT_MIME_TYPES } from "../../utils/constants";
import Dropzone from "../Dropzone";

const DropZoneStyled = styled(Dropzone)`
  height: 100%;
  display: flex;
  flex-direction: column;
`;

const DropZoneMaskWrapper = styled.div`
  position: fixed;
  width: 570px;
  height: 100%;
  right: 0;
  top: 0;
`;

const DropZoneMask = styled.div`
  position: absolute;
  width: 100%;
  height: 100%;
  background-color: ${Colors.placeholder_gray};
  opacity: 0.4;
`;

const DragDropIconStyled = styled(DragDropIcon)`
  position: absolute;
  top: 0;
  left: calc(50% - 62px);
  bottom: 0;
  margin: auto;
`;

const ReceiptBinMask = ({ isDragging }) =>
  isDragging ? (
    <DropZoneMaskWrapper>
      <DropZoneMask />
      <DragDropIconStyled role="img" aria-label="Drag &amp; Drop receipts zone" />
    </DropZoneMaskWrapper>
  ) : null;

const ReceiptBinDropZone = ({ children, delegateOf }) => {
  const { addReceipt } = useReceiptsBin({ delegateOf });

  const handleDrop = (files) => {
    if (files && files.length > 0) {
      _forEach(files, addReceipt);
    } else {
      Notifier.notification({
        type: "error",
        message: "Upload Receipt",
        description: "Only jpeg, png, gif and pdf files under 25MB are allowed",
      });
    }
  };

  return (
    <DropZoneStyled
      data-testid="drop-zone"
      multiple
      accept={RECEIPT_MIME_TYPES}
      maxSize={25000000}
      onDrop={handleDrop}
      DropZoneMask={ReceiptBinMask}
    >
      {children}
    </DropZoneStyled>
  );
};

ReceiptBinDropZone.propTypes = {
  delegateOf: PropTypes.string,
  children: PropTypes.func,
};

export default ReceiptBinDropZone;
