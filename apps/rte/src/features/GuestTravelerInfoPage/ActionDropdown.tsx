import { useState } from "react";

import { Dropdown, Menu } from "@core/ui-legacy";

import { cardStatusCodesEnums } from "../../utils";
import { IconStyled, MenuStyle } from "../CardDetailsPage/Title/styles";
import { MenuItemStyled } from "../CardsPage/styledComponents";
import { ActionDropdownWrapper, EditCardButton } from "./styledComponents";
import { ActionsEnum, type ActionDropdownProps } from "./types";

const ActionDropdown = ({ handleActionClick, card, isUserFM }: ActionDropdownProps) => {
  const [visible, setVisible] = useState(false);

  const onClose = () => setVisible(false);

  const handleMenuItemClick = (actionType: ActionsEnum) => {
    handleActionClick(card, null, actionType);
    onClose();
  };

  const isLockUnlockVisible =
    card.statusCode !== cardStatusCodesEnums.IssuedInactive &&
    card.statusCode !== cardStatusCodesEnums.FraudBlocked;

  const lockUnlockLabel = card.statusCode === cardStatusCodesEnums.Inactive ? "Unlock" : "Lock";

  return (
    <ActionDropdownWrapper>
      <Dropdown
        disabled={card.isProvisioning}
        overlay={
          <Menu style={MenuStyle}>
            {isUserFM && (
              <MenuItemStyled
                onClick={() => {
                  handleMenuItemClick(ActionsEnum.adjustLimit);
                }}
              >
                Adjust limit
              </MenuItemStyled>
            )}

            <MenuItemStyled
              key="close-card"
              onClick={() => handleMenuItemClick(ActionsEnum.closeCard)}
            >
              Close card
            </MenuItemStyled>

            {isUserFM && (
              <MenuItemStyled
                onClick={() => {
                  handleMenuItemClick(ActionsEnum.replaceCard);
                }}
              >
                Replace card
              </MenuItemStyled>
            )}

            {isLockUnlockVisible && (
              <MenuItemStyled
                onClick={() =>
                  handleMenuItemClick(
                    lockUnlockLabel === "Unlock" ? ActionsEnum.unlockCard : ActionsEnum.lockCard,
                  )
                }
                key="lock-unlock-card"
              >
                {lockUnlockLabel} card
              </MenuItemStyled>
            )}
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

export default ActionDropdown;
