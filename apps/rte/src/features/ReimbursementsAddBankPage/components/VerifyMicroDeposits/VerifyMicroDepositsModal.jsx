import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal } from "@core/ui-legacy";

import VerifyMicroDepositsForm from "./VerifyMicroDepositsForm";

const StyledModal = styled(Modal)`
  width: 34.25rem !important;

  ${media.lessThan("medium")`
    width: 100% !important;
 `};

  .ant-modal-content {
    width: 100%;

    ${media.lessThan("medium")`
      width: 100% !important;
      height: 100%;
    `};
  }

  .ant-modal-header {
    padding: 1.5rem 1.5rem 0.5rem !important;
  }

  .ant-modal-body {
    padding: 0 1.5rem 1.5rem !important;
  }

  .ant-modal-footer {
    padding-top: 0 !important;

    ${media.lessThan("medium")`
    bottom: 0 !important;
    right: 0 !important;
    position: fixed !important;
    width: 100% !important;
    border-top: none !important;
    `};
  }
`;

const VerifyMicroDepositsModal = ({
  onClose,
  onSuccess,
  onBlocked,
  haveMicroDepositsOccurred,
  bankAccountInfo,
}) => {
  const modalProps = haveMicroDepositsOccurred
    ? {
        title: "Verify micro-deposits",
        footer: null,
      }
    : {
        title: "Please try again later",
        onOk: onClose,
        okText: "OK",
        cancelButtonProps: { style: { display: "none" } },
      };

  const content = haveMicroDepositsOccurred ? (
    <VerifyMicroDepositsForm
      onClose={onClose}
      onSuccess={onSuccess}
      onBlocked={onBlocked}
      bankAccountInfo={bankAccountInfo}
    />
  ) : (
    <p>
      The micro-deposits have not completed yet. The micro-deposits take 1-3 days to show in your
      account. Please check your bank statement again later.
    </p>
  );

  return (
    <StyledModal {...modalProps} visible>
      {content}
    </StyledModal>
  );
};

VerifyMicroDepositsModal.propTypes = {
  onClose: PropTypes.func,
  onSuccess: PropTypes.func,
  onBlocked: PropTypes.func,
  haveMicroDepositsOccurred: PropTypes.bool,
  bankAccountInfo: PropTypes.shape({
    id: PropTypes.string.isRequired,
    bankName: PropTypes.string,
  }),
};

export default VerifyMicroDepositsModal;
