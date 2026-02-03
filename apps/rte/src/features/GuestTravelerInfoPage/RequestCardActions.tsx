import { useState } from "react";

import { Dropdown, Menu } from "@core/ui-legacy";

import { IconStyled, MenuStyle } from "../CardDetailsPage/Title/styles";
import { MenuItemStyled } from "../CardsPage/styledComponents";
import {
  ActionDropdownWrapper,
  DeleteCardRequestMenuItem,
  EditCardButton,
} from "./styledComponents";
import { ActionsEnum, type RequestCardActionsProps } from "./types";

const RequestCardActions = ({ handleActionClick, cardRequest }: RequestCardActionsProps) => {
  const [visible, setVisible] = useState(false);

  const onClose = () => setVisible(false);

  const handleMenuItemClick = (actionType: ActionsEnum) => {
    handleActionClick(null, cardRequest, actionType);
    onClose();
  };

  return (
    <ActionDropdownWrapper>
      <Dropdown
        overlay={
          <Menu style={{ ...MenuStyle, borderRadius: "0.25rem" }}>
            <MenuItemStyled
              onClick={() => handleMenuItemClick(ActionsEnum.editCardRequest)}
              key="edit-request"
            >
              Edit request
            </MenuItemStyled>
            <DeleteCardRequestMenuItem
              key="delete-request"
              onClick={() => handleMenuItemClick(ActionsEnum.deleteCardRequest)}
            >
              Delete request
            </DeleteCardRequestMenuItem>
          </Menu>
        }
        visible={visible}
        onVisibleChange={setVisible}
        trigger={["click"]}
        placement="bottomRight"
      >
        <EditCardButton type="quaternary" aria-label="More options">
          Edit
          <IconStyled type="down" dropdownVisible={visible} />
        </EditCardButton>
      </Dropdown>
    </ActionDropdownWrapper>
  );
};

export default RequestCardActions;
