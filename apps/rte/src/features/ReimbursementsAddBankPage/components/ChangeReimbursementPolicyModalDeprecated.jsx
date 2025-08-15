import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal, Notifier } from "@core/ui-legacy";

import { UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY } from "../../../services/graphql/mutations";
import API from "../../../services/rest/api";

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

const IndirectPolicyChangeMessage = `All out of pocket expenses pending payment will be paid. Any out of pocket expenses that are unpaid will not be reimbursed by way of an ACH transfer through Center, but instead can be manually marked as ‘paid-indirect’.`;

const DirectPolicyChangeMessage = `Existing submitted out of pocket expenses will not be eligible for reimbursement by way of an ACH transfer through Center.

When creating or submitting new out of pocket expenses users will be prompted to connect their personal bank accounts. Approved out of pocket expenses will be reimbursed via semi-monthly ACH deposits through Center on the 1st and 15th of each month.`;

const ChangeReimbursementPolicyModalDeprecated = ({
  orgID,
  isDirectPolicyEnabled,
  refetchOrgDwollaCustomerInfo,
  setIsReimbursementPolicyChangeModalOpen,
}) => {
  const [updateDirectReimbursementOrgPolicy] = useMutation(UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY, {
    onCompleted: async () => {
      await refetchOrgDwollaCustomerInfo();
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "updateDirectReimbursementOrgPolicy GraphQL error",
        details: {
          error: err,
        },
      });
    },
  });

  const handleReimbursementPolicyChange = () => {
    Notifier.notification({
      type: "success",
      message: isDirectPolicyEnabled ? "Indirect Policy Enabled" : "Direct Policy Enabled",
      description: isDirectPolicyEnabled
        ? "Users will not be reimbursed for out of pocket expenses by way of an ACH transfer through Center."
        : "Users will be prompted to connect their personal bank accounts before creating or submitting out of pocket expenses.",
      duration: 0,
    });

    updateDirectReimbursementOrgPolicy({
      variables: {
        orgID,
        isDirectReimbursable: !isDirectPolicyEnabled,
      },
    });
    setIsReimbursementPolicyChangeModalOpen(false);
  };

  const handleCancel = () => {
    setIsReimbursementPolicyChangeModalOpen(false);
  };

  return (
    <StyledModal
      title={
        isDirectPolicyEnabled
          ? "Are you sure you want to enable the ‘indirect’ policy?"
          : "Are you sure you want to enable the ‘direct’ policy?"
      }
      visible
      okText="Save changes"
      onOk={handleReimbursementPolicyChange}
      onCancel={handleCancel}
    >
      {isDirectPolicyEnabled ? IndirectPolicyChangeMessage : DirectPolicyChangeMessage}
    </StyledModal>
  );
};

ChangeReimbursementPolicyModalDeprecated.propTypes = {
  orgID: PropTypes.string.isRequired,
  isDirectPolicyEnabled: PropTypes.bool.isRequired,
  refetchOrgDwollaCustomerInfo: PropTypes.func.isRequired,
  setIsReimbursementPolicyChangeModalOpen: PropTypes.func.isRequired,
};

export default ChangeReimbursementPolicyModalDeprecated;
