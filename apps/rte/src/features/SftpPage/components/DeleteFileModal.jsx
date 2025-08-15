import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { arePropsEqual } from "../../../utils/arePropsEqual";

const TextStyled = styled.span`
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5rem;
  display: inline-block;
  margin-bottom: 1rem;
  color: ${Colors.monumental};
`;

const DeleteFileModal = ({ onOk, onCancel, loading }) => (
  <Modal
    data-testid="sftp-delete-key-modal"
    width="650px"
    title="Are you sure that you want to delete this file?"
    visible
    okText="Delete"
    onOk={onOk}
    onCancel={onCancel}
    okButtonProps={{
      "data-testid": "sftp-delete-file-modal-confirm-btn",
      loading,
      disabled: loading,
      type: "quaternary",
      style: {
        color: Colors.danger_red,
        backgroundColor: Colors.fog_gray,
      },
    }}
    cancelText="Cancel"
    cancelButtonProps={{
      "data-testid": "sftp-delete-file-modal-cancel-btn",
      type: "quaternary",
      style: {
        color: Colors.midnight,
        backgroundColor: Colors.lunar_gray,
      },
    }}
  >
    <TextStyled>
      Deleting this file will remove the error file as well. However the file can be resubmitted for
      processing at any time.
    </TextStyled>
  </Modal>
);

DeleteFileModal.propTypes = {
  onOk: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  loading: PropTypes.bool.isRequired,
};

export default memo(DeleteFileModal, arePropsEqual);
