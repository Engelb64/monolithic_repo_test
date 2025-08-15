import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const ModalStyled = styled(Modal)`
  min-width: max(400px, 75%);
  max-width: 1200px;

  .ant-modal-body {
    padding: 0 !important;
  }

  .ant-modal-close {
    visibility: hidden !important;
  }
`;

const ButtonStyled = styled(Button)`
  &&& {
    position: absolute !important;
    width: 2.5rem !important;
    height: 2.5rem !important;
    background-color: #f7f7f9 !important;
    font-size: 15px !important;
    color: ${Colors.monumental} !important;
    border: 2px solid ${Colors.lunar_gray} !important;
    border-radius: 50px;
    box-shadow: ${Colors.lunar_gray} 0 0 2px !important;
  }
`;

const CancelBtn = styled(ButtonStyled)`
  &&& {
    right: 1.5rem !important;
    top: 1.5rem !important;
  }
`;

const ReceiptModal = ({ children, onClose, visible, ...rest }) => (
  <ModalStyled {...rest} onCancel={onClose} visible={visible} footer={null} width="auto">
    {children}
    <CancelBtn id="view-receipt-modal-close-btn" shape="circle" icon="close" onClick={onClose} />
  </ModalStyled>
);

ReceiptModal.propTypes = {
  children: PropTypes.any,
  onClose: PropTypes.func,
};

ReceiptModal.defaultProps = {
  visible: false,
};

export default ReceiptModal;
