import { useCallback, useContext, useMemo } from "react";
import { useQuery } from "react-apollo";

import {
  ConstrainablePermissionGroups,
  Permissions,
  RoleCode,
  type Permission,
} from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { CardType } from "../../common/types";
import { GET_CARDS_ASYNC_JOBS } from "../../components/AdvancedAsyncProgressDialog/FailedCardsInfo/CardsSidePanel";
import { useCheckRestrictions } from "../../components/RestrictedPermissionsModal/hooks";
import { cardStatusCodesEnums } from "../../utils";
import { isEntitled } from "../../utils/entitlements";
import type { IAuthUser } from "../UserInfoPage/types";
import type { Action as CardsAction, CardsBulkActionsProps } from "./types";

type Action = {
  disabled: boolean;
  key: string;
  onClick: () => void;
  text: string;
  variant: "primary" | "secondary" | "ghost" | "link" | "destructive" | "subtle";
};

export const CardsBulkActionsV2 = ({ onAction, selectedItems, cards }: CardsBulkActionsProps) => {
  const { data: cardsAsyncJobsData } = useQuery(GET_CARDS_ASYNC_JOBS);
  const activeJob = Boolean(cardsAsyncJobsData?.cardsAsyncJob?.activeJob);
  const ids = useMemo(() => selectedItems.map((item: CardType) => item.ID), [selectedItems]);

  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");

  const authUser = useContext<IAuthUser>(AuthUserContext);

  const selectedCards = useMemo(
    () => cards.filter((card: CardType) => ids.includes(card.ID)),
    [cards, ids],
  );

  const checkRestrictions = useCheckRestrictions<CardType>();
  const handleAction = useCallback(
    (action: CardsAction, permission: Permission) => {
      checkRestrictions({
        permissionGroup: ConstrainablePermissionGroups.cards,
        permission,
        entities: selectedCards,
        onProceed: (cardsForUpdate) => {
          onAction(cardsForUpdate, action);
        },
      });
    },
    [checkRestrictions, onAction, selectedCards],
  );

  const cardActions = useMemo(() => {
    const actions: Action[] = [
      {
        key: "adjust-limit-btn",
        text: "Adjust limit",
        variant: "primary",
        disabled:
          activeJob ||
          !isEntitled(authUser, {
            roles: [RoleCode.FM],
            permissions: [Permissions.cards.action.limits],
          }),
        onClick: () => {
          handleAction("cardsLimitChange", Permissions.cards.action.limits);
        },
      },
    ];
    if (
      hasScheduledCardClosure &&
      selectedCards.every((item: CardType) => {
        const hasUpcomingSchedule = item.scheduledEvents?.some((event) => event.type === "close");
        return item.cardBehavior !== "singleTransaction" && !hasUpcomingSchedule;
      })
    ) {
      actions.push({
        key: "schedule-close-card-btn",
        text: "Set auto-close date",
        variant: "secondary",
        disabled:
          activeJob ||
          !isEntitled(authUser, {
            roles: [RoleCode.FM],
            permissions: [Permissions.cards.action.close],
          }),
        onClick: () => {
          handleAction("autoCloseCards", Permissions.cards.action.close);
        },
      });
    }
    actions.push({
      key: "close-card-btn",
      text: "Close card",
      variant: "destructive",
      disabled:
        activeJob ||
        !isEntitled(authUser, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.close],
        }),
      onClick: () => {
        handleAction("cardsClose", Permissions.cards.action.close);
      },
    });
    const lockCardBtn: Action = {
      key: "lock-card-btn",
      text: "Lock card",
      variant: "secondary",
      disabled:
        activeJob ||
        !isEntitled(authUser, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.lock],
        }),
      onClick: () => {
        handleAction("lockCards", Permissions.cards.action.lock);
      },
    };
    const unlockCardBtn: Action = {
      key: "unlock-card-btn",
      text: "Unlock card",
      variant: "secondary",
      disabled:
        activeJob ||
        !isEntitled(authUser, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.lock],
        }),
      onClick: () => {
        handleAction("unlockCards", Permissions.cards.action.lock);
      },
    };

    if (
      selectedCards.every((item: CardType) => item.statusCode === cardStatusCodesEnums.Inactive)
    ) {
      actions.push(unlockCardBtn);
    }
    if (
      selectedCards.every((item: CardType) =>
        [cardStatusCodesEnums.Open, cardStatusCodesEnums.IssuedInactive].includes(item.statusCode),
      )
    ) {
      actions.push(lockCardBtn);
    }
    return actions;
  }, [activeJob, authUser, hasScheduledCardClosure, selectedCards, handleAction]);

  return (
    <>
      {cardActions.map(({ text, key, variant, onClick, disabled }) => (
        <Button
          text={text}
          variant={variant}
          key={key}
          onClick={onClick}
          disabled={disabled}
          size="large"
        />
      ))}
    </>
  );
};
