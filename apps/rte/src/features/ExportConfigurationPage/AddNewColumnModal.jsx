/* eslint-disable react/jsx-no-useless-fragment */
/* eslint-disable unicorn/consistent-function-scoping */
import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import {
  Button,
  Checkbox,
  Form,
  Heading,
  Icon,
  Input,
  InputNumber,
  Modal,
  Radio,
  Tooltip,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../components/DataSelector";
import { FieldWrapper } from "../../components/Forms/FormComponents";
import { EXPORT_FIELD_UI_TYPES } from "../../utils/constants";
import {
  APPROVER_CHILD_FIELDS,
  APPROVERS_COLUMN_TYPE,
  ATTENDEE_CHILD_FIELDS,
  ATTENDEES_COLUMN_TYPE,
  COLUMN_TYPE_TO_NAME_PROPERTY,
  columnLettersToNumber,
  CUSTOM_COLUMN_TYPE,
  fieldsWithMultipleColumns,
  isMultipleField,
  parentOnlyTooltipOverlayStyle,
  parentOnlyTooltipTitle,
} from "./helpers";

const FormStyled = styled(Form)`
  .ant-form-explain {
    font-size: 0.8rem;
  }
`;

const RadioGroup = styled(Radio.Group)`
  .ant-radio-wrapper:last-child {
    padding-bottom: 0 !important;
  }
`;

const CheckboxGroupWrapper = styled(FieldWrapper)`
  .ant-form-item:not(:last-child) {
    margin-bottom: 0 !important;
  }
`;

const HeadingStyled = styled(Heading)`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-weight: 400;
`;

const LOCATION_OPTIONS = {
  sendToTop: "sendToTop",
  sendToBottom: "sendToBottom",
  moveTo: "moveTo",
};

const CHILD_FIELD_OPTIONS = {
  separateColumns: "separateColumns",
  concatenated: "concatenated",
};

const RadioStyled = styled(Radio)`
  display: block !important;
  padding-bottom: 0.5rem;

  i {
    display: inline !important;
    text-align: left !important;
    font-size: 0.875rem !important;
    margin-left: 0.563rem !important;
  }

  .ant-tooltip-inner {
    min-width: 18.75rem !important;
    font-size: 0.75rem !important;
  }
`;

const FormText = styled.p`
  padding-bottom: 0.5rem;
  margin: 0;
`;

const ErrorMessage = styled.div`
  color: #d93025;
  font-size: 0.875rem;
  margin-top: 0.25rem;
`;

const columnHeadingLookup = { Attendees: "Attendee", Approvers: "Approver" };

const getNewFieldValues = (values) => {
  const { columnType, columnHeading, expenseProperties, delimiter, parentOnly, property } = values;
  switch (columnType) {
    case EXPORT_FIELD_UI_TYPES.concatenated: {
      return {
        decorations: {
          name: columnHeading,
          uiType: columnType,
          fieldIDs: expenseProperties,
          delimiter,
        },
      };
    }
    case EXPORT_FIELD_UI_TYPES.emptyField: {
      return {
        decorations: {
          name: columnHeading,
          uiType: columnType,
        },
      };
    }
    case CUSTOM_COLUMN_TYPE: {
      return {
        decorations: {
          name: columnHeading,
          property,
          parentOnly,
        },
      };
    }
    default: {
      return {
        referenceID: columnType,
        decorations: {
          name: columnHeading,
        },
      };
    }
  }
};

const getNewFieldPosition = (values) => {
  const { location, moveToLocation } = values;
  switch (location) {
    case LOCATION_OPTIONS.sendToTop:
      return 0;
    case LOCATION_OPTIONS.moveTo:
      return columnLettersToNumber(moveToLocation) - 1;
    default:
      return null;
  }
};

const getValuesForMultipleFields = (columnTypePropertyName, values, index) => {
  const {
    columnType,
    childFieldOptions,
    columnHeading,
    approvalAction,
    approvalDate,
    businessRelationship,
  } = values;
  const fields = [];
  const createField = (name, properties) => ({
    referenceID: columnType,
    decorations: {
      name,
      subfield: {
        index,
        properties,
      },
    },
  });
  switch (childFieldOptions) {
    case CHILD_FIELD_OPTIONS.separateColumns: {
      const nameField = createField(`${columnHeading} Name ${index + 1}`, [
        COLUMN_TYPE_TO_NAME_PROPERTY[columnTypePropertyName],
      ]);
      fields.push(nameField);
      if (approvalAction) {
        const actionField = createField(`${columnHeading} Action ${index + 1}`, ["status"]);
        fields.push(actionField);
      }
      if (approvalDate) {
        const dateField = createField(`${columnHeading} Date ${index + 1}`, ["dateTime"]);
        fields.push(dateField);
      }
      if (businessRelationship) {
        const relationshipField = createField(
          `${columnHeading} Business Relationship ${index + 1}`,
          ["relationship"],
        );
        fields.push(relationshipField);
      }
      break;
    }
    case CHILD_FIELD_OPTIONS.concatenated: {
      let name = `${columnHeading} Name ${index + 1}`;
      const properties = [COLUMN_TYPE_TO_NAME_PROPERTY[columnTypePropertyName]];

      if (approvalAction) {
        name += ` / Action ${index + 1}`;
        properties.push("status");
      }

      if (approvalDate) {
        name += ` / ${columnHeading} Date ${index + 1}`;
        properties.push("dateTime");
      }

      if (businessRelationship) {
        name += ` / Business Relationship ${index + 1}`;
        properties.push("relationship");
      }

      const field = createField(name, properties);
      fields.push(field);
      break;
    }
    default:
      break;
  }
  return fields;
};

const getColumnDescriptionText = (column) => {
  switch (column) {
    case "File Posting Date": {
      return "This will add a field to the Export Dialog in the Expense Hub allowing the FM to enter the File Posting Date every time an export is triggered";
    }
    default: {
      return "";
    }
  }
};

const AddNewColumnModal = ({
  form,
  expenseFieldsList,
  setModalAddNewColumnIsVisible,
  modalAddNewColumnIsVisible,
  handleAddingFieldToForm,
  handleAddingFieldsToForm,
}) => {
  const [columnHeading, setColumnHeading] = useState("");
  const [columnTypePropertyName, setColumnTypePropertyName] = useState("");
  const [columnDescription, setColumnDescription] = useState("");
  const [columnTypeError, setColumnTypeError] = useState("");

  const createColumn = () => {
    form.validateFields(async (err, values) => {
      if (!err) {
        const newPosition = getNewFieldPosition(values);

        if (isMultipleField(columnTypePropertyName)) {
          const { fieldsCount } = values;
          const newFieldsToCreate = [];
          for (let i = 0; i < fieldsCount; i++) {
            const variables = getValuesForMultipleFields(columnTypePropertyName, values, i);
            newFieldsToCreate.push(...variables);
          }
          await handleAddingFieldsToForm({
            newFields: newFieldsToCreate,
            fieldPosition: newPosition,
          });
        } else {
          const variables = getNewFieldValues(values);

          await handleAddingFieldToForm(variables, newPosition);
        }

        setModalAddNewColumnIsVisible(false);
        form.resetFields();
        setColumnHeading("");
        setColumnTypePropertyName("");
        setColumnDescription("");
      }
    });
  };

  const renderConcatenatedFields = () => (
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
          }}
          item={{
            label: "Expense field/properties",
            form,
          }}
          element={{
            size: "large",
            mode: "multiple",
            placeholder: "Expense field/properties",
            "aria-label": "Expense field/properties",
            "aria-required": "true",
            "aria-describedby": "expense-properties-help",
            children: expenseFieldsList.filter(
              ({ property }) => !fieldsWithMultipleColumns.includes(property),
            ),
          }}
        />
        <span id="expense-properties-help" className="sr-only">
          Select multiple expense fields or properties to concatenate into a single column
        </span>
      </FieldWrapper>
      <FieldWrapper>
        <Form.Field
          as={Input}
          options={{
            id: "delimiter",
          }}
          item={{
            label: "Delimiter",
            form,
          }}
          element={{
            size: "large",
            placeholder: "Set delimiter ex: ' - ' or '/'",
            "aria-label": "Delimiter between concatenated fields",
            "aria-describedby": "delimiter-help",
          }}
        />
        <span id="delimiter-help" className="sr-only">
          Enter a character or string to separate concatenated values
        </span>
      </FieldWrapper>
    </>
  );

  const renderLocationFields = () => (
    <>
      <FieldWrapper>
        <HeadingStyled as="h6" id="location-heading">
          Location
        </HeadingStyled>
        <Form.Field
          as={RadioGroup}
          options={{
            id: "location",
            initialValue: LOCATION_OPTIONS.sendToTop,
          }}
          item={{
            form,
          }}
          element={{
            "aria-labelledby": "location-heading",
            children: (
              <>
                <RadioStyled
                  value={LOCATION_OPTIONS.moveTo}
                  aria-label="Move column to specific position"
                >
                  Move to
                </RadioStyled>
                <RadioStyled
                  value={LOCATION_OPTIONS.sendToBottom}
                  aria-label="Send column to bottom of list"
                >
                  Send to bottom
                </RadioStyled>
                <RadioStyled
                  value={LOCATION_OPTIONS.sendToTop}
                  aria-label="Send column to top of list"
                >
                  Send to top
                </RadioStyled>
              </>
            ),
          }}
        />
      </FieldWrapper>
      {form.getFieldValue("location") === "moveTo" && (
        <FieldWrapper>
          <Form.Field
            as={Input}
            options={{
              id: "moveToLocation",
              rules: [
                {
                  validator: (rule, value, done) => {
                    if (/^[A-Za-z]{1,2}$/.test(value)) {
                      return done();
                    }

                    return done("Invalid column letter");
                  },
                },
              ],
            }}
            item={{
              label: "Move to location",
              form,
            }}
            element={{
              size: "large",
              placeholder: "AA",
              "aria-label": "Column letter position (e.g., AA)",
              "aria-describedby": "move-to-location-help",
              "aria-invalid": form.getFieldError("moveToLocation") ? "true" : "false",
            }}
          />
          <span id="move-to-location-help" className="sr-only">
            Enter one or two letters representing the column position, like A or AA
          </span>
        </FieldWrapper>
      )}
    </>
  );

  const renderChildFieldOptions = () => {
    const isChildFieldIncluded =
      form.getFieldValue(ATTENDEE_CHILD_FIELDS.businessRelationship) ||
      form.getFieldValue(APPROVER_CHILD_FIELDS.approvalAction) ||
      form.getFieldValue(APPROVER_CHILD_FIELDS.approvalDate) ||
      false;
    return (
      <FieldWrapper>
        <HeadingStyled as="h6" id="child-field-options-heading">
          Child Field Options
        </HeadingStyled>
        <Form.Field
          as={RadioGroup}
          options={{
            id: "childFieldOptions",
            initialValue: CHILD_FIELD_OPTIONS.separateColumns,
          }}
          item={{
            form,
          }}
          element={{
            "aria-labelledby": "child-field-options-heading",
            "aria-describedby": "child-field-options-help",
            children: (
              <>
                <RadioStyled
                  value={CHILD_FIELD_OPTIONS.separateColumns}
                  disabled={!isChildFieldIncluded}
                  aria-label="Create separate columns for each child field"
                >
                  Separate columns
                </RadioStyled>
                <RadioStyled
                  value={CHILD_FIELD_OPTIONS.concatenated}
                  disabled={!isChildFieldIncluded}
                  aria-label="Concatenate child fields into a single column"
                >
                  Concatenated
                </RadioStyled>
              </>
            ),
          }}
        />
        <span id="child-field-options-help" className="sr-only">
          Choose whether to display child fields in separate columns or concatenated into one column
        </span>
      </FieldWrapper>
    );
  };

  const getFieldsCountLabel = (name) => {
    switch (name) {
      case APPROVERS_COLUMN_TYPE:
        return "# of approvers";
      case ATTENDEES_COLUMN_TYPE:
        return "# of attendees";
      default:
        return "# of selected fields";
    }
  };

  const getChildFieldList = (name) => {
    switch (name) {
      case APPROVERS_COLUMN_TYPE:
        return (
          <>
            <Form.Field
              as={Checkbox}
              options={{
                id: APPROVER_CHILD_FIELDS.approvalAction,
                valuePropName: "checked",
                initialValue: false,
              }}
              item={{
                form,
              }}
              element={{
                children: "Approval action",
                "aria-label": "Include approval action field",
              }}
            />
            <Form.Field
              as={Checkbox}
              options={{
                id: APPROVER_CHILD_FIELDS.approvalDate,
                valuePropName: "checked",
                initialValue: false,
              }}
              item={{
                form,
              }}
              element={{
                children: "Approval date",
                "aria-label": "Include approval date field",
              }}
            />
          </>
        );
      case ATTENDEES_COLUMN_TYPE:
        return (
          <Form.Field
            as={Checkbox}
            options={{
              id: ATTENDEE_CHILD_FIELDS.businessRelationship,
              valuePropName: "checked",
              initialValue: false,
            }}
            item={{
              form,
            }}
            element={{
              children: "Business relationship",
              "aria-label": "Include business relationship field",
            }}
          />
        );
      default:
        return <></>;
    }
  };

  const renderMultipleSection = () => (
    <>
      <FieldWrapper>
        <Form.Field
          as={InputNumber}
          options={{
            id: "fieldsCount",
            rules: [
              {
                required: true,
                // eslint-disable-next-line consistent-return
                validator: (rule, value, done) => {
                  if (Number.isNaN(+value) || +value < 1 || +value > 99) {
                    return done("Enter a number between 1 and 99");
                  }
                  done();
                },
              },
            ],
            initialValue: 1,
          }}
          item={{
            label: getFieldsCountLabel(columnTypePropertyName),
            form,
          }}
          element={{
            controls: true,
            max: 99,
            min: 1,
            size: "large",
            placeholder: getFieldsCountLabel(columnTypePropertyName),
            "aria-label": getFieldsCountLabel(columnTypePropertyName),
            "aria-describedby": "fields-count-help",
            "aria-invalid": form.getFieldError("fieldsCount") ? "true" : "false",
          }}
        />
        <span id="fields-count-help" className="sr-only">
          Enter the number of columns to create for this field type, between 1 and 99
        </span>
      </FieldWrapper>
      <CheckboxGroupWrapper>
        <HeadingStyled as="h6" id="include-child-fields-heading">
          Include Child Fields
        </HeadingStyled>
        <div role="group" aria-labelledby="include-child-fields-heading">
          {getChildFieldList(columnTypePropertyName)}
        </div>
      </CheckboxGroupWrapper>
      {renderChildFieldOptions()}
    </>
  );

  const getAddNewColumnFooter = () => [
    <Button
      key="cancel"
      onClick={() => {
        form.resetFields();
        setColumnHeading("");
        setColumnTypePropertyName("");
        setModalAddNewColumnIsVisible(false);
        setColumnDescription("");
      }}
      type="quaternary"
      aria-label="Cancel adding new column"
    >
      Cancel
    </Button>,
    <Button
      key="submit"
      id="create-column-button"
      type="primary"
      onClick={createColumn}
      aria-label="Create new column"
    >
      Create column
    </Button>,
  ];

  return (
    <Modal
      visible={modalAddNewColumnIsVisible}
      width="34.25rem"
      title="Add new column"
      footer={getAddNewColumnFooter()}
      aria-labelledby="modal-title"
      role="dialog"
    >
      <h2 id="modal-title" className="sr-only">
        Add new column
      </h2>
      <FormText id="modal-description">
        Select an existing expense field or property to add to the CSV export. You can also create
        blank, concatenated or custom fields.
      </FormText>

      <FormStyled
        id="add-new-column-form"
        onSubmit={(e) => {
          e.preventDefault();
        }}
        role="form"
        aria-labelledby="modal-title"
        aria-describedby="modal-description"
      >
        <FieldWrapper>
          <Form.Field
            as={DataSelector}
            options={{
              id: "columnType",
              rules: [
                {
                  required: true,
                  message: "Column type is required. Please select a type from the list.",
                  validator: (_, value, callback) => {
                    if (value) {
                      setColumnTypeError("");
                      callback();
                    } else {
                      setColumnTypeError(
                        "Column type is required. Please select a type from the list.",
                      );
                      callback("Column type is required");
                    }
                  },
                },
              ],
            }}
            item={{
              label: "Column type",
              form,
              help: columnDescription,
            }}
            element={{
              size: "large",
              autoFocus: true,
              placeholder: "Column type",
              children: expenseFieldsList,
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
              onChange: (fieldID) => {
                const field = expenseFieldsList.find((i) => i.ID === fieldID);
                setColumnHeading(columnHeadingLookup[field?.name] ?? field?.name);
                setColumnTypePropertyName(field?.property);
                setColumnDescription(getColumnDescriptionText(field?.property ?? field?.name));
                setColumnTypeError("");
                form.setFields({
                  columnType: {
                    value: fieldID,
                    errors: null,
                  },
                });
              },
              "aria-label": "Column type",
              "aria-required": "true",
              "aria-invalid": !!columnTypeError,
              "aria-describedby": columnTypeError ? "columnType-error" : "columnType-help",
            }}
          />
          <span id="columnType-help" className="sr-only">
            Select a field from the list or choose Blank, Concatenated, or Custom for special column
            types
          </span>
          {columnTypeError && (
            <ErrorMessage id="columnType-error" role="alert" aria-live="polite">
              {columnTypeError}
            </ErrorMessage>
          )}
        </FieldWrapper>
        {form.getFieldValue("columnType") === CUSTOM_COLUMN_TYPE && (
          <FieldWrapper>
            <Form.Field
              as={Checkbox}
              options={{
                id: "parentOnly",
                valuePropName: "checked",
                initialValue: false,
              }}
              item={{
                form,
              }}
              element={{
                "aria-label":
                  "Parent expenses only - Include only parent expense items, excluding child items",
                "aria-describedby": "parent-only-tooltip",
                children: (
                  <>
                    Parent expenses only{" "}
                    <Tooltip
                      overlayStyle={parentOnlyTooltipOverlayStyle}
                      title={parentOnlyTooltipTitle}
                      placement="topLeft"
                      getPopupContainer={(trigger) => trigger.parentElement}
                      id="parent-only-tooltip"
                    >
                      <Icon
                        style={{ color: Colors.monumental }}
                        type="question-circle"
                        role="img"
                        aria-label="More information about parent expenses only"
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
                  required: form.getFieldValue("columnType") !== EXPORT_FIELD_UI_TYPES.emptyField,
                  message: "Enter the column heading",
                },
              ],
              initialValue: columnHeading,
            }}
            item={{
              label: "Column heading",
              form,
            }}
            element={{
              size: "large",
              placeholder: "Column heading",
              "aria-label": "Column heading",
            }}
          />
          <span id="column-heading-help" className="sr-only">
            Enter the heading that will appear for this column in the export
          </span>
        </FieldWrapper>
        {form.getFieldValue("columnType") === EXPORT_FIELD_UI_TYPES.concatenated &&
          renderConcatenatedFields()}
        {form.getFieldValue("columnType") === CUSTOM_COLUMN_TYPE && (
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
              }}
              item={{
                label: "Mapping field/property",
                form,
              }}
              element={{
                size: "large",
                placeholder: "Mapping field/property",
                "aria-label": "Mapping field/property",
                "aria-required": "true",
                "aria-describedby": "mapping-property-help",
                "aria-invalid": form.getFieldError("property") ? "true" : "false",
              }}
            />
            <span id="mapping-property-help" className="sr-only">
              Enter the technical property name for custom field mapping
            </span>
          </FieldWrapper>
        )}
        {isMultipleField(columnTypePropertyName) && renderMultipleSection()}
        {renderLocationFields()}
      </FormStyled>
    </Modal>
  );
};

AddNewColumnModal.propTypes = {
  form: PropTypes.object.isRequired,
  expenseFieldsList: PropTypes.array.isRequired,
  setModalAddNewColumnIsVisible: PropTypes.func.isRequired,
  modalAddNewColumnIsVisible: PropTypes.bool.isRequired,
  handleAddingFieldToForm: PropTypes.func.isRequired,
  handleAddingFieldsToForm: PropTypes.func.isRequired,
};

export default Form.create()(AddNewColumnModal);
