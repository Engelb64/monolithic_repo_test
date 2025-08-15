import styled from "styled-components";

import { Modal } from "@core/ui-legacy";

const ModalStyled = styled(Modal)`
  .ant-modal-header {
    padding-top: 1.5rem;
  }

  .ant-modal-footer {
    padding-top: 2.5rem !important;
  }
`;

const CreateEmailConfirmationModal = ({
  email,
  onSubmit,
  onClose,
}: {
  email: string;
  onClose: () => void;
  onSubmit: () => void;
}) => (
  <ModalStyled
    visible
    width="34.25rem"
    title={`Are you sure you want to create a user with the email ${email}?`}
    okText="Create"
    onCancel={onClose}
    onOk={onSubmit}
    cancelButtonProps={{ type: "cancel" }}
  >
    This email address is already associated with a user in another organization. By creating a user
    account with this email address, they will gain access to all organizations linked to this
    email.
  </ModalStyled>
);

export default CreateEmailConfirmationModal;
