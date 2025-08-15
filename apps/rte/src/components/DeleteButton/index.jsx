import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Popconfirm } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { styleConstructor } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

const DeleteButtonCircle = sansProps(styled, {
  styling: true,
})(Button)`
  &&& {
    width: 1.5rem !important;
    height: 1.5rem !important;
    color: white !important;
    border: none !important;
    ${({ styling }) => styling && styleConstructor(styling)};
  }
`;

const DeleteButton = ({
  onConfirm,
  onCancel,
  onButtonClick,
  onConfirmVisibleChange,
  okButtonProps,
  cancelButtonProps,
  placement,
  confirmTitle,
  normalButton,
  buttonText,
  okText,
  confirmationIcon,
  styling,
  ...rest
}) => (
  <Popconfirm
    title={confirmTitle}
    onConfirm={onConfirm}
    onCancel={onCancel}
    placement={placement}
    okText={okText}
    icon={confirmationIcon}
    okButtonProps={okButtonProps}
    cancelButtonProps={cancelButtonProps}
    onVisibleChange={onConfirmVisibleChange}
  >
    {normalButton ? (
      <Button {...rest} onClick={onButtonClick}>
        {buttonText}
      </Button>
    ) : (
      <DeleteButtonCircle {...rest} styling={styling} onClick={onButtonClick} />
    )}
  </Popconfirm>
);

DeleteButton.propTypes = {
  onConfirm: PropTypes.func,
  onCancel: PropTypes.func,
  onButtonClick: PropTypes.func,
  onConfirmVisibleChange: PropTypes.func,
  okButtonProps: PropTypes.object,
  cancelButtonProps: PropTypes.object,
  placement: PropTypes.string,
  confirmTitle: PropTypes.any,
  buttonText: PropTypes.any,
  normalButton: PropTypes.bool,
  okText: PropTypes.string,
  confirmationIcon: PropTypes.element,
  styling: PropTypes.object,
};

DeleteButton.defaultProps = {
  okText: "Remove",
  styling: {
    backgroundColor: Colors.monumental,
    position: "absolute",
    fontSize: "0.875rem",
  },
};

export default DeleteButton;
