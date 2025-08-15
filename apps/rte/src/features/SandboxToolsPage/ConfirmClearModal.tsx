import styled from "styled-components";

import { Modal } from "@core/ui-legacy";

const ModalStyled = styled(Modal)`
  & .ant-modal-body {
    padding-top: 1.5rem;
  }
`;

const P = styled.p`
  margin: 1rem 0;
`;

type ConfirmClearProps = {
  onClose: () => void;
  onComplete: () => void;
  isLoading?: boolean;
  isVisible?: boolean;
};

export const ConfirmClear = ({ onClose, isVisible, isLoading, onComplete }: ConfirmClearProps) => (
  <ModalStyled
    visible={isVisible}
    title="Clear and reset expense data"
    okText="Reset expense data"
    onOk={onComplete}
    okButtonProps={{
      loading: isLoading,
      type: "primary",
    }}
    onCancel={onClose}
    cancelButtonProps={{ type: "cancel" }}
  >
    <P>
      By confirming, you will clear all expenses and transactions and repopulate your organization
      with sample data. This action cannot be undone.
    </P>
  </ModalStyled>
);
