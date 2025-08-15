import PropTypes from "prop-types";
import { useHistory } from "react-router-dom";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { constructRoute, REIMBURSEMENTS_SETTINGS } from "../../utils/routes";

const StyledModal = styled(Modal)`
  width: 36.75rem !important;
  height: 25.75rem !important;

  .ant-modal-header {
    padding: 1.5rem 1.5rem 0;
  }

  .ant-modal-title {
    font-size: 1.125rem !important;
    padding: 0 !important;
  }

  .ant-modal-content {
    ${media.lessThan("medium")`
      width: 100% !important;
      height: fit-content !important;
    `};
  }

  .ant-modal-body {
    font-size: 1rem !important;
    margin-top: 0.5rem;
    margin-bottom: 2.5rem;

    > p {
      margin-bottom: 0;
    }
  }

  .ant-modal-footer {
    padding: 0 1.5rem 1.5rem !important;

    .ant-btn:first-child {
      background-color: ${Colors.fog_gray};
    }

    ${media.lessThan("medium")`
       position: relative !important;
       border-top: 0 !important;
    `};
  }
`;

export const ReimbursementsVerificationModal = ({ onClose }) => {
  const history = useHistory();
  return (
    <StyledModal
      title="No verified bank account"
      visible
      onCancel={onClose}
      onOk={() => history.push(constructRoute(REIMBURSEMENTS_SETTINGS, {}))}
      okText="Go to Settings"
    >
      <p>
        A bank account must be verified on your Reimbursement settings page before you can submit a
        reimbursable expense.
      </p>
    </StyledModal>
  );
};

ReimbursementsVerificationModal.propTypes = {
  onClose: PropTypes.func,
};
