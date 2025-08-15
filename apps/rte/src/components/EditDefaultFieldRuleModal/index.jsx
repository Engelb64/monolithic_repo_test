import { useMemo } from "react";
import gql from "graphql-tag";
import { get } from "lodash";
import * as PropType from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Form, Modal, Notifier } from "@core/ui-legacy";

import { getSelectableActionList, getSelectedItemByValue } from "../../utils/defaultFormFieldRule";
import DataSelector from "../DataSelector";
import { FieldWrapper } from "../Forms/FormComponents";

const DataSelectorStyled = styled(DataSelector)`
  min-width: 180px;
  margin-left: 0.5rem;
`;

const FieldWrapperStyled = styled(FieldWrapper)`
  margin-top: 1rem;

  .ant-form-item {
    display: flex;
    flex-wrap: wrap;

    .ant-form-item-label {
      display: flex;
      align-items: center;
      text-align: left;
      white-space: normal;

      label {
        font-weight: bold;
        font-size: 1rem !important;
      }
    }
  }
`;

export const UPDATE_DEFAULT_STATE = gql`
  mutation updateFormFieldState($id: ID!, $createdDateTime: String!, $input: FormFieldStateInput!) {
    updateFormFieldState(id: $id, createdDateTime: $createdDateTime, input: $input) {
      ID
      createdDateTime
      fields {
        ID
        isRequired
        isVisible
      }
    }
  }
`;

const EditDefaultFieldRuleModal = ({
  form,
  formID,
  fieldID,
  property,
  createdDateTime,
  fieldName,
  initialValue,
  onComplete,
  onCancel,
}) => {
  const showErrorMsg = () => {
    Notifier.notification({
      type: "error",
      message: "Error",
      description:
        "We have encountered an issue updating default rule state, please contact Center Support at support@getcenter.com",
    });
    onCancel();
  };

  const [updateDefaultState, { loading: updatingDefaultState }] = useMutation(
    UPDATE_DEFAULT_STATE,
    {
      onCompleted: onComplete,
      onError: showErrorMsg,
    },
  );

  const saveUpdatedFromField = () => {
    form.validateFields((err, { state }) => {
      if (!err) {
        const selectedItem = getSelectedItemByValue(state);
        const req = {};

        if (selectedItem && selectedItem.properties) {
          Object.keys(selectedItem.properties).forEach((p) => {
            req[p] = get(selectedItem, ["properties", p, "value"]);
          });
        } else {
          showErrorMsg();
          return;
        }

        updateDefaultState({
          variables: {
            id: formID,
            createdDateTime,
            input: {
              ID: fieldID,
              ...req,
            },
          },
        });
      }
    });
  };

  const actionList = useMemo(() => getSelectableActionList(property), [property]);

  const renderDropdownField = () => {
    const options = {
      id: "state",
      initialValue,
    };
    return (
      <Form.Field
        as={DataSelectorStyled}
        options={options}
        item={{
          label: `By default ${fieldName} is`,
          form,
        }}
        element={{
          "data-testid": "state-values",
          size: "large",
          optionValue: "label",
          optionKey: "key",
          children: actionList,
        }}
      />
    );
  };

  return (
    <Modal
      visible
      title={`Edit default ${fieldName} field rule`}
      okText="Update"
      onOk={saveUpdatedFromField}
      okButtonProps={{
        "data-testid": "update-default-state-button",
        type: "primary",
        loading: updatingDefaultState,
      }}
      onCancel={onCancel}
      cancelButtonProps={{
        "data-testid": "update-default-state-cancel-button",
        type: "cancel",
      }}
    >
      <Form layout="inline">
        <FieldWrapperStyled>{renderDropdownField()}</FieldWrapperStyled>
      </Form>
    </Modal>
  );
};

EditDefaultFieldRuleModal.propTypes = {
  form: PropType.object,
  formID: PropType.string,
  fieldID: PropType.string,
  createdDateTime: PropType.string,
  fieldName: PropType.string,
  property: PropType.string,
  initialValue: PropType.string,
  onComplete: PropType.func,
  onCancel: PropType.func,
};

export default Form.create()(EditDefaultFieldRuleModal);
