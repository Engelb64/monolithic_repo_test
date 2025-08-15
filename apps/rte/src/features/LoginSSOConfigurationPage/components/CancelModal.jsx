import { memo } from "react";
import PropTypes from "prop-types";

import Colors from "@core/ui-legacy/themes/colors";

import { ModalStyled } from "./styledComponents";

const CancelModal = ({ onCancel, isVisible, onOk }) => (
  <ModalStyled
    visible={isVisible}
    title="Are you sure you want to cancel?"
    okText="Continue editing"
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
    cancelText="Discard changes"
    cancelButtonProps={{
      type: "quaternary",
      "data-testid": "cancel-modal",
      style: {
        color: Colors.danger_red,
        backgroundColor: Colors.lunar_gray,
      },
    }}
  >
    Changes made to the login options will be discarded.
  </ModalStyled>
);

CancelModal.propTypes = {
  onOk: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool,
};

export default memo(CancelModal);
