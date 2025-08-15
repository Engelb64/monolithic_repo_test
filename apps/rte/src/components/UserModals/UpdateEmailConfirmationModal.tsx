import styled from "styled-components";

import { Modal } from "@core/ui-legacy";

type IProps = {
  newEmail: string;
  oldEmail: string;
  onClose: () => void;
  onSubmit: () => void;
};

const ModalStyled = styled(Modal)`
  .ant-modal-header {
    padding-top: 1.5rem;
  }

  .ant-modal-footer {
    padding-top: 2.5rem !important;
  }
`;

const UpdateEmailConfirmationModal = ({ newEmail, oldEmail, onSubmit, onClose }: IProps) => (
  <ModalStyled
    visible
    width="34.25rem"
    title={`Are you sure you want to update this user's email to ${newEmail}?`}
    okText="Update"
    onCancel={onClose}
    onOk={onSubmit}
    cancelButtonProps={{ type: "cancel" }}
  >
    This email is already associated with a user in another organization. By updating this
    user&apos;s email they will no longer have access to Center using &apos;{oldEmail}&apos;. The
    updated email will be used for logging in to all organizations.
  </ModalStyled>
);

export default UpdateEmailConfirmationModal;
