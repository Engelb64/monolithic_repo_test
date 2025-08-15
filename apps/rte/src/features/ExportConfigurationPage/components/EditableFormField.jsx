import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Input } from "@core/ui-legacy";
import { generateRandomString } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EnterKeyImage from "../../../assets/imgs/enter-key.svg?react";

const Wrapper = styled.div`
  white-space: nowrap;
  display: flex;
`;

const InputWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

const ErrorStyled = styled.div`
  color: red;
  font-size: 0.75rem;
`;

const InputStyled = sansProps(styled, { isIncorrectValue: true })(Input)`
  resize: horizontal;
  width: 300px;
  margin-right: 10px;
  border: ${({ isIncorrectValue }) => (isIncorrectValue ? "1px solid red" : "")} !important;
`;

const EditableFormField = ({
  value,
  placeholder,
  onBlur,
  field,
  onChange,
  onEnterKeyPress,
  isIncorrectValue,
  errorMessage,
}) => {
  const handleChange = (e) => {
    onChange({ fieldID: field.ID, values: { name: e.target.value } });
  };
  const onPressEnter = (e) => {
    e.preventDefault();
    onEnterKeyPress();
  };

  return (
    <Wrapper>
      <InputWrapper>
        <InputStyled
          id={generateRandomString("EditableListItem")}
          placeholder={placeholder}
          defaultValue={value}
          onChange={handleChange}
          onBlur={onBlur}
          onPressEnter={onPressEnter}
          autoFocus
          isIncorrectValue={isIncorrectValue}
        />
        {isEmpty(errorMessage) ? null : <ErrorStyled>{errorMessage}</ErrorStyled>}
      </InputWrapper>
      <div>
        <EnterKeyImage role="img" aria-label="Enter key" />
        <span> to finish</span>
      </div>
    </Wrapper>
  );
};

EditableFormField.propTypes = {
  value: PropTypes.string,
  field: PropTypes.object,
  placeholder: PropTypes.string,
  onChange: PropTypes.func,
  onBlur: PropTypes.func,
  onEnterKeyPress: PropTypes.func,
  isIncorrectValue: PropTypes.bool,
  errorMessage: PropTypes.string,
};

EditableFormField.defaultProps = {
  value: "",
  placeholder: "Add empty column name",
  isIncorrectValue: false,
};

export default EditableFormField;
