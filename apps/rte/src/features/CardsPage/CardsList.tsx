import { useCallback, useContext, useMemo } from "react";
import { capitalize, identity, isEqual, kebabCase } from "lodash";
import { useMediaQuery } from "react-responsive";
import { useHistory } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import {
  CardBehavior,
  getCycleFrequencyText,
  type ICard,
  type TCardBehavior,
} from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";
import { Dropdown, Menu } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import EllipsisImage from "../../assets/imgs/ellipsis_bg_gray.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import type { CardType } from "../../common/types";
import { userHasFeatures } from "../../common/userHasFeatures";
import { CardScheduledEventIcon } from "../../components/CardScheduledEventIcon";
import ComponentError from "../../components/ComponentError";
import type { ColumnProps, TableProps } from "../../components/Table";
import { cardHasCustomName, cardStatusCodesEnums } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { getCardPermissions, useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { constructRoute } from "../../utils/routes";
import type { IAuthUser } from "../UserInfoPage/types";
import BalanceStyled from "./BalanceStyled";
import CardholderStyled from "./CardholderStyled";
import CardsBulkActions from "./CardsBulkActions";
import { CardsBulkActionsV2 } from "./CardsBulkActionsV2";
import { DEFAULT_SORTING_VALUE, type SortingValue } from "./hooks/useSorting";
import {
  ActionBtn,
  CellStyled,
  CurrencyStyled,
  MenuItemStyled,
  TableStyled,
  TitleStyled,
} from "./styledComponents";
import type { CardsBulkActionsProps, CardsListProps, MenuItem } from "./types";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const getCardTypeText = (
  isVirtual: boolean,
  cardBehavior: TCardBehavior = CardBehavior.standard,
): string => {
  if (!isVirtual) return "Physical card";
  if (cardBehavior === CardBehavior.singleTransaction) return "One-Time virtual card";
  return "Virtual card";
};

const CardsList = ({
  cards,
  error,
  loading,
  paginationParams,
  sortingParams,
  onActionClick,
  rowSelection,
  toggles,
}: CardsListProps) => {
  const hasVirtualMultiCardsFlag = userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]);
  const isMobile = useMediaQuery({ query: TABLET_LANDSCAPE.query });
  const history = useHistory();
  const user = useContext<IAuthUser>(AuthUserContext);
  const virtualMultiCardsEnabled = useMemo(
    () => userHasFeatures(user.toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [user],
  );

  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.edit],
  });

  const hasAdminLockFlag = useFlag("release-admin-lock");
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");
  const hasAdvancedMccControlsEnabled = useFlag("release-advanced-card-controls-and-templates");
  const useCardControlsSidebar =
    hasScheduledCardClosure || hasScheduledCardLimits || hasScheduledCardLock;

  const renderActions = useCallback(
    (rec: CardType) => {
      const { ID, statusCode, isProvisioning, isPendingClose, cardBehavior } = rec;

      const cardPermissions = getCardPermissions(user, rec);

      const getActionItems = () => {
        const menuItems: MenuItem[] = [
          useCardControlsSidebar
            ? {
                actionLabel: "Edit card",
                onClick: () => onActionClick([rec], "editCardControls"),
                "data-testid": "edit-card-controls",
                disabled: !cardPermissions.has(Permissions.cards.action.limits),
              }
            : {
                actionLabel: "Adjust limit",
                onClick: () => onActionClick([rec], "updateCardLimit"),
                "data-testid": "adjust-card-limit",
                disabled: !cardPermissions.has(Permissions.cards.action.limits),
              },
        ];

        if (statusCode === cardStatusCodesEnums.Inactive) {
          if (hasAdminLockFlag) {
            menuItems.push({
              actionLabel: "Edit lock",
              onClick: () => onActionClick([rec], "editLock"),
              "data-testid": "edit-lock",
              disabled: !cardPermissions.has(Permissions.cards.action.lock),
            });
          }
          menuItems.push({
            actionLabel: "Unlock card",
            onClick: () => onActionClick([rec], "unlockCard"),
            "data-testid": "unlock-card",
            disabled: !cardPermissions.has(Permissions.cards.action.lock),
          });
        }

        if ([cardStatusCodesEnums.Open, cardStatusCodesEnums.IssuedInactive].includes(statusCode)) {
          menuItems.push({
            actionLabel: "Lock card",
            onClick: () => onActionClick([rec], "lockCard"),
            "data-testid": "lock-card",
            disabled: !cardPermissions.has(Permissions.cards.action.lock),
          });
        }

        // Replace card not available on OTVC
        if (cardBehavior !== CardBehavior.singleTransaction) {
          menuItems.push({
            actionLabel: "Replace card",
            onClick: () => onActionClick([rec], "replaceCard"),
            "data-testid": "replace-card",
            disabled: !cardPermissions.has(Permissions.cards.action.replace),
          });
        }

        menuItems.push({
          actionLabel: "Close card",
          onClick: () => onActionClick([rec], "cardsClose"),
          "data-testid": "close-card",
          disabled: !cardPermissions.has(Permissions.cards.action.close),
        });

        return menuItems.map((menuItem) => {
          const id = `${kebabCase(menuItem.actionLabel)}-${ID}`;
          return (
            <MenuItemStyled
              key={id}
              id={id}
              onClick={menuItem.onClick}
              data-testid={menuItem["data-testid"]}
              $isCloseOption={menuItem.actionLabel === "Close card"}
              disabled={menuItem.disabled}
            >
              {menuItem.actionLabel}
            </MenuItemStyled>
          );
        });
      };
      const actionsMenu = <Menu>{getActionItems()}</Menu>;
      return (
        <Dropdown
          {...{
            id: `actions-${ID}`,
            overlay: actionsMenu,
            trigger: ["click"],
            placement: "bottomRight",
            disabled: isProvisioning || Boolean(isPendingClose) || !hasEditAccess,
            getPopupContainer: () => document.querySelector("#card-list-table")!,
          }}
        >
          <ActionBtn
            {...{
              type: "button",
              "data-testid": `invoke-actions-btn`,
              $disabled: isProvisioning || Boolean(isPendingClose) || !hasEditAccess,
              // eslint-disable-next-line unicorn/consistent-destructuring
              "aria-label": `More options for ${rec.cardholder?.fullName || "card"} (...${rec.last4})`,
              "aria-haspopup": "menu",
            }}
          >
            <EllipsisImage aria-hidden="true" />
          </ActionBtn>
        </Dropdown>
      );
    },
    [hasAdminLockFlag, hasEditAccess, onActionClick, useCardControlsSidebar, user],
  );

  const columns = useMemo<ColumnProps<CardType>[]>(() => {
    const onCellClick = (card: CardType) => {
      if (virtualMultiCardsEnabled) {
        history.push(constructRoute(Routes.ADMIN_CARD_DETAILS, { id: card.ID }));
      }
    };

    const cols: (ColumnProps<CardType> & { hideOnSmall?: boolean })[] = [
      {
        title: "Cardholder",
        dataIndex: "cardFormat",
        key: "cardFormat",
        className: "wrap-text",
        width: "40%",
        render: (_, rec: CardType) => (
          <CellStyled
            {...{
              onClick: () => onCellClick(rec),
              role: "gridcell",
              "aria-label": `Cardholder: ${rec.cardholder?.fullName || "Unnamed card"}`,
            }}
          >
            <CardholderStyled
              card={rec}
              hasCustomName={cardHasCustomName(rec)}
              hasCardManagementEnhancements={hasCardManagementEnhancements}
            />
          </CellStyled>
        ),
        sortOrder: [
          {
            fieldId: "cardholderName",
            direction: "asc",
            name: "Cardholder A-Z",
          },
          {
            fieldId: "cardholderName",
            direction: "desc",
            name: "Cardholder Z-A",
          },
        ],
        onHeaderCell: () => {
          const isActive =
            sortingParams.value.fieldId === "cardholderName" ||
            sortingParams.value.fieldId === "cardName";
          let fieldName = "";
          if (sortingParams.value.fieldId === "cardholderName") fieldName = "Cardholder";
          if (sortingParams.value.fieldId === "cardName") fieldName = "Card name";
          const { direction } = sortingParams.value;
          const label = isActive
            ? `Sorted by ${fieldName} ${direction === "asc" ? "ascending" : "descending"}`
            : `Sort by ${fieldName}`;
          return {
            "aria-label": label,
          };
        },
      },
      {
        title: "Card info",
        dataIndex: "last4",
        key: "cardInfo",
        width: "24%",
        hideOnSmall: true,
        render: (val: string, rec: CardType) => (
          <CellStyled
            {...{
              onClick: () => onCellClick(rec),
              className: "flex flex-[1_0_0] flex-wrap items-center gap-1",
              role: "gridcell",
              "aria-label": `Card info: ${getCardTypeText(rec.cardFormat === CARD_TYPE.VIRTUAL, rec.cardBehavior)} ending in ${val}${rec?.templateID ? `, Template: ${rec?.templateName}` : ""}`,
            }}
          >
            <TitleStyled
              {...{
                "data-testid": "card-info",
                $isCardProvisioning: rec.isProvisioning,
              }}
            >{`${getCardTypeText(
              rec.cardFormat === CARD_TYPE.VIRTUAL,
              rec.cardBehavior,
            )} (... ${val})`}</TitleStyled>
            {hasAdvancedMccControlsEnabled && rec?.templateID && (
              <Text variant="subtext" color="[#6C7580]" weight="bold" className="w-full">
                {capitalize(rec?.templateName)}
              </Text>
            )}
          </CellStyled>
        ),
      },
      {
        title: hasAdvancedMccControlsEnabled ? "Total Card limit" : "Card limit",
        dataIndex: "limit",
        key: "limit",
        width: "24%",
        hideOnSmall: true,
        render: (val: number, rec: CardType) => (
          <CellStyled
            {...{
              onClick: () => onCellClick(rec),
              className: "flex flex-[1_0_0] flex-wrap items-center gap-1",
              role: "gridcell",
              "aria-label": `Card limit: $${convertToDollars(val)}${rec.scheduledEvents?.length ? ", Has scheduled events" : ""}${hasAdvancedMccControlsEnabled ? `, ${capitalize(getCycleFrequencyText(rec as unknown as ICard))}` : ""}`,
            }}
          >
            <CurrencyStyled
              {...{
                value: convertToDollars(val),
                transform: identity,
                decimalPrecision: 0,
                "data-testid": "card-limit",
                $isCardProvisioning: rec.isProvisioning,
                role: "text",
              }}
            />
            {rec.scheduledEvents?.map((event) => {
              return <CardScheduledEventIcon key={event.type} event={event} />;
            })}
            {hasAdvancedMccControlsEnabled && (
              <Text variant="subtext" color="text-400" className="w-full">
                {capitalize(getCycleFrequencyText(rec as unknown as ICard))}
              </Text>
            )}
          </CellStyled>
        ),
        sorter: true,
        sortOrder:
          sortingParams.value.fieldId === "limit" &&
          (sortingParams.value.direction === "asc" ? "ascend" : "descend"),
      },
      {
        title: "Available Balance",
        dataIndex: "balance",
        key: "balance",
        width: "10%",
        className: "balance-cell",
        render: (_, rec: CardType) => (
          <CellStyled
            {...{
              onClick: () => onCellClick(rec),
              role: "gridcell",
              "aria-label": "Available balance",
            }}
          >
            <BalanceStyled {...{ card: rec }} />
          </CellStyled>
        ),
        sorter: true,
        sortOrder:
          sortingParams.value.fieldId === "balance" &&
          (sortingParams.value.direction === "asc" ? "ascend" : "descend"),
      },
    ];
    if (virtualMultiCardsEnabled) {
      cols.push({
        key: "actions",
        width: "4%",
        hideOnSmall: false,
        render: (_: unknown, rec: CardType) => renderActions(rec),
      });
      if (Array.isArray(cols[0]?.sortOrder))
        cols[0]?.sortOrder.push(
          {
            fieldId: "cardName",
            direction: "asc",
            name: "Card name A-Z",
          },
          {
            fieldId: "cardName",
            direction: "desc",
            name: "Card name Z-A",
          },
        );
    }
    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  }, [
    hasAdvancedMccControlsEnabled,
    sortingParams.value,
    virtualMultiCardsEnabled,
    history,
    hasCardManagementEnhancements,
    renderActions,
    isMobile,
  ]);

  const handleChange = useCallback<NonNullable<TableProps<CardType>["onChange"]>>(
    (_, __, sorter) => {
      const newValue: SortingValue = sorter.order
        ? {
            fieldId: sorter.field,
            direction: sorter.order === "ascend" ? "asc" : "desc",
          }
        : DEFAULT_SORTING_VALUE;

      if (!isEqual(newValue, sortingParams.value)) {
        sortingParams.onChange(newValue);
      }
    },
    [sortingParams],
  );

  if (error) {
    return <ComponentError {...{ size: "large", "data-testid": "error-message" }} />;
  }

  return (
    <TableStyled
      {...{
        id: "card-list-table",
        role: "grid",
        "aria-label": "Cards list",
        dataSource: cards,
        columns,
        rowKey: "ID",
        loading,
        paginationParams,
        onSortChanged: sortingParams.onChange,
        onChange: handleChange,
        sortFieldId: sortingParams.value.fieldId,
        sortDirection: sortingParams.value.direction,
        rowSelection: { ...rowSelection },
        multiselectParams: hasVirtualMultiCardsFlag
          ? {
              renderActions: ({ selectedItems, setSelectedItems }: CardsBulkActionsProps) => {
                const Component = hasAdminLockFlag ? CardsBulkActionsV2 : CardsBulkActions;
                return (
                  <Component
                    selectedItems={selectedItems}
                    setSelectedItems={setSelectedItems}
                    onAction={onActionClick}
                    cards={cards}
                  />
                );
              },
              selectedLabelSingular: "card selected",
              selectedLabelPlural: "cards selected",
            }
          : undefined,
        virtualMultiCardsEnabled,
      }}
    />
  );
};

export default CardsList;
