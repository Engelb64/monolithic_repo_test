import styled from "styled-components";

import { Button, Divider, Drawer, Spin } from "@core/ui-legacy";
import ListItemDraggable from "@core/ui-legacy/components/ListDraggable/ListItemDraggable";
import Colors from "@core/ui-legacy/themes/colors";

import SearchIconSvg from "../../../assets/imgs/search-icon.svg?react";
import SearchBox from "../../SearchBox";

export const Title = styled.h4`
  color: ${Colors.midnight};
  font-weight: 600;
  font-size: 28px;
  line-height: 32px;
  margin-bottom: 8px;
`;

export const Description = styled.p`
  color: ${Colors.monumental};
  font-weight: 400;
  font-size: 16px;
  line-height: 24px;
  margin-bottom: 24px;
`;

export const ConfigurationDrawer = styled(Drawer)`
  &.ant-drawer-right.ant-drawer-open.no-mask {
    transform: none;
  }

  .ant-drawer-wrapper-body {
    height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .ant-drawer-header {
    padding: 32px 40px 0;
  }

  .ant-drawer-body {
    padding: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    flex-grow: 1;
    overflow: auto;
  }
`;

const SearchIcon = styled(SearchIconSvg)`
  margin-left: 5px;
`;

export const Search = styled((props) => (
  <SearchBox {...props} {...{ iconOption: "suffix", iconComponent: <SearchIcon /> }} />
))`
  width: 286px;
  margin: 0 0 16px 40px;

  .ant-input {
    border-radius: 44px;
    padding: 6px 16px;
  }

  .anticon-search {
    color: ${Colors.placeholder_gray};
  }
`;

export const ActionsContainer = styled.div`
  margin-top: auto;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 40px 16px 0;
`;

export const ActionButton = styled(Button)`
  padding: 8px 12px;
  height: 40px;
  width: 70px;
`;

export const ExpenseFieldsListContainer = styled.div`
  display: flex;
  overflow: auto;
  flex-direction: column;
  flex-grow: 1;
`;

export const FieldsListLoader = styled(Spin)`
  align-self: center;
  display: flex;
  flex-grow: 1;
  align-items: center;
`;

export const StyledListItemDraggable = styled(ListItemDraggable)`
  padding: 8px 0 8px 40px;
`;

export const ListItem = styled.li`
  padding: 8px 0 8px 1.5rem;
  list-style: none;
`;

export const StyledDivider = styled(Divider)`
  margin: 0;
  min-width: unset;
  width: auto;
  background: ${Colors.fog_gray};
`;

export const UnselectedFieldsList = styled.ul`
  padding-left: 40px;
`;
