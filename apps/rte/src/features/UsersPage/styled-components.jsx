import styled, { css } from "styled-components";

import { Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

export const DeactivateMenuItem = sansProps(styled, { isDisabled: true })("span")`
  color: ${({ isDisabled }) => (isDisabled ? Colors.monumental : Colors.danger_red)};
`;
export const MenuWrapper = styled.div`
  /* Focus ring for keyboard users */
  &:focus-visible {
    outline: 2px solid ${Colors.sky};
    outline-offset: 2px;
  }
`;
export const MenuStyled = styled(Menu)`
  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      display: flex;
      flex-direction: column;
      padding: 0.75rem 0;
      border-radius: 0.25rem;
      border: 1px solid ${Colors.fog_gray};
      box-shadow: 0 0.125rem 0.625rem 0 rgb(0 0 0 / 10%);

      .ant-dropdown-menu-item {
        padding: 0.5rem 1rem;
      }

      .ant-dropdown-menu-item:hover {
        background-color: ${Colors.sky};
        font-weight: 600;
      }
    `}
`;

export const ActionBtn = styled.button`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;
