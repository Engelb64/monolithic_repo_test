import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Icon, Popconfirm } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import usePrevious from "../../../common/usePrevious";

const DeleteButtonCircle = styled(Button)`
  &&& {
    border: none !important;
    background-color: transparent;
    color: ${Colors.placeholder_gray} !important;
  }
`;

const DeleteAction = ({ onDelete, loading }) => {
  const [visible, setVisible] = useState(false);

  const showPopconfirm = () => {
    setVisible(true);
  };

  const handleConfirm = () => {
    setVisible(false);
    onDelete();
  };

  const handleCancel = () => {
    setVisible(false);
  };

  const prevVisible = usePrevious(visible);

  return (
    <Popconfirm
      data-testid="delete-rule-item-button"
      visible={visible || (prevVisible && loading)}
      title={<span>Are you sure you want to delete this row?</span>}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
      okText="Delete row"
      placement="topRight"
      icon={<Icon type="exclamation-circle" theme="filled" style={{ color: Colors.danger_red }} />}
      okButtonProps={{
        size: "default",
        type: "danger",
        loading,
      }}
      cancelButtonProps={{
        size: "default",
      }}
    >
      <DeleteButtonCircle icon="delete" shape="circle" onClick={showPopconfirm} />
    </Popconfirm>
  );
};

DeleteAction.propTypes = {
  loading: PropTypes.bool,
  onDelete: PropTypes.func,
};

export default DeleteAction;
