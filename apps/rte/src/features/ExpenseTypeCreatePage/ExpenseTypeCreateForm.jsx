import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Actions, Button, Form, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { GET_EXPENSE_TYPE_FIELD_VALUES } from "../../common/useExpenseTypes";
import { ADD_EXPENSE_FIELD_VALUE } from "../../common/useFieldListValues";
import DataSelector from "../../components/DataSelector";
import { GET_EXPENSE_FIELD_VALUES as GET_ACTIVE_EXPENSE_FIELD_VALUES } from "../../services/graphql/queries";

const ActionsWrapper = styled.div`
  ${media.lessThan("medium")`
    position: fixed;
    bottom: 0;
    right: 0;
    background: ${Colors.white};
    padding: 1.5rem 3%;
    border-top: 1px solid ${Colors.lunar_gray};
    width: 100%;
  `};
`;

const ActionsStyled = styled(Actions)`
  ${media.lessThan("medium")`
    position: relative;
    float: right;
  `};
`;

const FieldWrapper = styled.div`
  max-width: 31.25rem;
  width: 100%;
`;

const ErrorStyled = styled.div`
  color: ${Colors.danger_red};
  margin-top: -15px;
  margin-bottom: 13px;
`;

const ExpenseTypeCreateForm = ({
  form,
  glCodes,
  onSaveComplete,
  onSaveError,
  onCancel,
  expenseTypeID,
}) => {
  const [createExpenseType, { loading }] = useMutation(ADD_EXPENSE_FIELD_VALUE, {
    onCompleted: (result) => {
      const { addExpenseFieldValue: { notAppliedChanges = [] } = {} } = result;
      const nameAlreadyExists =
        notAppliedChanges[0]?.reason?.includes("Item with name") &&
        notAppliedChanges[0]?.reason?.includes("already exists");

      if (nameAlreadyExists) {
        setValidationError("Item with such name already exists");
      } else if (onSaveComplete) onSaveComplete();
    },
    onError: () => {
      if (onSaveError) onSaveError();
    },
  });

  const [validationError, setValidationError] = useState(null);

  const handleCreateExpenseType = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        const mutationParams = {
          variables: { fieldID: expenseTypeID, input: values },
          update: (proxy, { data }) => {
            try {
              const newExpenseType = data?.addExpenseFieldValue?.appliedChanges[0];
              const gl = glCodes.find((glCode) => glCode.ID === newExpenseType.glCodeID);
              newExpenseType.glCode = gl;
              const cacheForUpdate = [
                {
                  query: GET_EXPENSE_TYPE_FIELD_VALUES,
                  variables: { showDeleted: true, fieldID: expenseTypeID },
                },
                {
                  query: GET_ACTIVE_EXPENSE_FIELD_VALUES,
                  variables: { showHidden: true, fieldID: expenseTypeID },
                },
              ];
              cacheForUpdate.forEach(({ query, variables }) => {
                const cache = proxy.readQuery({
                  query,
                  variables,
                });
                if (cache?.expenseFieldValues?.items) {
                  cache.expenseFieldValues.items.push(newExpenseType);
                  proxy.writeQuery({
                    query,
                    variables,
                    data: { ...cache },
                  });
                }
              });
            } catch {
              console.warn("Failed to update Apollo cache on create expense type");
            }
          },
        };
        await createExpenseType(mutationParams);
      }
    });
  };

  const handleCancel = () => {
    if (onCancel) onCancel();
  };

  const getActions = () => [
    <Button
      id="cancel-btn"
      data-testid="cancel-btn"
      key="cancel-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
      role="button"
      aria-label="Cancel expense type creation"
    >
      Cancel
    </Button>,
    <Button
      id="create-new-expense-type-btn"
      data-testid="create-new-expense-type-btn"
      key="create-new-expense-type-btn"
      type="primary"
      size="large"
      loading={loading}
      htmlType="submit"
      role="button"
      aria-label="Save expense type"
    >
      Save
    </Button>,
  ];

  return (
    <Form onSubmit={handleCreateExpenseType}>
      <FieldWrapper>
        <Form.Field
          as={Input}
          onChange={() => {
            setValidationError(null);
          }}
          options={{
            id: "name",
            rules: [
              {
                required: true,
                message: "Please enter expense type name.",
              },
            ],
          }}
          item={{
            label: "Expense type name",
            form,
          }}
          element={{
            size: "large",
            autoFocus: true,
            role: "textbox",
            "aria-required": "true",
          }}
        />
      </FieldWrapper>
      {validationError ? <ErrorStyled>{validationError}</ErrorStyled> : null}
      <FieldWrapper>
        <Form.Field
          as={DataSelector}
          options={{
            id: "glCodeID",
          }}
          item={{
            label: "GL account",
            form,
          }}
          element={{
            size: "large",
            notFoundContent: "No GL accounts found",
            optionValue: "glAccount",
            children: glCodes,
            role: "combobox",
            "aria-label": "Select GL account",
          }}
        />
      </FieldWrapper>
      <ActionsWrapper>
        <ActionsStyled items={getActions()} />
      </ActionsWrapper>
    </Form>
  );
};

ExpenseTypeCreateForm.propTypes = {
  form: PropTypes.object,
  glCodes: PropTypes.array,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
  expenseTypeID: PropTypes.string,
};

export default Form.create({})(ExpenseTypeCreateForm);
