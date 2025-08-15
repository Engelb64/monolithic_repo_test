import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Col, Form, InputNumber, Modal, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { FieldWrapper } from "../../components/Forms/FormComponents";

const ModalDescription = styled.span`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-weight: 400;
`;

const TruncateModal = ({
  form,
  expenseIdColumn,
  setExpenseIdColumn,
  isVisible,
  onEditFormField,
}) => {
  const saveTruncate = () => {
    form.validateFields(async (err, values) => {
      if (!err) {
        await onEditFormField({
          fieldID: expenseIdColumn?.ID,
          values,
        });
        setExpenseIdColumn(null);
        form.resetFields();
      }
    });
  };

  const getFooter = () => [
    <Button
      onClick={() => {
        form.resetFields();
        setExpenseIdColumn(null);
      }}
      type="quaternary"
      key="cancel-btn"
    >
      Cancel
    </Button>,
    <Button key="save-btn" type="primary" onClick={saveTruncate}>
      Save
    </Button>,
  ];

  return (
    <Modal visible={isVisible} width="34.25rem" title="Truncate Expense ID" footer={getFooter()}>
      <ModalDescription>Set a character limit to truncate the expense ID.</ModalDescription>
      <Form
        id="truncate-expenseId"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <FieldWrapper>
          <Row justify="space-between" type="flex" gutter={8}>
            <Col span={12}>
              <Form.Field
                as={InputNumber}
                options={{
                  id: "characterLimit.start",
                  rules: [
                    {
                      validator: (rule, value, done) => {
                        if (/^[0-9]*$/.test(value) || !value) {
                          return done();
                        }
                        return done("Invalid character limit");
                      },
                    },
                  ],
                  initialValue: expenseIdColumn?.decorations?.characterLimit?.start,
                }}
                item={{
                  label: "Start",
                  form,
                }}
                element={{
                  size: "large",
                  autoFocus: true,
                  placeholder: "Start",
                  min: 0,
                }}
              />
            </Col>
            <Col span={12}>
              <Form.Field
                as={InputNumber}
                options={{
                  id: "characterLimit.end",
                  rules: [
                    {
                      validator: (rule, value, done) => {
                        if (/^[0-9]*$/.test(value) || !value) {
                          return done();
                        }
                        return done("Invalid character limit");
                      },
                    },
                  ],
                  initialValue: expenseIdColumn?.decorations?.characterLimit?.end,
                }}
                item={{
                  label: "End",
                  form,
                }}
                element={{
                  size: "large",
                  autoFocus: false,
                  placeholder: "End",
                  min: 0,
                }}
              />
            </Col>
          </Row>
        </FieldWrapper>
      </Form>
    </Modal>
  );
};

TruncateModal.propTypes = {
  form: PropTypes.object.isRequired,
  setExpenseIdColumn: PropTypes.func.isRequired,
  expenseIdColumn: PropTypes.object,
  isVisible: PropTypes.bool.isRequired,
  onEditFormField: PropTypes.func.isRequired,
};

export default Form.create()(TruncateModal);
