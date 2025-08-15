import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Checkbox, Form, Icon, Input, Modal, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../../components/DataSelector";
import { FieldWrapper } from "../../../components/Forms/FormComponents";
import { EXPORT_FIELD_UI_TYPES } from "../../../utils/constants";
import {
  CUSTOM_COLUMN_TYPE,
  isMultipleField,
  parentOnlyTooltipOverlayStyle,
  parentOnlyTooltipTitle,
} from "../helpers";

const FormStyled = styled(Form)`
  padding-top: 0.5rem;
`;

const getColumnType = (formField) => {
  if (
    [EXPORT_FIELD_UI_TYPES.concatenated, EXPORT_FIELD_UI_TYPES.emptyField].includes(
      formField?.decorations?.uiType,
    )
  ) {
    return formField?.decorations?.uiType;
  }
  if (formField?.decorations?.property) return CUSTOM_COLUMN_TYPE;
  return formField?.referenceID || formField?.ID;
};

const getFieldDisplayName = (field) => field?.decorations?.name || field?.name;

const getEditFieldValues = (values) => {
  const { columnType, columnHeading, expenseProperties, delimiter, parentOnly, property } = values;
  switch (columnType) {
    case EXPORT_FIELD_UI_TYPES.concatenated: {
      return {
        name: columnHeading,
        fieldIDs: expenseProperties,
        delimiter,
      };
    }
    case CUSTOM_COLUMN_TYPE: {
      return {
        name: columnHeading,
        parentOnly,
        property,
      };
    }
    default: {
      return {
        name: columnHeading,
      };
    }
  }
};

const EditColumnModal = ({
  form,
  expenseFields,
  setColumnToEdit,
  isVisible,
  onEditFormField,
  columnToEdit,
}) => {
  const editColumn = () => {
    form.validateFields(async (err, values) => {
      if (!err) {
        const variables = {
          fieldID: columnToEdit?.ID,
          values: getEditFieldValues(values),
        };

        await onEditFormField(variables);
        setColumnToEdit(null);
        form.resetFields();
      }
    });
  };

  const getEditColumnFooter = () => [
    <Button
      key="cancel"
      id="cancel-edit-button"
      onClick={() => {
        form.resetFields();
        setColumnToEdit(null);
      }}
      type="quaternary"
    >
      Cancel
    </Button>,
    <Button key="submit" id="submit-edit-button" type="primary" onClick={editColumn}>
      Save changes
    </Button>,
  ];

  return (
    <Modal
      visible={isVisible}
      width="34.25rem"
      title={`Edit ${getFieldDisplayName(columnToEdit)} column`}
      footer={getEditColumnFooter()}
    >
      <span>Edit the properties below and click save changes to update this column.</span>

      <FormStyled
        id="edit-column-form"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <FieldWrapper>
          <Form.Field
            as={DataSelector}
            options={{
              id: "columnType",
              rules: [
                {
                  required: true,
                },
              ],
              initialValue: getColumnType(columnToEdit),
            }}
            item={{
              label: "Column type",
              form,
            }}
            element={{
              size: "large",
              actionOptions: [
                {
                  label: "Blank",
                  value: EXPORT_FIELD_UI_TYPES.emptyField,
                },
                {
                  label: "Concatenated",
                  value: EXPORT_FIELD_UI_TYPES.concatenated,
                },
                {
                  label: "Custom",
                  value: CUSTOM_COLUMN_TYPE,
                },
              ],
              children: expenseFields,
              disabled: true,
            }}
          />
        </FieldWrapper>
        {columnToEdit?.decorations?.property && (
          <FieldWrapper>
            <Form.Field
              as={Checkbox}
              options={{
                id: "parentOnly",
                valuePropName: "checked",
                initialValue: columnToEdit?.decorations?.parentOnly,
              }}
              item={{
                form,
              }}
              element={{
                children: (
                  <>
                    Parent expenses only{" "}
                    <Tooltip
                      overlayStyle={parentOnlyTooltipOverlayStyle}
                      title={parentOnlyTooltipTitle}
                      placement="topLeft"
                      getPopupContainer={(trigger) => trigger.parentElement}
                    >
                      <Icon
                        style={{ color: Colors.monumental }}
                        type="question-circle"
                        role="img"
                      />
                    </Tooltip>
                  </>
                ),
              }}
            />
          </FieldWrapper>
        )}
        <FieldWrapper>
          <Form.Field
            as={Input}
            options={{
              id: "columnHeading",
              rules: [
                {
                  required: true,
                  message: "Enter the column heading",
                },
              ],
              initialValue: getFieldDisplayName(columnToEdit),
            }}
            item={{
              label: "Column heading",
              form,
            }}
            element={{
              size: "large",
              placeholder: "Column heading",
            }}
          />
        </FieldWrapper>
        {columnToEdit?.decorations?.property && (
          <FieldWrapper>
            <Form.Field
              as={Input}
              options={{
                id: "property",
                rules: [
                  {
                    required: true,
                    message: "Enter the Mapping field/property",
                  },
                ],
                initialValue: columnToEdit?.decorations?.property,
              }}
              item={{
                label: "Mapping field/property",
                form,
              }}
              element={{
                size: "large",
                placeholder: "Mapping field/property",
              }}
            />
          </FieldWrapper>
        )}
        {columnToEdit?.decorations?.uiType === EXPORT_FIELD_UI_TYPES.concatenated && (
          <>
            <FieldWrapper>
              <Form.Field
                as={DataSelector}
                options={{
                  id: "expenseProperties",
                  rules: [
                    {
                      required: true,
                      message: "Select expense field/properties",
                    },
                  ],
                  initialValue: columnToEdit?.decorations?.fieldIDs || [],
                }}
                item={{
                  label: "Expense field/properties",
                  form,
                }}
                element={{
                  size: "large",
                  mode: "multiple",
                  placeholder: "Expense field/properties",
                  children: expenseFields.filter(({ property }) => !isMultipleField(property)),
                }}
              />
            </FieldWrapper>
            <FieldWrapper>
              <Form.Field
                as={Input}
                options={{
                  id: "delimiter",
                  initialValue: columnToEdit?.decorations?.delimiter || "",
                }}
                item={{
                  label: "Delimiter",
                  form,
                }}
                element={{
                  size: "large",
                  placeholder: "Set delimiter ex: ' - ' or '/'",
                }}
              />
            </FieldWrapper>
          </>
        )}
      </FormStyled>
    </Modal>
  );
};

EditColumnModal.propTypes = {
  form: PropTypes.object.isRequired,
  columnToEdit: PropTypes.object,
  expenseFields: PropTypes.array.isRequired,
  setColumnToEdit: PropTypes.func.isRequired,
  isVisible: PropTypes.bool.isRequired,
  onEditFormField: PropTypes.func.isRequired,
};

export default Form.create()(EditColumnModal);
