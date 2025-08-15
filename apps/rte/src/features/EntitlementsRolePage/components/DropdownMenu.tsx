import type { PropsWithChildren } from "react";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../../components/DataSelector";

const DropdownStyled = styled(DataSelector)`
  width: 7.8125rem;

  .ant-select-selection {
    background-color: transparent;
    border-radius: 0.25rem;
    border-color: ${Colors.fog_gray};
  }

  &.ant-select-disabled {
    .ant-select-selection {
      color: ${Colors.dark_gray};
    }
  }

  &.ant-select-enabled {
    .ant-select-selection {
      &:hover,
      &:focus {
        border-color: ${Colors.midnight};
      }
    }
  }
`;

const DropdownContainer = styled.div`
  .ant-select-dropdown {
    width: 10.0625rem !important;
    border-radius: 0.25rem;
    border: 1px solid ${Colors.fog_gray};
    box-shadow: 0 2px 10px 0 rgba(0 0 0 / 10%);
  }

  .ant-select-dropdown-menu {
    padding: 0.75rem 0;
  }

  .ant-select-dropdown-menu-item {
    padding: 0.5rem 1rem;
  }
`;

type DropdownMenuProps<T> = PropsWithChildren<{
  disabled: boolean;
  onChange: (value: T) => void;
  value: T;
  className?: string;
}>;

const DropdownMenu = <T extends string>({
  value,
  onChange,
  disabled,
  children,
  className,
}: DropdownMenuProps<T>) => {
  return (
    <DropdownContainer className={className}>
      <DropdownStyled
        getPopupContainer={(triggerNode) => triggerNode.parentNode as HTMLElement}
        value={value}
        onChange={onChange}
        searchDisabled
        disabled={disabled}
      >
        {children}
      </DropdownStyled>
    </DropdownContainer>
  );
};

export default DropdownMenu;
