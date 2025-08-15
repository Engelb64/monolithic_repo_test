import _get from "lodash/get";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Actions, Button, Form, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import {
  GET_EXPENSE_TYPE_FIELD_VALUES as GET_EXPENSE_TYPES,
  UPDATE_EXPENSE_TYPE,
} from "../../common/useExpenseTypes";
import { REACTIVATE_LIST_ITEMS as REACTIVATE_EXPENSE_TYPE } from "../../common/useFieldListValues";
import DataSelector from "../../components/DataSelector";
import { GET_EXPENSE_FIELD_VALUES as GET_ACTIVE_EXPENSE_TYPES } from "../../services/graphql/queries";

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

const WrapToggleButton = styled.div`
  margin: 1rem 0 2rem;
`;

const ExpenseTypeEditForm = ({
  form,
  expenseType,
  glCodes,
  onSaveComplete,
  onSaveError,
  onCancel,
  onDeactivate,
  onReactivateComplete,
  onReactivateError,
  expenseTypeFieldID,
}) => {
  const [updateExpenseType, { loading }] = useMutation(UPDATE_EXPENSE_TYPE);
  const [reactivateExpenseType, { loading: reactivateExpenseTypeLoading }] =
    useMutation(REACTIVATE_EXPENSE_TYPE);

  const handleEditExpenseType = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err) {
        values.glCodeID = values.glCodeID ?? null;
        const mutationParams = {
          variables: {
            fieldID: expenseTypeFieldID,
            input: { ...values, ID: expenseType?.ID, isDeleted: false },
            listItemID: expenseType?.ID,
          },
        };
        updateExpenseType(mutationParams)
          .then(() => {
            if (onSaveComplete) onSaveComplete();
          })
          .catch(() => {
            if (onSaveError) onSaveError();
          });
      }
    });
  };

  const handleCancel = () => {
    if (onCancel) onCancel();
  };

  const handleReactivate = () => {
    const mutationParams = {
      variables: {
        fieldID: expenseTypeFieldID,
        listItemIDs: [expenseType?.ID],
      },
      update: async (proxy, { data: { reactivateExpenseFieldValues } }) => {
        try {
          let cache = proxy.readQuery({
            query: GET_EXPENSE_TYPES,
            variables: { fieldID: expenseTypeFieldID, showDeleted: true },
          });
          const reactivatedETs = cache?.expenseFieldValues?.items?.filter(
            (et) => !et.isDeleted || et.ID === reactivateExpenseFieldValues[0].ID,
          );

          cache = proxy.readQuery({
            query: GET_ACTIVE_EXPENSE_TYPES,
            variables: { fieldID: expenseTypeFieldID, showHidden: true },
          });
          if (!cache?.expenseFieldValues?.items) return;
          cache.expenseFieldValues.items = [...reactivatedETs];

          proxy.writeQuery({
            query: GET_ACTIVE_EXPENSE_TYPES,
            variables: { fieldID: expenseTypeFieldID, showHidden: true },
            data: { ...cache },
          });
        } catch {
          console.warn("Failed to update Apollo cache on expense type reactivate");
        }
      },
    };
    reactivateExpenseType(mutationParams)
      .then(() => {
        if (onReactivateComplete) onReactivateComplete();
      })
      .catch(() => {
        if (onReactivateError) onReactivateError();
      });
  };

  const getActions = () => [
    <Button
      id="cancel-btn"
      data-testid="cancel-btn"
      key="cancel-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
    >
      Cancel
    </Button>,
    <Button
      id="update-expense-type-btn"
      data-testid="update-expense-type-btn"
      key="update-expense-type-btn"
      type="primary"
      size="large"
      loading={loading || reactivateExpenseTypeLoading}
      htmlType="submit"
    >
      Save
    </Button>,
  ];

  const getToggleDeleteButton = () => {
    if (expenseType?.isDeleted) {
      return (
        <>
          <p>This expense type is currently deactivated.</p>
          <Button
            id="reactivate-btn"
            data-testid="reactivate-btn"
            type="primary"
            size="large"
            loading={loading || reactivateExpenseTypeLoading}
            onClick={handleReactivate}
          >
            Reactivate
          </Button>
        </>
      );
    }
    return (
      <Button
        id="deactivate-expense-type-btn"
        data-testid="deactivate-expense-type-btn"
        type="danger"
        ghost
        size="large"
        onClick={onDeactivate}
      >
        Deactivate expense type
      </Button>
    );
  };

  return (
    <Form
      onSubmit={handleEditExpenseType}
      className={`${expenseType?.isDeleted ? "disabled" : ""}`}
    >
      <FieldWrapper>
        <Form.Field
          as={Input}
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
            disabled: expenseType?.isDeleted,
          }}
        />
      </FieldWrapper>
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
            allowClear: true,
            disabled: expenseType?.isDeleted,
            children: glCodes,
          }}
        />
      </FieldWrapper>
      <WrapToggleButton>{getToggleDeleteButton()}</WrapToggleButton>
      {!expenseType?.isDeleted && form.isFieldsTouched() && (
        <ActionsWrapper>
          <ActionsStyled items={getActions()} />
        </ActionsWrapper>
      )}
    </Form>
  );
};

ExpenseTypeEditForm.propTypes = {
  form: PropTypes.object,
  expenseType: PropTypes.object,
  glCodes: PropTypes.array,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
  onDeactivate: PropTypes.func,
  onReactivateComplete: PropTypes.func,
  onReactivateError: PropTypes.func,
  expenseTypeFieldID: PropTypes.string,
};

export default Form.create({
  mapPropsToFields: (props) => {
    const formData = {};
    const { expenseType } = props;
    const name = _get(expenseType, "name", null);
    const glCodeID = _get(expenseType, "glCodeID", null);

    formData.name = Form.createFormField({ value: name });
    formData.glCodeID = Form.createFormField({ value: glCodeID });
    return formData;
  },
})(ExpenseTypeEditForm);
