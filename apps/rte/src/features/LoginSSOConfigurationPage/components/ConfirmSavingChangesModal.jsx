import { memo } from "react";
import PropTypes from "prop-types";

import Colors from "@core/ui-legacy/themes/colors";

import { ModalStyled } from "./styledComponents";

const ConfirmSavingChangesModal = ({ onCancel, isVisible, onOk }) => (
  <ModalStyled
    visible={isVisible}
    title="Are you sure you want to update the login options?"
    okText="Update now"
    onOk={onOk}
    okButtonProps={{
      type: "quaternary",
      "data-testid": "ok-modal",
      style: {
        color: Colors.white,
        backgroundColor: Colors.midnight,
      },
    }}
    onCancel={onCancel}
    cancelText="Back to editing"
    cancelButtonProps={{
      type: "quaternary",
      "data-testid": "cancel-modal",
      style: {
        color: Colors.danger_red,
        backgroundColor: Colors.lunar_gray,
      },
    }}
  >
    Any changes will be applied immediately.
  </ModalStyled>
);

ConfirmSavingChangesModal.propTypes = {
  onOk: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool,
};

export default memo(ConfirmSavingChangesModal);
