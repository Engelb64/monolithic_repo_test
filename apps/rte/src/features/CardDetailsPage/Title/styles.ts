import type * as React from "react";
import styled, { css } from "styled-components";

import { Button, Icon, Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import PageTitle from "../../../components/PageTitle";

export const PageTitleStyled = styled(PageTitle)<{ $hasCardManagementEnhancements?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 2.5rem;
  margin-bottom: 1rem;

  #go-back-btn {
    color: ${Colors.dark_gray};
  }

  li {
    padding-right: 0.62rem;
  }

  ul {
    ${({ $hasCardManagementEnhancements }) =>
      $hasCardManagementEnhancements ? "align-items: center;" : ""};
  }
`;

export const EditCardButton = styled(Button)<{ $isUserDetailsPage: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: ${({ $isUserDetailsPage }) =>
    $isUserDetailsPage ? "0.25rem 0.75rem" : "0.5rem 0.75rem"};
  height: ${({ $isUserDetailsPage }) => ($isUserDetailsPage ? "2rem" : "2.5rem")};
  width: ${({ $isUserDetailsPage }) => ($isUserDetailsPage ? "4.5rem" : "5.125rem")};

  span {
    line-height: 1.5rem;
  }

  &[disabled] {
    border: none !important;
    background-color: ${Colors.fog_gray} !important;
    opacity: 0.4;
  }
`;

export const AccessibleEditButton = styled.button<{ $isUserDetailsPage: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: ${({ $isUserDetailsPage }) =>
    $isUserDetailsPage ? "0.25rem 0.75rem" : "0.5rem 0.75rem"};
  height: ${({ $isUserDetailsPage }) => ($isUserDetailsPage ? "2rem" : "2.5rem")};
  width: ${({ $isUserDetailsPage }) => ($isUserDetailsPage ? "4.5rem" : "5.125rem")};
  background: transparent;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  line-height: 1.5rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  span {
    line-height: 1.5rem;
    white-space: nowrap;
  }

  &[disabled] {
    border: none !important;
    background-color: ${Colors.fog_gray} !important;
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

export const IconStyled = styled(Icon)<{ dropdownVisible: boolean }>`
  margin: 0 !important;
  width: 1.5rem;

  svg {
    transition: transform 0.3s;

    ${({ dropdownVisible }) =>
      dropdownVisible &&
      css`
        transform: rotate(180deg);
      `}
  }
`;

export const MenuItemStyled = styled(Menu.Item)<{ $isFocused?: boolean }>`
  padding: 0.5rem 1rem;
  transition:
    background-color 0.2s,
    outline 0.2s;

  &:hover {
    background-color: ${Colors.sky};
    font-weight: 600;
  }

  ${({ $isFocused }) =>
    $isFocused &&
    `
    background-color: #e6f7ff !important;
    outline: 2px solid #1890ff !important;
    outline-offset: -2px;
  `}
`;

export const MenuStyle: React.CSSProperties = {
  borderRadius: "0.125rem",
  width: "10rem",
  paddingTop: "0.75rem",
  paddingBottom: "0.75rem",
  border: `1px solid ${Colors.fog_gray}`,
};
