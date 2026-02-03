import { useCallback, useMemo, useState, type ReactElement } from "react";
import { useHistory } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Text,
} from "@core/ui";

import type { Cardholder, CardType } from "../../../../../common/types";
import { cardStatusCodesEnums as CARD_STATUS } from "../../../../../utils";
import { useCardPermissions, useIsUserEntitledTo } from "../../../../../utils/entitlements";
import { ADMIN_CARD_DETAILS, constructRoute } from "../../../../../utils/routes";
import type { RefetchCard } from "../../../types";
import type { ModalType } from "../../types";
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

  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.edit],
  });

  const cardPermissions = useCardPermissions(card);

  const hasAdminLock = useFlag("release-admin-lock");
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const showCardControlsSidebar =
    hasScheduledCardClosure || hasScheduledCardLimits || hasScheduledCardLock;

  const handleActionClick = useCallback((modalType: ModalType) => {
    setVisible(false);
    setActiveModal(modalType);
  }, []);

  const actionMap = useMemo(
    () =>
      ({
        viewDetails: {
          key: "view-details",
          label: "View card details",
          color: "text-500",
          weight: "normal",
          disableable: false,
          forceDisable: !cardPermissions.has(Permissions.cards.read),
          onClick: () => history.replace(constructRoute(ADMIN_CARD_DETAILS, { id: card.ID })),
        },
        closeCard: {
          key: "close-card",
          label: "Close card",
          color: "danger-600",
          weight: "bold",
          disableable: true,
          forceDisable: !cardPermissions.has(Permissions.cards.action.close),
          onClick: () => handleActionClick("close"),
        },
        editLock: {
          key: "lock-card",
          label: "Edit lock",
          color: "text-500",
          weight: "normal",
          disableable: true,
          forceDisable: !cardPermissions.has(Permissions.cards.action.lock),
          onClick: () => handleActionClick("lock"),
        },
        lockCard: {
          key: "lock-card",
          label: "Lock card",
          color: "text-500",
          weight: "normal",
          disableable: true,
          forceDisable: !cardPermissions.has(Permissions.cards.action.lock),
          onClick: () => handleActionClick("lock"),
        },
        unlockCard: {
          key: "unlock-card",
          label: "Unlock card",
          color: "text-500",
          weight: "normal",
          disableable: true,
          forceDisable: !cardPermissions.has(Permissions.cards.action.lock),
          onClick: () => handleActionClick("unlock"),
        },
        replaceCard: {
          key: "replace-card",
          label: "Replace card",
          color: "text-500",
          weight: "normal",
          disableable: true,
          forceDisable: !cardPermissions.has(Permissions.cards.action.replace),
          onClick: () => handleActionClick("replace"),
        },
      }) as const,
    [card.ID, cardPermissions, handleActionClick, history],
  );
  type MenuItems = (typeof actionMap)[keyof typeof actionMap][];
  const menuItems: MenuItems = useMemo(() => {
    const showViewDetails = isUserDetailsPage && hasCardManagementEnhancements;
    if ([CARD_STATUS.IssuedInactive, CARD_STATUS.FraudBlocked].includes(card.statusCode)) {
      const showLockCard = card.statusCode === CARD_STATUS.IssuedInactive;
      return [
        showViewDetails ? actionMap.viewDetails : undefined,
        showLockCard ? actionMap.lockCard : undefined,
        actionMap.replaceCard,
        actionMap.closeCard,
      ].filter(Boolean) as MenuItems;
    }

    if (card.statusCode === CARD_STATUS.Inactive) {
      return [
        showViewDetails ? actionMap.viewDetails : undefined,
        hasAdminLock ? actionMap.editLock : undefined,
        isUserDetailsPage ? actionMap.unlockCard : undefined,
        actionMap.replaceCard,
        actionMap.closeCard,
      ].filter(Boolean) as MenuItems;
    }

    if (card.statusCode === CARD_STATUS.Open) {
      if (card.cardBehavior === "singleTransaction") {
        return [
          showViewDetails ? actionMap.viewDetails : undefined,
          isUserDetailsPage ? actionMap.lockCard : undefined,
          actionMap.closeCard,
        ].filter(Boolean) as MenuItems;
      }
      return [
        showViewDetails ? actionMap.viewDetails : undefined,
        isUserDetailsPage ? actionMap.lockCard : undefined,
        actionMap.replaceCard,
        actionMap.closeCard,
      ].filter(Boolean) as MenuItems;
    }

    return [];
  }, [
    actionMap.closeCard,
    actionMap.editLock,
    actionMap.lockCard,
    actionMap.replaceCard,
    actionMap.unlockCard,
    actionMap.viewDetails,
    card.cardBehavior,
    card.statusCode,
    hasAdminLock,
    hasCardManagementEnhancements,
    isUserDetailsPage,
  ]);

  const handleOk = useCallback(async () => {
    setActiveModal(null);
    await refetchCard();
  }, [refetchCard]);

  const handleCancel = useCallback(() => {
    setActiveModal(null);
  }, []);

  const actions = useMemo(() => {
    const items: ReactElement[] = [];
    const isDisabled = card.isProvisioning || card.isPendingClose;
    if (
      isUserDetailsPage &&
      [
        CARD_STATUS.IssuedInactive,
        CARD_STATUS.FraudBlocked,
        CARD_STATUS.Inactive,
        CARD_STATUS.Open,
      ].includes(card.statusCode)
    ) {
      items.push(
        showCardControlsSidebar ? (
          <Button
            key="edit-card"
            disabled={isDisabled || !cardPermissions.has(Permissions.cards.action.limits)}
            text="Edit card"
            variant="secondary"
            size="large"
            onClick={() => handleActionClick("edit-card")}
          />
        ) : (
          <Button
            key="adjust-limit"
            disabled={isDisabled || !cardPermissions.has(Permissions.cards.action.limits)}
            text="Adjust limit"
            variant="secondary"
            size="large"
            onClick={() => handleActionClick("adjust-limit")}
          />
        ),
      );
    }
    if (!isUserDetailsPage && card.statusCode === CARD_STATUS.Inactive) {
      items.push(
        <Button
          disabled={isDisabled || !cardPermissions.has(Permissions.cards.action.lock)}
          text="Unlock card"
          variant="secondary"
          size="large"
          onClick={() => handleActionClick("unlock")}
        />,
      );
    }
    if (
      !isUserDetailsPage &&
      [CARD_STATUS.IssuedInactive, CARD_STATUS.Open].includes(card.statusCode)
    ) {
      items.push(
        <Button
          disabled={isDisabled || !cardPermissions.has(Permissions.cards.action.lock)}
          text="Lock card"
          variant="secondary"
          size="large"
          onClick={() => handleActionClick("lock")}
        />,
      );
    }
    if (
      [
        CARD_STATUS.IssuedInactive,
        CARD_STATUS.FraudBlocked,
        CARD_STATUS.Inactive,
        CARD_STATUS.Open,
      ].includes(card.statusCode)
    ) {
      items.push(
        <DropdownMenu dir="rtl" open={visible} onOpenChange={setVisible}>
          <DropdownMenuTrigger asChild disabled={!hasEditAccess}>
            <Button
              variant="secondary"
              shape="pill"
              iconName={isUserDetailsPage ? "Ellipsis" : "EllipsisVertical"}
              iconPosition="only"
              size="large"
              disabled={!hasEditAccess}
              aria-label="More options"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-40 px-0 py-3">
            {menuItems.map(({ key, label, onClick, color, weight, disableable, forceDisable }) => (
              <DropdownMenuItem
                disabled={(disableable && isDisabled) || forceDisable}
                key={key}
                className="justify-end"
                asChild
              >
                <div
                  className="cursor-pointer px-4 py-2 hover:bg-primary-200"
                  role="button"
                  tabIndex={0}
                  onClick={onClick}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                    }
                  }}
                >
                  <Text color={color} weight={weight}>
                    {label}
                  </Text>
                </div>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>,
      );
    }
    return items;
  }, [
    card.isProvisioning,
    card.isPendingClose,
    card.statusCode,
    isUserDetailsPage,
    showCardControlsSidebar,
    cardPermissions,
    handleActionClick,
    visible,
    hasEditAccess,
    menuItems,
  ]);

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
    actions,
    Modals,
  };
};

export default useAdminModeActions;
