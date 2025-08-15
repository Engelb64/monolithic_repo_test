import type AntMenu from "antd/lib/menu";
import styled, { css } from "styled-components";

import { Button, Icon, Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import OldCarImage from "../../../assets/imgs/car.svg?react";
import ReceiptImage from "../../../assets/imgs/no-receipt--black.svg?react";

export const OldReceiptImageStyled = styled(ReceiptImage)`
  margin-right: 1em;
`;

export const OldCarImageStyled = styled(OldCarImage)`
  margin-right: 1em;
`;

export const IconStyled = styled(Icon)<{ $dropdownVisible: boolean }>`
  margin: 0 !important;

  svg {
    transition: transform 0.3s;

    ${({ $dropdownVisible }) =>
      $dropdownVisible &&
      css`
        transform: rotate(180deg);
      `}
  }
`;

export const ButtonStyled = styled(Button)`
  display: flex;
  align-items: center;
  padding: 0.5rem 0.75rem 0.5rem 1rem;
  gap: 0.5rem;
`;

const CustomMenu = ({ children, ...rest }: AntMenu["props"]) => <Menu {...rest}>{children}</Menu>;

export const MenuStyled = styled(CustomMenu)`
  border-radius: 0.25rem;
  border: 1px solid ${Colors.fog_gray};
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%);
  padding: 0.75rem 0;

  .ant-dropdown-menu-item-group {
    padding: 0;
  }

  .ant-dropdown-menu-item-group-list {
    margin: 0;
  }

  .ant-dropdown-menu-item-group-title {
    text-transform: uppercase;
    padding: 0 1.25rem;
    font-size: 0.75rem;
    line-height: 1.25rem;
    color: ${Colors.dark_gray};
    font-weight: 600;
  }

  .ant-dropdown-menu-item {
    padding: 0.5rem 1.25rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 1rem;
    line-height: 1.5rem;
    color: ${Colors.primary};
  }
`;

export const IconContainer = styled.div`
  display: flex;
  justify-content: center;
  width: 1.5rem;
`;
