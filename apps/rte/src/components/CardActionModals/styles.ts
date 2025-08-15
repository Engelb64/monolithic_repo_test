import styled from "styled-components";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const WarningText = styled.span`
  font-weight: 600;
  color: ${Colors.midnight};
`;

export const LockUnlockMultipleCardsModal = styled(Modal)`
  .ant-modal-content {
    display: flex;
    flex-direction: column;
    height: 16.5rem;
    width: 41.6875rem;

    .ant-modal-header {
      padding: 1.5rem 1.5rem 0;
      margin-bottom: 0.5rem;
    }

    .ant-modal-body {
      padding: 0 1.5rem !important;
    }

    .ant-modal-footer {
      padding: 0 1.5rem 1.5rem !important;
      margin-top: auto;
    }
  }
`;
