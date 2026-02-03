import { useEffect, useState } from "react";
import { find, isEmpty, isNil, map } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import { useHistory } from "react-router-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import {
  Button,
  Col,
  FooterToolbar,
  Form,
  Heading,
  Input,
  Notifier,
  Row,
  Select,
} from "@core/ui-legacy";

import { UPDATE_EXPENSE_FIELD } from "../../services/graphql/mutations";
import { GET_EXPENSE_FIELD } from "../../services/graphql/queries";
import { constructRoute, EXPENSE_FIELDS_MAPPING_CONFIGURATION } from "../../utils/routes";
import { parseIfJSON } from "../../utils/rules";
import { FieldWrapper } from "../Forms/FormComponents";
import ExpenseFieldsListItems from "./ExpenseFieldsListItems";
import MappingConfigurationModal from "./MappingConfigurationModal";

const media = generateMedia({
  medium: "62.75rem",
});

const ButtonStyled = styled(Button)`
  margin: 1.5rem 0 0.75rem;
`;

const FooterToolbarStyled = styled(FooterToolbar)`
  ${media.greaterThan("medium")`
    padding-left: 18rem;
  `};
`;

const InputStyled = styled(Input)`
  max-width: 18.75rem !important;
  width: 100%;
`;

const SelectStyled = styled(Select)`
  max-width: 18.75rem !important;
  width: 100%;
`;

const HeadingStyled = styled(Heading)`
  margin-top: 1.5rem;
`;

const { Option } = Select;
const containerId = "expense-fields-form";
const uiTypeId = "uiType";

// No endpoint for GET uiTypes
const uiTypesMap = {
  LIST_SEARCH: {
    id: "input-dropdown-list-search",
    friendlyName: "List",
  },
  INPUT_TEXT_FIELD: {
    id: "input-text-field",
    friendlyName: "Free-form text input",
  },
  // CV3-7352: enable each option only when related feature work is prioritized
  // SIMPLE_LIST: {
  //   id: 'input-dropdown-list',
  //   friendlyName: 'Simple List',
  // },
  // INPUT_TOGGLE: {
  //   id: 'input-toggle',
  //   friendlyName: 'Toggle',
  // },
  // INPUT_NUMERIC_FIELD: {
  //   id: 'input-numeric-field',
  //   friendlyName: 'Numeric value',
  // },
  // INPUT_DATE_FIELD: {
  //   id: 'input-date-field',
  //   friendlyName: 'Data/Range',
  // },
};

const ExpenseFieldsForm = ({
  form,
  onSave,
  onCancel,
  actions,
  activateAction,
  disabled,
  mode,
  expenseField,
  fieldHasChanges,
  onChangeDefaultValue,
  expenseFieldRefetch,
}) => {
  const [uiTypeOptions, setUiTypeOptions] = useState([]);
  const [uiTypeValue, setUiTypeValue] = useState({});
  const [listItems, setListItems] = useState([]);
  const [defaultValue, setDefaultValue] = useState(null);
  const [showMappingConfigurationModal, setShowMappingConfigurationModal] = useState(false);
  const history = useHistory();
  const { ID, name, description, uiType, useMultiSetMap, isDeleted } = expenseField || {};

  useEffect(() => {
    // show list of UI types for creating expense fields
    if (isNil(expenseField)) {
      const types = map(Object.values(uiTypesMap), (type) => (
        <Option key={type.id}>{type.friendlyName}</Option>
      ));
      setUiTypeOptions(types);
    }
  }, [expenseField]);

  useEffect(() => {
    // get friendly name for uiType for editing expense fields
    if (uiType) {
      const type = find(Object.values(uiTypesMap), (t) => t.id === uiType);
      setUiTypeValue(type);
    }
  }, [uiType]);

  const [updateExpenseField, { loading: loadingUpdateExpenseField }] = useMutation(
    UPDATE_EXPENSE_FIELD,
    {
      onCompleted: () => {
        setShowMappingConfigurationModal(false);
        history.push(
          constructRoute(EXPENSE_FIELDS_MAPPING_CONFIGURATION, {
            id: ID,
          }),
          { expenseField },
        );
      },
      onError: () => {
        Notifier.notification({
          type: "error",
          message: "Update expense field",
          description: "Failed to update expense field. Please try again.",
        });
      },
      refetchQueries: [
        {
          query: GET_EXPENSE_FIELD,
          variables: { id: ID },
        },
      ],
    },
  );

  const handleMappingConfigurationClick = () => {
    if (fieldHasChanges) {
      form.validateFields((err, input) => {
        input.values = isEmpty(listItems) ? undefined : listItems;
        if (!err && onSave) {
          onSave(input, false);
        }
      });
    }
    if (useMultiSetMap) {
      history.push(
        constructRoute(EXPENSE_FIELDS_MAPPING_CONFIGURATION, {
          id: ID,
        }),
        { expenseField },
      );
    } else {
      setShowMappingConfigurationModal(true);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, input) => {
      if (!form.isFieldsTouched()) {
        onCancel();
        return;
      }

      const values = isEmpty(listItems) ? undefined : listItems;
      if (!err && onSave) {
        onSave({ ...input, values });
      }
    });
  };

  const onSetDefaultValue = (value) => {
    if (expenseField) {
      onChangeDefaultValue(value);
    } else {
      setDefaultValue(value);
    }
  };

  const getUiTypeInputFields = (type) => {
    const SubTitle = (
      <HeadingStyled key="heading" as="h5">
        Field options
      </HeadingStyled>
    );

    const MappingConfigurationBtn = (
      <ButtonStyled
        id="mapping-configuration-on-btn"
        key="mapping-configuration-on-btn"
        data-testid="mapping-configuration-on-btn"
        type="quaternary"
        icon={useMultiSetMap ? "file-markdown" : undefined}
        onClick={handleMappingConfigurationClick}
        disabled={disabled}
      >
        {useMultiSetMap ? <> Edit mapping configuration &gt;</> : "Turn on mapping configuration"}
      </ButtonStyled>
    );

    const ExpenseFieldListItems = (
      <ExpenseFieldsListItems
        key="list-search-ui-type"
        expenseField={expenseField}
        defaultValue={expenseField ? parseIfJSON(expenseField.defaultValue) : defaultValue}
        onUpdateListItems={setListItems}
        onSetDefaultValue={onSetDefaultValue}
        expenseFieldRefetch={expenseFieldRefetch}
        mode={disabled ? "view" : "edit"}
      />
    );
    switch (type) {
      // in the case of edit, uiType is just for display
      case uiTypesMap.LIST_SEARCH.friendlyName:
        return [
          SubTitle,
          MappingConfigurationBtn, // show only on edit
          ExpenseFieldListItems,
        ];
      case uiTypesMap.LIST_SEARCH.id:
        return [SubTitle, ExpenseFieldListItems];
      default:
        return null;
    }
  };

  const uiTypeHasValue = form.isFieldTouched(uiTypeId) || !isNil(uiTypeValue);

  const isFieldDeactivated = isDeleted || false;
  return (
    <Form id={containerId} onSubmit={handleSubmit}>
      <FieldWrapper>
        <Form.Field
          as={InputStyled}
          options={{
            id: "name",
            rules: [
              {
                required: true,
                message: "Please add a field name",
              },
              {
                whitespace: true,
                message: "Must enter a valid name.",
              },
              {
                max: 1000,
                message: "Name cannot exceed 1000 characters.",
              },
            ],
            initialValue: name || undefined,
          }}
          item={{
            label: "Field name",
            form,
          }}
          element={{
            size: "large",
            disabled: disabled || isFieldDeactivated,
            autoFocus: true,
            placeholder: "Add a field name",
          }}
        />
      </FieldWrapper>
      <FieldWrapper>
        <Form.Field
          as={Input}
          options={{
            id: "description",
            initialValue: description || undefined,
          }}
          item={{
            label: "Description (optional)",
            form,
          }}
          element={{
            size: "large",
            disabled: disabled || isFieldDeactivated,
            placeholder: "Add a description",
          }}
        />
      </FieldWrapper>
      <FieldWrapper>
        <Form.Field
          as={SelectStyled}
          options={{
            id: uiTypeId,
            initialValue: uiTypeValue?.friendlyName || undefined,
            rules: [
              {
                required: mode === "create",
                message: "Please select a field type",
              },
            ],
          }}
          item={{
            label: "Field type",
            form,
          }}
          element={{
            size: "large",
            notFoundContent: "No field types found",
            placeholder: "Select field type",
            parentId: containerId,
            disabled: disabled || mode !== "create",
            children: uiTypeOptions,
          }}
        />
      </FieldWrapper>
      <Row>
        <Col>
          {isFieldDeactivated
            ? activateAction
            : uiTypeHasValue &&
              getUiTypeInputFields(form.getFieldValue(uiTypeId) || uiTypeValue.friendlyName)}
        </Col>
      </Row>
      <FooterToolbarStyled>{actions}</FooterToolbarStyled>
      {showMappingConfigurationModal && (
        <MappingConfigurationModal
          onClose={() => setShowMappingConfigurationModal(false)}
          onOk={() => {
            updateExpenseField({
              variables: {
                id: ID,
                input: {
                  useMultiSetMap: true,
                },
              },
            });
          }}
          loading={loadingUpdateExpenseField}
        />
      )}
    </Form>
  );
};

ExpenseFieldsForm.propTypes = {
  form: PropTypes.object,
  activateAction: PropTypes.object,
  onSave: PropTypes.func,
  onCancel: PropTypes.func,
  actions: PropTypes.array,
  disabled: PropTypes.bool,
  mode: PropTypes.oneOf(["create", "edit"]),
  fieldHasChanges: PropTypes.bool,
  expenseField: PropTypes.shape({
    ID: PropTypes.string,
    name: PropTypes.string,
    description: PropTypes.string,
    uiType: PropTypes.string,
    status: PropTypes.string,
    isDeleted: PropTypes.bool,
    defaultValue: PropTypes.string,
    values: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        name: PropTypes.string,
        ruleIDs: PropTypes.arrayOf(PropTypes.string),
      }),
    ),
    visibilityRules: PropTypes.arrayOf(
      PropTypes.shape({
        if: PropTypes.string,
        conditions: PropTypes.any,
        ID: PropTypes.string,
      }),
    ),
    useMultiSetMap: PropTypes.bool,
  }),
  onChangeDefaultValue: PropTypes.func,
  expenseFieldRefetch: PropTypes.func,
};

export default ExpenseFieldsForm;
