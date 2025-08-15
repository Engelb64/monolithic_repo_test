import PropTypes from "prop-types";

import { Button, Form, Input, Modal } from "@core/ui-legacy";

import { FieldWrapper } from "../../components/Forms/FormComponents";
import { columnLettersRegex, columnLettersToNumber } from "./helpers";

const MoveToModal = ({
  form,
  setModalMoveToIsVisible,
  modalMoveToIsVisible,
  saveFieldOrder,
  selectedItemsIds,
  expenseFieldsList = [],
}) => {
  const moveActionClick = () => {
    const newExpenseFieldsList = expenseFieldsList.filter(
      (field) => !selectedItemsIds.includes(field.ID),
    );
    newExpenseFieldsList.splice(
      columnLettersToNumber(form.getFieldValue("columnLetter")) - 1,
      0,
      ...selectedItemsIds.map((ID) => ({
        ID,
      })),
    );
    saveFieldOrder(newExpenseFieldsList);
    form.setFieldsValue({
      columnLetter: "",
    });
    setModalMoveToIsVisible(false);
  };

  const GetMoveToFooter = () => (
    <>
      <Button
        onClick={() => {
          form.setFieldsValue({
            columnLetter: "",
          });
          setModalMoveToIsVisible(false);
        }}
        type="quaternary"
      >
        Cancel
      </Button>
      <Button
        type="primary"
        disabled={
          !form.getFieldValue("columnLetter") ||
          !columnLettersRegex.test(form.getFieldValue("columnLetter"))
        }
        onClick={() => moveActionClick()}
      >
        Move
      </Button>
    </>
  );

  return (
    <Modal
      visible={modalMoveToIsVisible}
      width="640px"
      title="Move selected fields to..."
      footer={<GetMoveToFooter />}
    >
      Enter the letter of the column you would like to move the selected fields to
      <Form
        id="move-to-form"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <FieldWrapper>
          <Form.Field
            as={Input}
            options={{
              id: "columnLetter",
              rules: [
                {
                  validator: (_, value) => value.length && columnLettersRegex.test(value),
                  message: "Field must contain only two latin letters",
                },
              ],
              onChange: (event) => (event.target.value = event.target.value.trim()),
            }}
            item={{
              label: "Column letter",
              form,
            }}
            element={{
              size: "large",
              autoFocus: true,
              placeholder: "Column letter",
            }}
          />
        </FieldWrapper>
      </Form>
    </Modal>
  );
};

MoveToModal.propTypes = {
  form: PropTypes.object.isRequired,
  setModalMoveToIsVisible: PropTypes.func.isRequired,
  modalMoveToIsVisible: PropTypes.bool.isRequired,
  saveFieldOrder: PropTypes.func.isRequired,
  selectedItemsIds: PropTypes.array,
  expenseFieldsList: PropTypes.array,
};

export default Form.create()(MoveToModal);
