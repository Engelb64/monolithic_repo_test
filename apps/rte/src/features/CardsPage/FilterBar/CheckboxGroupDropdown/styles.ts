import styled, { css } from "styled-components";

import { Button, Checkbox, Divider, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const TriggerStyled = styled.div<{ hasDefaultChecked: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: ${Colors.bg_gray};
  border-radius: 1.875rem;
  padding: 0.25rem 1rem;
  color: ${({ hasDefaultChecked }) => (hasDefaultChecked ? "unset" : Colors.placeholder_gray)};
  cursor: pointer;
  transition: all 0.3s;
  border: 1px solid ${Colors.bg_gray};

  &:hover {
    border-color: ${Colors.midnight};
  }
`;

export const IconStyled = styled(Icon)<{ dropdownVisible: boolean }>`
  color: ${Colors.placeholder_gray};
  font-size: 0.75rem;

  svg {
    transition: transform 0.3s;

    ${({ dropdownVisible }) =>
      dropdownVisible &&
      css`
        transform: rotate(180deg);
      `}
  }
`;

export const MenuStyled = styled.div`
  border-radius: 0.25rem;
  border: none;
  background: ${Colors.white};
  box-shadow: 0 0.125rem 0.625rem rgb(0 0 0 / 10%) !important;
  width: 17.1875rem;
  padding: 0.75rem 0;

  .ant-menu-item {
    padding: 0;
    margin: 0;
  }

  .ant-menu-item:not(:last-child) {
    margin: 0;
  }
`;

export const DividerStyled = styled(Divider)`
  margin: 0.75rem 1rem;
  width: unset;
  min-width: unset;
`;

export const ActionsContainer = styled.div`
  display: flex;
  justify-content: space-between;
  margin: 0 1rem;
`;

export const CheckboxGroupStyled = styled(Checkbox.Group)`
  display: flex;
  flex-direction: column;

  .ant-checkbox-group-item {
    margin-right: 0;
    padding: 0.5rem 1rem;
  }

  .ant-checkbox-wrapper-checked {
    background-color: ${Colors.sky};
  }

  .ant-checkbox + span {
    padding-left: 0.625rem;
  }
`;

export const ClearFilterButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.link_blue} !important;
    font-size: 1rem;
    padding: 0;
  }
`;

export const ButtonStyled = styled(Button)`
  padding-right: 0.75rem;
  padding-left: 0.75rem;
`;
