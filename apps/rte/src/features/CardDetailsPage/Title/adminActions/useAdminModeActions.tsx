import { useCallback, useMemo, useState } from "react";
import { useHistory } from "react-router-dom";

import { Permissions } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Dropdown, Menu } from "@core/ui-legacy";

import type { Cardholder, CardType } from "../../../../common/types";
import { cardStatusCodesEnums as CARD_STATUS } from "../../../../utils";
import { useCardPermissions } from "../../../../utils/entitlements";
import { ADMIN_CARD_DETAILS, constructRoute } from "../../../../utils/routes";
import type { RefetchCard } from "../../types";
import { AccessibleEditButton, IconStyled, MenuItemStyled, MenuStyle } from "../styles";
import type { ModalType } from "../types";
import AdminModeModals from "./AdminModeModals";

const useAdminModeActions = (
  card: CardType,
  cardholder: Cardholder,
  refetchCard: RefetchCard,
  isUserDetailsPage = false,
) => {
  const history = useHistory();
  const [visible, setVisible] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const isOneTimeCardEnabled = useFlag("release-one-time-card");
  const handleActionClick = useCallback((modalType: ModalType) => {
    setVisible(false);
    setActiveModal(modalType);
    setFocusedIndex(-1);
  }, []);

  const cardPermissions = useCardPermissions(card);

  const actionMap = useMemo(
    () => ({
      adjustLimit: {
        key: "adjust-limit",
        label: "Adjust limit",
        isDanger: false,
        disableable: true,
        disabled: !cardPermissions.has(Permissions.cards.action.limits),
        onClick: () => handleActionClick("adjust-limit"),
      },
      viewDetails: {
        key: "view-details",
        label: "View card details",
        isDanger: false,
        disableable: false,
        disabled: !cardPermissions.has(Permissions.cards.read),
        onClick: () => history.replace(constructRoute(ADMIN_CARD_DETAILS, { id: card.ID })),
      },
      closeCard: {
        key: "close-card",
        label: "Close card",
        isDanger: isOneTimeCardEnabled,
        disableable: true,
        disabled: !cardPermissions.has(Permissions.cards.action.close),
        onClick: () => handleActionClick("close"),
      },
      lockCard: {
        key: "lock-card",
        label: "Lock card",
        isDanger: false,
        disableable: true,
        disabled: !cardPermissions.has(Permissions.cards.action.lock),
        onClick: () => handleActionClick("lock"),
      },
      unlockCard: {
        key: "unlock-card",
        label: "Unlock card",
        isDanger: false,
        disableable: true,
        disabled: !cardPermissions.has(Permissions.cards.action.lock),
        onClick: () => handleActionClick("unlock"),
      },
      replaceCard: {
        key: "replace-card",
        label: "Replace card",
        isDanger: false,
        disableable: true,
        disabled: !cardPermissions.has(Permissions.cards.action.replace),
        onClick: () => handleActionClick("replace"),
      },
    }),
    [card.ID, cardPermissions, handleActionClick, history, isOneTimeCardEnabled],
  );

  type MenuItems = (typeof actionMap)[keyof typeof actionMap][];
  const menuItems: MenuItems = useMemo(() => {
    if (
      card.statusCode === CARD_STATUS.IssuedInactive ||
      card.statusCode === CARD_STATUS.FraudBlocked
    ) {
      return [
        isOneTimeCardEnabled ? actionMap.viewDetails : actionMap.adjustLimit,
        actionMap.closeCard,
        actionMap.replaceCard,
      ].filter(Boolean) as MenuItems;
    }

    if (card.statusCode === CARD_STATUS.Inactive) {
      return [
        isOneTimeCardEnabled ? actionMap.viewDetails : actionMap.adjustLimit,
        actionMap.closeCard,
        actionMap.replaceCard,
        actionMap.unlockCard,
      ].filter(Boolean) as MenuItems;
    }

    if (card.statusCode === CARD_STATUS.Open) {
      if (card.cardBehavior === "singleTransaction") {
        return [
          isOneTimeCardEnabled ? actionMap.viewDetails : undefined,
          actionMap.lockCard,
          actionMap.closeCard,
        ].filter(Boolean) as MenuItems;
      }
      return [
        isOneTimeCardEnabled ? actionMap.viewDetails : actionMap.adjustLimit,
        actionMap.closeCard,
        actionMap.replaceCard,
        actionMap.lockCard,
      ].filter(Boolean) as MenuItems;
    }

    return [];
  }, [actionMap, card, isOneTimeCardEnabled]);

  const handleOk = useCallback(() => {
    void refetchCard();
    setActiveModal(null);
  }, [refetchCard]);

  const handleCancel = useCallback(() => {
    setActiveModal(null);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent, index: number) => {
      if (!visible) return;

      switch (e.key) {
        case "Enter":
        case " ":
          e.preventDefault();
          if (index >= 0 && index < menuItems.length && !menuItems[index]?.disabled) {
            menuItems[index]?.onClick();
          }
          break;
        case "Escape":
          e.preventDefault();
          setVisible(false);
          setFocusedIndex(-1);
          break;
        default:
          break;
      }
    },
    [visible, menuItems],
  );

  const handleMenuKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!visible) return;

      switch (e.key) {
        case "Escape":
          e.preventDefault();
          setVisible(false);
          setFocusedIndex(-1);
          break;
        default:
          break;
      }
    },
    [visible],
  );

  const actions = useMemo(
    () => [
      [
        CARD_STATUS.IssuedInactive,
        CARD_STATUS.FraudBlocked,
        CARD_STATUS.Inactive,
        CARD_STATUS.Open,
      ].includes(card.statusCode) && (
        <Dropdown
          {...{
            disabled: card.isProvisioning,
            overlay: (
              <div onKeyDown={handleMenuKeyDown} tabIndex={-1} role="menu">
                <Menu {...{ style: MenuStyle }}>
                  {menuItems.map((item, index) => (
                    <MenuItemStyled
                      key={item.key}
                      {...{
                        onClick: item.onClick,
                        disabled: item.disabled,
                      }}
                      tabIndex={item.disabled ? -1 : 0}
                      onKeyDown={(e) => handleKeyDown(e, index)}
                      $isFocused={focusedIndex === index}
                    >
                      {item.label}
                    </MenuItemStyled>
                  ))}
                </Menu>
              </div>
            ),
            visible,
            onVisibleChange: (newVisible) => {
              setVisible(newVisible);
              if (!newVisible) {
                setFocusedIndex(-1);
              }
            },
            trigger: ["click"],
            placement: "bottomRight",
            getPopupContainer: (trigger) => trigger.parentNode as HTMLElement,
          }}
        >
          <AccessibleEditButton
            type="button"
            disabled={card.isProvisioning}
            aria-label="More options"
            $isUserDetailsPage={isUserDetailsPage}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setVisible(!visible);
                if (!visible) {
                  setFocusedIndex(0);
                }
              } else if (e.key === "Escape" && visible) {
                e.preventDefault();
                setVisible(false);
                setFocusedIndex(-1);
              }
            }}
            onClick={() => setVisible(!visible)}
          >
            <span>Edit</span>
            <IconStyled {...{ type: "down", dropdownVisible: visible }} />
          </AccessibleEditButton>
        </Dropdown>
      ),
    ],
    [
      card.isProvisioning,
      card.statusCode,
      isUserDetailsPage,
      menuItems,
      visible,
      focusedIndex,
      handleKeyDown,
      handleMenuKeyDown,
    ],
  );

  const Modals = useCallback(
    () => (
      <AdminModeModals
        {...{
          activeModal,
          card,
          cardholder,
          onOk: handleOk,
          onCancel: handleCancel,
          isUserDetailsPage,
        }}
      />
    ),
    [activeModal, card, cardholder, handleCancel, handleOk, isUserDetailsPage],
  );

  return {
    menuItems,
    actions,
    handleActionClick,
    Modals,
  };
};

export default useAdminModeActions;
