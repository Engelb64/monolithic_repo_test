import { useCallback, useContext, useMemo } from "react";
import _ from "lodash";
import { useQuery } from "react-apollo";

import {
  ConstrainablePermissionGroups,
  Permissions,
  RoleCode,
  type Permission,
} from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { CardType } from "../../common/types";
import { GET_CARDS_ASYNC_JOBS } from "../../components/AdvancedAsyncProgressDialog/FailedCardsInfo/CardsSidePanel";
import { useCheckRestrictions } from "../../components/RestrictedPermissionsModal/hooks";
import { cardStatusCodesEnums } from "../../utils";
import { isEntitled } from "../../utils/entitlements";
import type { IAuthUser } from "../UserInfoPage/types";
import ActionButtons from "./ActionButtons";
import type { Action, ActionButton, CardsBulkActionsProps } from "./types";

const CardsBulkActions = ({ onAction, selectedItems, cards }: CardsBulkActionsProps) => {
  const { data: cardsAsyncJobsData } = useQuery(GET_CARDS_ASYNC_JOBS);
  const activeJob = _.get(cardsAsyncJobsData, "cardsAsyncJob.activeJob");
  const ids = useMemo(() => selectedItems.map((item: CardType) => item.ID), [selectedItems]);
  const hasAdvancedCardControlsFlag = useFlag("release-advanced-card-controls-and-templates");

  const authUser = useContext<IAuthUser>(AuthUserContext);

  const selectedCards = useMemo(
    () => cards.filter((card: CardType) => ids.includes(card.ID)),
    [cards, ids],
  );

  const checkRestrictions = useCheckRestrictions<CardType>();
  const handleAction = useCallback(
    (action: Action, permission: Permission) => {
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
    const actions: ActionButton[] = [
      {
        key: "adjust-limit-btn",
        title: "Adjust limit",
        type: "primary" as const,
        disabled:
          activeJob ||
          !isEntitled(authUser, {
            roles: [RoleCode.FM],
            permissions: [Permissions.cards.action.limits],
          }),
        onClick: () => handleAction("cardsLimitChange", Permissions.cards.action.limits),
      },
      ...(hasAdvancedCardControlsFlag
        ? [
            {
              key: "apply-template-btn",
              title: "Apply template",
              type: "quaternary" as const,
              disabled: activeJob,
              onClick: () => handleAction("applyTemplate", Permissions.cards.edit),
            },
          ]
        : []),
      {
        key: "close-card-btn",
        title: "Close card",
        type: "danger-btn" as const,
        disabled:
          activeJob ||
          !isEntitled(authUser, {
            roles: [RoleCode.FM],
            permissions: [Permissions.cards.action.close],
          }),
        onClick: () => {
          handleAction("cardsClose", Permissions.cards.action.close);
        },
      },
    ];
    const lockCardBtn: ActionButton = {
      key: "lock-card-btn",
      title: "Lock card",
      type: "quaternary",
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
    const unlockCardBtn: ActionButton = {
      key: "unlock-card-btn",
      title: "Unlock card",
      type: "quaternary",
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
    if (selectedCards.every((item: CardType) => item.statusCode === cardStatusCodesEnums.Open)) {
      actions.push(lockCardBtn);
    }
    return actions;
  }, [selectedCards, activeJob, hasAdvancedCardControlsFlag, handleAction]);

  return <ActionButtons {...{ cardActions }} />;
};

export default CardsBulkActions;
