import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import MissingReceipt from "../../assets/imgs/missing-receipt.svg?react";
import NoReceiptImage from "../../assets/imgs/no-receipt.svg?react";
import NoReceiptImageV2 from "../../assets/imgs/no-receipt2.svg?react";
import SimpleButton from "../SimpleButton";

const NoReceiptWrapper = styled.div`
  width: 100%;
  height: 100%;
  background-color: #f8f8f8;
  text-align: center;
  display: flex;
`;

const ReceiptMessageWrapper = styled.div`
  text-align: center;
  margin: auto;
  height: auto !important;
  width: 200px;

  p {
    color: ${Colors.monumental};
  }
`;

const NoReceiptIconWrapper = styled.div`
  display: inline-flex;
  margin-bottom: 1rem;
  color: #f4f5f9;
  ${({ isSmartReceipt }) =>
    !isSmartReceipt &&
    `
  border-radius: 50%;
  width: 5rem;
  height: 5rem;
  display: inline-flex;
  border: 1px solid ${Colors.cool_gray};`}
`;

const LoadingIcon = styled(Icon)`
  margin: auto;
  font-size: 2.5rem;
`;

const NoReceiptImageStyled = styled(NoReceiptImage)`
  margin: auto;
  width: 2.125rem;
  height: 2.5rem;
`;

const MissingReceiptStyled = styled(MissingReceipt)`
  margin: auto;
`;

const NoReceiptImageV2Styled = styled(NoReceiptImageV2)`
  margin: auto;
`;

const SimpleBlueButton = styled(SimpleButton)`
  color: ${Colors.link_blue}!important;
  display: inline;
`;

const ReceiptRequiredText = styled("p")`
  font-weight: 700;
  color: ${Colors.midnight}!important;
`;

const ReceiptNoReceiptPlaceholder = ({
  uploadingReceipt,
  receiptMissing,
  onClick,
  buttonText,
  receiptRequired,
  canEdit,
  isSmartReceipt,
}) => {
  const renderUploadReceiptButton = () => (
    <SimpleBlueButton {...{ id: "upload-receipt-button", onClick }}>{buttonText}</SimpleBlueButton>
  );

  const noReceiptText = () => {
    if (canEdit && isSmartReceipt) {
      return (
        <div>
          <p>Click to attach a receipt or drag your receipt here</p>
        </div>
      );
    }

    if (canEdit) {
      return (
        <div>
          {receiptRequired && <ReceiptRequiredText>Receipt Required</ReceiptRequiredText>}
          <p>
            Drop your receipt image here <br /> or {renderUploadReceiptButton()}
          </p>
        </div>
      );
    }

    return (
      <p>
        <strong>No receipt attached</strong>
      </p>
    );
  };

  const receiptMissingText = () => (
    <>
      <p>
        <strong>Receipt marked as missing</strong>
      </p>
      {canEdit && isSmartReceipt && (
        <p>If found, click to attach a receipt or drag your receipt here</p>
      )}
      {canEdit && !isSmartReceipt && (
        <p>
          If you have found the receipt, drop your <br />
          receipt image here or {renderUploadReceiptButton()}
        </p>
      )}
    </>
  );

  return (
    <NoReceiptWrapper onClick={() => isSmartReceipt && onClick()}>
      <ReceiptMessageWrapper>
        <NoReceiptIconWrapper isSmartReceipt={isSmartReceipt}>
          {uploadingReceipt && <LoadingIcon type="loading" />}
          {isSmartReceipt && !uploadingReceipt && receiptMissing && (
            <MissingReceiptStyled role="img" aria-label="No Receipt" />
          )}
          {isSmartReceipt && !uploadingReceipt && !receiptMissing && (
            <NoReceiptImageV2Styled role="img" aria-label="No Receipt" />
          )}
          {!isSmartReceipt && !uploadingReceipt && (
            <NoReceiptImageStyled role="img" aria-label="No Receipt" />
          )}
        </NoReceiptIconWrapper>
        {receiptMissing ? receiptMissingText() : noReceiptText()}
      </ReceiptMessageWrapper>
    </NoReceiptWrapper>
  );
};

ReceiptNoReceiptPlaceholder.propTypes = {
  uploadingReceipt: PropTypes.bool,
  receiptMissing: PropTypes.bool,
  onClick: PropTypes.func,
  buttonText: PropTypes.string,
  receiptRequired: PropTypes.bool,
  canEdit: PropTypes.bool,
  isSmartReceipt: PropTypes.bool,
};

ReceiptNoReceiptPlaceholder.defaultProps = {
  buttonText: "choose file",
  isSmartReceipt: false,
};

export default ReceiptNoReceiptPlaceholder;
