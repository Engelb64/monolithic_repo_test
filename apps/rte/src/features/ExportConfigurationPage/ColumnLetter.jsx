import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Input } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { columnLettersToNumber, numberToColumnLetters } from "./helpers";

const InputStyled = styled(Input)`
  display: inline-block;
  width: 3rem;
  margin-right: 1.25rem;
  border-radius: 0.25rem;
  border-color: ${Colors.fog_gray};
  color: ${Colors.dark_gray};
  font-weight: 600;
  font-size: 0.75rem;

  &.ant-input-disabled {
    color: ${Colors.dark_gray};
    background-color: ${Colors.bg_gray};
  }
`;

const ColumnLetter = ({ index, handleReorder, disabled }) => {
  const [letterIndex, setLetterIndex] = useState(numberToColumnLetters(index + 1));
  const [isInvalid, setIsInvalid] = useState(false);

  return (
    <InputStyled
      disabled={disabled}
      value={letterIndex}
      onChange={(e) => {
        const { value } = e.target;
        const isInvalidValue = !/^[A-Za-z]{1,2}$/.test(value);
        setIsInvalid(isInvalidValue);
        if (!isInvalidValue || !value) {
          setLetterIndex(value);
        }
      }}
      onPressEnter={(e) => {
        e.preventDefault();
        if (isInvalid) return;
        handleReorder({ index }, { index: columnLettersToNumber(e.target.value) - 1 });
        e.target.blur();
      }}
      onBlur={() => {
        setLetterIndex(numberToColumnLetters(index + 1));
      }}
      maxLength={2}
    />
  );
};

ColumnLetter.propTypes = {
  index: PropTypes.number.isRequired,
  handleReorder: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default ColumnLetter;
