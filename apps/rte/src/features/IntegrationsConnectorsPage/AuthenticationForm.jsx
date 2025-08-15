import { Fragment } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Input, InputPassword, Spin } from "@core/ui-legacy";

export const verificationPrefix = "verify-";

const typeMap = {
  textbox: Input,
  password: InputPassword,
};

const FieldLabel = styled.span`
  text-transform: capitalize;
`;

const AuthenticationForm = ({ form, data, loading }) => {
  const fields = get(data, "fields", []);
  const renderField = (
    label,
    maxLength,
    minLength,
    propertyName,
    required,
    type,
    isVerification,
  ) => {
    let finalLabel = label;
    let finalProperyName = propertyName;

    if (isVerification) {
      finalLabel = `Verify ${label}`;
      finalProperyName = `${verificationPrefix}${propertyName}`;
    }

    return (
      <Form.Field
        as={typeMap[type]}
        item={{
          label: <FieldLabel>{finalLabel}</FieldLabel>,
          form,
        }}
        element={{
          placeholder: `Enter ${label}`,
        }}
        options={{
          validateTrigger: "onBlur",
          id: finalProperyName,
          rules: [
            {
              max: maxLength,
              message: `Must must be no more than ${maxLength} characters.`,
            },
            {
              min: minLength,
              message: `Must be at least ${minLength} characters.`,
            },
            {
              required,
              message: `${finalLabel} is required.`,
            },
            {
              validator: (rule, value, done) => {
                const prefixLen = verificationPrefix.length;
                if (!isVerification) {
                  return done();
                }

                const actual = rule.field.slice(prefixLen);
                const actualValue = form.getFieldValue(actual);

                if (actualValue !== value) {
                  return done(`The fields don't match`);
                }

                return done();
              },
            },
          ],
        }}
      />
    );
  };

  return (
    <Spin spinning={loading}>
      <Form>
        {fields
          .sort((a, b) => (a.type > b.type ? -1 : 1))
          .map(
            ({
              label,
              maxLength,
              minLength,
              passwordMustBeVerified,
              propertyName,
              required,
              type,
            }) => {
              const verify = type === "password" && passwordMustBeVerified !== false;

              return (
                <Fragment key={propertyName}>
                  {renderField(label, maxLength, minLength, propertyName, required, type, false)}
                  {verify &&
                    renderField(label, maxLength, minLength, propertyName, required, type, true)}
                </Fragment>
              );
            },
          )}
      </Form>
    </Spin>
  );
};

AuthenticationForm.propTypes = {
  data: PropTypes.object,
  form: PropTypes.object,
  loading: PropTypes.bool,
};

export default AuthenticationForm;
