import { useMemo, type ChangeEvent, type KeyboardEvent } from "react";
import { isEmpty } from "lodash";
import styled from "styled-components";

import { Input } from "@core/ui-legacy";
import { generateRandomString } from "@core/ui-legacy/utils";

import EnterKeyImage from "../../assets/imgs/enter-key.svg?react";
import TabKeyImage from "../../assets/imgs/tab-key.svg?react";

const Wrapper = styled.div`
  width: 100%;
  white-space: nowrap;
  display: flex;
`;

const InputWrapper = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
`;

const ErrorStyled = styled.div`
  color: red;
  font-size: 0.75rem;
`;

const InputStyled = styled(Input)<{
  $isEditMode?: boolean;
  $isIncorrectValue?: boolean;
}>`
  resize: horizontal;
  margin-left: ${({ $isEditMode }) => ($isEditMode ? "0" : "28px")};
  width: ${({ $isEditMode }) => ($isEditMode ? "75%" : "25%")};

  &:nth-of-type(2) {
    margin-left: 52px;
  }

  border: ${({ $isIncorrectValue }) => ($isIncorrectValue ? "1px solid red" : "")} !important;
`;

type NewListItemWithDescriptionProps = {
  description: string;
  placeholder: string;
  placeholderDescription: string;
  value: string;
  errorMessage?: string;
  isEditDescription?: boolean;
  isEditName?: boolean;
  isIncorrectValue?: boolean;
  onBlur?: (arg: unknown) => void;
  onChange?: (desc: string) => void;
  onDescriptionChange?: (desc: string) => void;
  onEnterKeyPress?: (arg: unknown) => void;
  onTabKeyPress?: (arg?: unknown) => void;
};

export const NewListItemWithDescription = ({
  placeholder = "List item name",
  placeholderDescription = "List item description",
  onChange,
  onBlur,
  onDescriptionChange,
  value = "",
  description,
  onTabKeyPress,
  onEnterKeyPress,
  isIncorrectValue,
  errorMessage,
  isEditName,
  isEditDescription,
}: NewListItemWithDescriptionProps) => {
  const isEditMode = isEditName || isEditDescription;
  const handleDescriptionChange = (e: ChangeEvent<HTMLInputElement>) => {
    onDescriptionChange?.(e.target.value);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (onChange) {
      onChange(e.target.value);
    }
  };

  const id = useMemo(() => generateRandomString("EditableListItem"), []);

  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    const isTab = event.keyCode === 9;
    if (!isTab) return;

    if (!event.shiftKey) {
      event.preventDefault();
      onTabKeyPress?.();
    }
    document.querySelector<HTMLInputElement>(`#${id}`)?.focus();
  };

  return (
    <Wrapper>
      <InputWrapper>
        <div>
          {!isEditDescription && (
            <InputStyled
              id={id}
              $isEditMode={isEditMode}
              placeholder={placeholder}
              value={value}
              onChange={handleChange}
              onPressEnter={onEnterKeyPress}
              autoFocus
              $isIncorrectValue={isIncorrectValue}
            />
          )}
          {!isEditName && (
            <InputStyled
              id={generateRandomString("EditableListItemDescription")}
              $isEditMode={isEditMode}
              placeholder={placeholderDescription}
              value={description}
              onChange={handleDescriptionChange}
              onBlur={onBlur}
              onKeyDown={handleKeyUp}
              onPressEnter={onEnterKeyPress}
            />
          )}
        </div>
        {isEditDescription || isEmpty(errorMessage) ? null : (
          <ErrorStyled>{errorMessage}</ErrorStyled>
        )}
      </InputWrapper>
      {isEditName ? null : (
        <div>
          <TabKeyImage role="img" aria-label="Tab key" /> <span>to create/edit new item </span>
          <EnterKeyImage role="img" aria-label="Enter key" />
          <span>to finish</span>
        </div>
      )}
    </Wrapper>
  );
};
