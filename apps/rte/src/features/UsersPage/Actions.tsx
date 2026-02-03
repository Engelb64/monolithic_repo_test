import { useEffect, useRef, useState } from "react";
import { kebabCase } from "lodash";

import { Permissions } from "@core/access-checker";
import { Dropdown, Menu } from "@core/ui-legacy";

import EllipsisImage from "../../assets/imgs/ellipsis_bg_gray.svg?react";
import EllipsisImageOld from "../../assets/imgs/ellipsis.svg?react";
import type { UserType } from "../../common/types";
import { userHasFeatures } from "../../common/userHasFeatures";
import { DefaultApproverModalActions } from "../../components/UserModals/SetDefaultApproverModal";
import { canReissueCards, cardStatusCodesEnums, getPrimaryCard } from "../../utils";
import { useHasAccessToUser, useUserCardPermissions } from "../../utils/entitlements";
import featureFlags, { type FeatureFlag } from "../../utils/featureFlags";
import type { IAuthUser } from "../UserInfoPage/types";
import { ActionBtn, DeactivateMenuItem, MenuStyled } from "./styled-components";

type ActionsProps = {
  authUser: IAuthUser;
  cardInfoColumnData: {
    cardRequestsByUserID: Record<string, unknown>;
    cardsByUserID: Record<string, unknown>;
  };
  cardPrograms: unknown;
  onDeactivate: (rec: UserType) => void;
  onEditCards: (ID: string) => void;
  onEditUser: (ID: string) => void;
  onIssueReplacementCard: (args: { card: { ID: string; last4?: string }; user: UserType }) => void;
  onSendWelcomeEmail: (args: { ID: string; fullName: string }) => void;
  onSetCardStatus: (
    args: { card: { ID: string; last4?: string }; user: { ID: string; fullName: string } },
    status: string,
  ) => void;
  onUpdateCardLimit: (args: {
    card: { ID: string; last4?: string };
    user: { ID: string; fullName: string };
  }) => void;
  onViewUser: (ID: string) => void;
  setDefaultApproverModalState: (args: { action: string; selectedItems: UserType[] }) => void;
  toggles: FeatureFlag[];
  user: UserType;
  virtualMultiCardEnabled: boolean;
};

function escapeForCss(str: string): string {
  // prefer modern CSS.escape when available; call it with optional chaining
  const escaped = globalThis.CSS?.escape?.(str);
  if (escaped) return escaped;

  // fallback: escape every character that would break a CSS id selector
  return str.replace(/(^-?\d)|[^a-zA-Z0-9\-_]/g, (ch) => {
    // codePointAt may be undefined, so coalesce to replacement char U+FFFD (0xFFFD)
    const cp = ch.codePointAt(0) ?? 0xfffd;
    return `\\${cp.toString(16).padStart(6, "0")} `;
  });
}
const Actions = ({
  user,
  onSendWelcomeEmail,
  onViewUser,
  onEditUser,
  onEditCards,
  setDefaultApproverModalState,
  cardPrograms,
  cardInfoColumnData,
  virtualMultiCardEnabled,
  toggles,
  onUpdateCardLimit,
  onSetCardStatus,
  onIssueReplacementCard,
  onDeactivate,
  authUser,
}: ActionsProps) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open && menuRef.current) {
      menuRef.current.focus();
    }
  }, [open]);
  const { ID, fullName, archived, loginRestricted, cardItems } = user;

  const canEditUser = useHasAccessToUser(Permissions.users.edit, user);
  const userCardPermissions = useUserCardPermissions(user);

  if (archived) {
    return null;
  }
  const createItemKeyDownHandler =
    (item: { disabled?: boolean; onClick?: () => void }) =>
    (e: React.KeyboardEvent<HTMLLIElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault(); // avoid scrolling on Space
        if (!item.disabled) {
          item.onClick?.();
        }
      }
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false); // <-- you just need a function reference to close the menu
      }
    };
  const getActionItems = () => {
    const menuItems: {
      actionLabel: string;
      onClick: () => void;
      disabled?: boolean;
      render?: () => JSX.Element;
    }[] = [];

    // Generate user actions
    if (!loginRestricted) {
      menuItems.push({
        actionLabel: "Send welcome email",
        disabled: !canEditUser,
        onClick: () => onSendWelcomeEmail({ ID, fullName }),
      });
    }

    menuItems.push({
      actionLabel: "View details",
      onClick: () => onViewUser(ID),
    });
    if (cardInfoColumnData.cardsByUserID[ID] || cardInfoColumnData.cardRequestsByUserID[ID]) {
      menuItems.push({
        actionLabel: "Edit cards",
        disabled: !userCardPermissions.has(Permissions.cards.read),
        onClick: () => onEditCards(ID),
      });
    }
    menuItems.push(
      {
        actionLabel: "Edit user",
        disabled: !canEditUser,
        onClick: () => onEditUser(ID),
      },
      {
        actionLabel: "Edit default approver",
        disabled: !canEditUser,
        onClick: () =>
          setDefaultApproverModalState({
            selectedItems: [user],
            action: DefaultApproverModalActions.setOne,
          }),
      },
    );

    // Generate user card actions
    const primaryCard = getPrimaryCard(cardItems);
    const canReissue = canReissueCards(cardPrograms, primaryCard);

    // User has a card
    if (primaryCard && !virtualMultiCardEnabled) {
      const {
        cardInfo: { activeState, isLocked, canUnlock, isRequested },
        last4,
      } = primaryCard;
      if (
        canReissue ||
        (activeState && userHasFeatures(toggles, [featureFlags.ALLOW_ADJUST_CARD_LIMIT]))
      ) {
        menuItems.push({
          actionLabel: "Adjust card limit",
          disabled: !userCardPermissions.has(Permissions.cards.action.limits),
          onClick: () =>
            onUpdateCardLimit({
              card: {
                ID: primaryCard.ID,
                last4,
              },
              user: { ID, fullName },
            }),
        });
      }
      if (!isRequested) {
        menuItems.push({
          actionLabel: isLocked ? "Unlock card" : "Lock card",
          disabled: !canUnlock || !userCardPermissions.has(Permissions.cards.action.lock),
          onClick: () =>
            onSetCardStatus(
              {
                card: {
                  ID: primaryCard.ID,
                  last4,
                },
                user: { ID, fullName },
              },
              isLocked ? cardStatusCodesEnums.Open : cardStatusCodesEnums.Inactive,
            ),
        });
      }
      menuItems.push({
        actionLabel: "Close card",
        disabled: !userCardPermissions.has(Permissions.cards.action.close),
        onClick: () =>
          onSetCardStatus(
            {
              card: {
                ID: primaryCard.ID,
                last4,
              },
              user: { ID, fullName },
            },
            cardStatusCodesEnums.Closed,
          ),
      });
      if (canReissue) {
        menuItems.push({
          actionLabel: "Issue replacement card",
          disabled: !userCardPermissions.has(Permissions.cards.action.replace),
          onClick: () =>
            onIssueReplacementCard({
              card: {
                ID: primaryCard.ID,
                last4,
              },
              user,
            }),
        });
      }
    }

    menuItems.push({
      actionLabel: "Deactivate user",
      onClick: () => onDeactivate(user),
      disabled: authUser.ID === ID || !canEditUser,
      render: () => (
        <DeactivateMenuItem isDisabled={authUser.ID === ID || !canEditUser}>
          Deactivate user
        </DeactivateMenuItem>
      ),
    });

    return menuItems.map((item) => {
      const id = `${kebabCase(item.actionLabel)}-${ID}`;
      return (
        <Menu.Item
          key={id}
          id={id}
          disabled={item.disabled}
          onClick={item.onClick}
          onKeyDown={createItemKeyDownHandler(item)}
          tabIndex={0}
        >
          {item.render ? item.render() : item.actionLabel}
        </Menu.Item>
      );
    });
  };

  const actionItems = getActionItems();
  const actionsMenu = (
    <MenuStyled
      {...{ virtualMultiCardEnabled }}
      onClick={() => {
        setOpen(false);
      }}
    >
      {actionItems}
    </MenuStyled>
  );
  return (
    <Dropdown
      {...{
        disabled: actionItems.length === 0,
        id: `actions-${ID}`,
        overlay: actionsMenu,
        trigger: ["click"],
        placement: "bottomRight",
        getPopupContainer: () => {
          const rawId = `invoke-actions-btn-${ID}`;
          const selector = `#${globalThis.CSS?.escape?.(rawId) ?? escapeForCss(rawId)}`;
          const btn = document.querySelector(selector);
          // find the <tr> that contains the button, or fallback to the table container
          return btn?.closest("tr") ?? document.querySelector("#users-table") ?? document.body;
        },
      }}
      visible={open}
      onVisibleChange={setOpen}
    >
      <ActionBtn
        {...{ "data-testid": `invoke-actions-btn-${ID}`, id: `invoke-actions-btn-${ID}` }}
        aria-label="More options"
        aria-haspopup="menu"
        type="button"
        tabIndex={0}
      >
        {virtualMultiCardEnabled ? (
          <EllipsisImage
            {...{
              role: "img",
            }}
          />
        ) : (
          <EllipsisImageOld
            {...{
              role: "img",
            }}
          />
        )}
      </ActionBtn>
    </Dropdown>
  );
};

export default Actions;
