import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Input } from "@core/ui-legacy";
import { generateRandomString } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EnterKeyImage from "../../assets/imgs/enter-key.svg?react";
import TabKeyImage from "../../assets/imgs/tab-key.svg?react";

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
  width: 200px;
  margin-right: 10px;
  border: ${({ isIncorrectValue }) => (isIncorrectValue ? "1px solid red" : "")} !important;
`;

const NewListItem = ({
  placeholder,
  onChange,
  onBlur,
  value,
  onTabKeyPress,
  onEnterKeyPress,
  isIncorrectValue,
  errorMessage,
}) => {
  const handleChange = (e) => {
    if (onChange) {
      onChange(e.target.value);
    }
  };

  const handleKeyUp = (event) => {
    if (event.keyCode === 9) {
      event.preventDefault();
      onTabKeyPress();
    }
  };

  return (
    <Wrapper>
      <InputWrapper>
        <InputStyled
          id={generateRandomString("EditableListItem")}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onBlur={onBlur}
          onKeyDown={handleKeyUp}
          onPressEnter={onEnterKeyPress}
          autoFocus
          isIncorrectValue={isIncorrectValue}
          maxLength="255"
        />
        {isEmpty(errorMessage) ? null : <ErrorStyled>{errorMessage}</ErrorStyled>}
      </InputWrapper>
      <div>
        <TabKeyImage role="img" aria-label="Tab key" /> <span>to create/edit new item </span>
        <EnterKeyImage role="img" aria-label="Enter key" />
        <span>to finish</span>
      </div>
    </Wrapper>
  );
};

NewListItem.propTypes = {
  value: PropTypes.string,
  placeholder: PropTypes.string,
  onChange: PropTypes.func,
  onBlur: PropTypes.func,
  onTabKeyPress: PropTypes.func,
  onEnterKeyPress: PropTypes.func,
  isIncorrectValue: PropTypes.bool,
  errorMessage: PropTypes.string,
};

NewListItem.defaultProps = {
  value: "",
  placeholder: "List item name",
  isIncorrectValue: false,
};

export default NewListItem;
