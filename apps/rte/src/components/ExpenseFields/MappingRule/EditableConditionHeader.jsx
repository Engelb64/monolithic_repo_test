import { useMemo, useState } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Cascader, Icon, Popconfirm } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import usePrevious from "../../../common/usePrevious";

const CascaderStyled = styled(Cascader)`
  &.ant-cascader-picker {
    color: ${Colors.monumental} !important;

    .ant-cascader-picker-label {
      padding-left: unset !important;
    }
  }
`;

const ConfirmationTitles = {
  change: {
    title: (
      <span>
        Are you sure you want to replace this column? <br />
        Existing column data will be lost.
      </span>
    ),
    okButtonText: "Change column",
  },
  delete: {
    title: <span>Are you sure you want to delete this column?</span>,
    okButtonText: "Delete column",
  },
};

const EditableConditionHeader = ({
  loading,
  selectedField,
  fields,
  onChange,
  showDeleteAction,
  onDelete,
  ...props
}) => {
  const changeActionOption = useMemo(
    () => ({
      name: "Change mapping field",
      property: "select-column-action",
    }),
    [],
  );

  const deleteActionOption = useMemo(
    () => ({
      name: "Delete column",
      property: "delete-column-action",
    }),
    [],
  );

  /* Confirmation popup state */
  const [isConfirmationVisible, setConfirmationVisibility] = useState(null);
  const [confirmationRole, setConfirmationRole] = useState(null);
  const prevModalVisible = usePrevious(isConfirmationVisible);
  const showChangingConfirmation = (selectedOption) => {
    setConfirmationVisibility(true);
    setConfirmationRole(selectedOption);
  };
  const showDeletingConfirmation = () => {
    setConfirmationVisibility(true);
    setConfirmationRole(deleteActionOption.property);
  };
  const hideConfirmation = () => setConfirmationVisibility(false);

  const displayRender = useMemo(() => () => selectedField?.name, [selectedField]);

  const columnFieldOptions = useMemo(() => {
    const options = [
      {
        ...changeActionOption,
        children: fields.map(({ property, name }) => ({
          property,
          name,
        })),
      },
    ];
    if (showDeleteAction) {
      options.push(deleteActionOption);
    }
    return options;
  }, [deleteActionOption, fields, changeActionOption, showDeleteAction]);

  const handleConfirm = () => {
    if (!isEmpty(confirmationRole)) {
      if (confirmationRole === deleteActionOption.property && onDelete) {
        onDelete();
      } else if (onChange) {
        onChange(confirmationRole);
      }
    }
    hideConfirmation();
  };

  const handleCancel = () => {
    hideConfirmation();
  };

  const handleSelected = (selectedOptions) => {
    const selectedItem = selectedOptions.pop();
    if (!isEmpty(selectedItem)) {
      if (selectedItem === deleteActionOption.property && onDelete) {
        // show confirmation modal for column deleting
        showDeletingConfirmation();
      } else if (selectedItem !== changeActionOption.property) {
        showChangingConfirmation(selectedItem);
      }
    }
  };

  const configmationTitle = useMemo(
    () =>
      confirmationRole === deleteActionOption.property
        ? ConfirmationTitles.delete.title
        : ConfirmationTitles.change.title,
    [confirmationRole, deleteActionOption.property],
  );

  const okButtonText = useMemo(
    () =>
      confirmationRole === deleteActionOption.property
        ? ConfirmationTitles.delete.okButtonText
        : ConfirmationTitles.change.okButtonText,
    [confirmationRole, deleteActionOption.property],
  );

  return (
    <Popconfirm
      data-testid="update-rule-column-button"
      visible={isConfirmationVisible || (prevModalVisible && loading)}
      title={configmationTitle}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
      okText={okButtonText}
      placement="topLeft"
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
      <CascaderStyled
        notFoundContent="No mapping field found"
        fieldNames={{
          label: "name",
          value: "property",
          children: "children",
        }}
        displayRender={displayRender}
        size="large"
        changeOnSelect
        options={columnFieldOptions}
        onChange={handleSelected}
        allowClear={false}
        value={[""]} // to not select any item from the list of options
        expandTrigger="click"
        placeholder=""
        {...props}
      />
    </Popconfirm>
  );
};

EditableConditionHeader.propTypes = {
  ...Cascader.propTypes,
  selectedField: PropTypes.oneOfType([
    PropTypes.shape({
      name: PropTypes.string.isRequired,
      property: PropTypes.string.isRequired,
    }),
    PropTypes.any,
  ]),
  fields: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string.isRequired,
      property: PropTypes.string.isRequired,
    }),
  ).isRequired,
  showDeleteAction: PropTypes.bool,
  onDelete: PropTypes.func,
};

EditableConditionHeader.defaultProps = {
  showDeleteAction: false,
};

export default EditableConditionHeader;
