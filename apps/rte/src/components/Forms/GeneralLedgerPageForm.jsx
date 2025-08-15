import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ActionsStyled, ActionsWrapper, FieldWrapper } from "./FormComponents";

const GLCodeWrapper = styled.div`
  max-width: 200px;
  width: 100%;
`;

const ErrorStyled = styled.div`
  color: ${Colors.danger_red};
  margin-top: -0.938rem;
  margin-bottom: 0.813rem;
`;

const GeneralLedgerPageForm = ({ form, actions, onSave, validationError, setValidationError }) => {
  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err && onSave) {
        onSave(values);
      }
    });
  };

  return (
    <Form onSubmit={handleSubmit}>
      <FieldWrapper>
        <GLCodeWrapper>
          <Form.Field
            as={Input}
            onChange={() => {
              setValidationError && setValidationError(null);
            }}
            options={{
              id: "code",
              rules: [
                {
                  required: true,
                  message: "Please enter a GL code.",
                },
              ],
            }}
            item={{
              label: "GL code",
              form,
            }}
            element={{
              size: "large",
              autoFocus: true,
            }}
          />
        </GLCodeWrapper>
        {validationError ? <ErrorStyled>{validationError}</ErrorStyled> : null}
        <Form.Field
          as={Input}
          options={{
            id: "name",
            rules: [
              {
                required: true,
                message: "Please enter a GL name.",
              },
            ],
          }}
          item={{
            label: "GL name",
            form,
          }}
          element={{
            size: "large",
          }}
        />
      </FieldWrapper>
      <ActionsWrapper>
        <ActionsStyled items={actions} />
      </ActionsWrapper>
    </Form>
  );
};

GeneralLedgerPageForm.propTypes = {
  form: PropTypes.object,
  actions: PropTypes.array,
  onSave: PropTypes.func,
};

export default GeneralLedgerPageForm;
