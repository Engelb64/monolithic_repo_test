import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal } from "@core/ui-legacy";

const StyledModal = styled(Modal)`
  width: 30.2rem;

  .ant-modal-title {
    font-size: 1.125rem;
  }

  .ant-modal-body {
    font-size: 1rem;
  }

  .ant-modal-content {
    ${media.lessThan("medium")`
      width: 100% !important;
      height: 100% !important;
    `};
    white-space: pre-wrap;
  }

  .ant-modal-footer {
    ${media.lessThan("medium")`
       position: fixed !important;
       bottom: 0 !important;
       right: 0 !important;
       border-top: 0 !important;
    `};
  }
`;

const ChangeReimbursementPolicyModal = ({
  handleReimbursementPolicyChange,
  selectedPolicy,
  setIsReimbursementPolicyChangeModalOpen,
}) => {
  const handleCancel = () => {
    setIsReimbursementPolicyChangeModalOpen(false);
  };
  const indirectPolicyChangeMessage = [
    "All out of pocket expenses pending payment will be paid. Any out of pocket " +
      "expenses that are unpaid will not be reimbursed by way of an ACH transfer through " +
      "Center, but instead can be manually marked as ‘paid-indirect’.",
  ];

  const directPolicyChangeMessage = [
    "Newly approved out of pocket expenses will be reimbursed through Center on the chosen frequency. " +
      "When submitting new out of pocket expenses users will be prompted to connect their personal bank accounts.",
  ];

  const paragraphs = selectedPolicy ? directPolicyChangeMessage : indirectPolicyChangeMessage;

  return (
    <StyledModal
      title={
        selectedPolicy
          ? "Are you sure you want to enable the ‘direct’ policy?"
          : "Are you sure you want to enable the ‘indirect’ policy?"
      }
      visible
      okText="Save changes"
      onOk={handleReimbursementPolicyChange}
      onCancel={handleCancel}
    >
      {paragraphs.map((para) => (
        <p key={para}>{para}</p>
      ))}
    </StyledModal>
  );
};

ChangeReimbursementPolicyModal.propTypes = {
  handleReimbursementPolicyChange: PropTypes.func.isRequired,
  selectedPolicy: PropTypes.bool,
  setIsReimbursementPolicyChangeModalOpen: PropTypes.func,
};

export default ChangeReimbursementPolicyModal;
