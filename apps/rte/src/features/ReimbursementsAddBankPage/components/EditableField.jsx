// simplified version of EditableField
import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Form, Icon, Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const Wrapper = styled.div`
  max-width: 70%;
  ${media.lessThan("medium")`
    width: 5rem;
    max-width: 100%;
    font-size: 0.75rem;
    color: ${Colors.dark_gray};
  `};

  button {
    ${media.lessThan("medium")`
      padding: 0 !important;
   `};
  }
`;

const FormItemStyled = styled(Form.Item)`
  width: 100%;
  position: relative;
  border: 1px solid transparent;

  .ant-form-explain {
    position: absolute;
    margin-top: -0.2rem;
    font-size: 0.7rem !important;
  }

  .ant-input {
    ${media.lessThan("medium")`
    font-size: 0.75rem !important;
  `};
  }
`;

const ButtonStyled = styled.button`
  width: 100%;
  position: relative;
  margin: 0.063rem 0 !important;
  padding: 0.25rem 1rem 0.25rem 0.1rem !important;
  border: 1px solid transparent;
  background-color: transparent;
  height: 2.25rem;

  :hover {
    border: 1px solid ${Colors.placeholder_gray};
  }
`;

const IconStyled = styled(Icon)`
  position: absolute;
  right: 0.2rem;
  top: 0.45rem;
  color: ${Colors.placeholder_gray};
  opacity: 0;
  ${ButtonStyled}:hover & {
    opacity: 1;
  }
`;

const TextStyled = styled.div`
  font-weight: normal;
  word-break: break-word;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: left;
`;

const EditableField = ({ form, text, options, renameFundingSource, disabled }) => {
  const { id } = options;
  const wrapperRef = useRef(null);
  const [fieldText, setFieldText] = useState(text);
  const [editing, setEditing] = useState(false);
  const [showError, setShowError] = useState(false);

  const validateInput = () => {
    form.validateFields((err) => {
      if (err) {
        setShowError(true);
      } else {
        setShowError(false);
      }
    });
  };

  const handleEnter = () => {
    if (!showError) {
      setFieldText(form.getFieldValue("account-name-field-input"));
      renameFundingSource(id, form.getFieldValue("account-name-field-input"));
      setEditing(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (editing && !showError && wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setFieldText(form.getFieldValue("account-name-field-input"));
        renameFundingSource(id, form.getFieldValue("account-name-field-input"));
        setEditing(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [editing, showError, wrapperRef, id, form, renameFundingSource]);

  return (
    <Wrapper ref={wrapperRef}>
      {editing && (
        <FormItemStyled
          validateStatus={
            showError || form.getFieldError("account-name-field-input") ? "error" : null
          }
        >
          {form.getFieldDecorator("account-name-field-input", {
            initialValue: text,
            rules: [
              {
                message: "Account Name cannot be longer than 50 characters",
                max: 50, // Dwolla - Arbitrary nickname for the funding source. Must be 50 characters or less.
              },
            ],
          })(<Input onPressEnter={handleEnter} onChange={validateInput} autoFocus size="small" />)}
        </FormItemStyled>
      )}

      {!editing && (
        <ButtonStyled
          id="account-name-field-button"
          onClick={() => {
            if (!disabled) {
              setEditing(true);
            }
          }}
        >
          {!disabled && <IconStyled type="edit" />}
          <TextStyled>{fieldText}</TextStyled>
        </ButtonStyled>
      )}
    </Wrapper>
  );
};

EditableField.propTypes = {
  form: PropTypes.object,
  text: PropTypes.string,
  options: PropTypes.object,
  renameFundingSource: PropTypes.func,
  disabled: PropTypes.bool,
};

export default Form.create({})(EditableField);
