import styled from "styled-components";

import { Heading, Modal } from "@core/ui-legacy";

const StyledModal = styled(Modal)`
  .ant-modal-content {
    padding-top: 1rem;
  }
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
  row-gap: 0.5rem;
  margin-top: 1.5rem;
`;

type DisconnectModalProps = {
  integrationName: string;
  isLoading: boolean;
  isOpen: boolean;
  onClose: () => void;
  onDisconnect: () => void;
};

export const DisconnectModal = ({
  onClose,
  isOpen,
  isLoading,
  integrationName,
  onDisconnect,
}: DisconnectModalProps) => (
  <StyledModal
    visible={isOpen}
    overloadModalButtonStyling
    okButtonProps={{ type: "danger-btn", disabled: isLoading, loading: isLoading }}
    cancelButtonProps={{ type: "quaternary" }}
    okText="Disconnect"
    onCancel={onClose}
    onOk={onDisconnect}
  >
    <Heading as="h4">Are you sure you want to disconnect {integrationName}?</Heading>
    <Content>
      <p>
        The configuration settings will be deleted and team members will no longer be in sync with{" "}
        {integrationName}.
      </p>
    </Content>
  </StyledModal>
);
