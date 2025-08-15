import { useCallback, useMemo } from "react";
import { useMediaQuery } from "react-responsive";
import { useHistory } from "react-router-dom";

import { useFlag } from "@core/feature-flags/clients";
import Colors from "@core/ui-legacy/themes/colors";

import emptyStateImg from "../../../assets/imgs/empty-state.svg";
import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";
import type { CardType } from "../../../common/types";
import useCardSecurityInfo from "../../../common/useCardSecurityInfo";
import ComponentError from "../../../components/ComponentError";
import type { ColumnProps, EmptyStateParams } from "../../../components/Table";
import { cardBehaviorEnum, cardStatusCodesEnums } from "../../../utils";
import * as Routes from "../../../utils/routes";
import { constructRoute } from "../../../utils/routes";
import type { ActionModalsType, MyCardsListProps } from "../types";
import { ActionsColumn } from "./columns/ActionsColumn";
import { BalanceColumn } from "./columns/BalanceColumn";
import { CardInfoColumn } from "./columns/CardInfoColumn";
import { FrequencyColumn } from "./columns/FrequencyColumn";
import { LimitColumn } from "./columns/LimitColumn";
import { StatusColumn } from "./columns/StatusColumn";
import { TableStyled } from "./components/Table";

const { TABLET_LANDSCAPE } = MQBreakPoints;

type Props = MyCardsListProps & {
  handleOpenActionModal: (modal: ActionModalsType, card: CardType) => void;
};

const MyCardsList = ({
  cards: userCards,
  setIsActivateCardWizard,
  handleOpenActionModal,
  setCardToActivate,
  error,
  loading,
  paginationParams,
  sorter,
  sortChange,
}: Props) => {
  const isMobile = useMediaQuery({ query: TABLET_LANDSCAPE.query });
  const history = useHistory();
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  const {
    activeCardID,
    setActiveCardID,
    cardSecurityInfo,
    loading: cardSecurityInfoLoading,
  } = useCardSecurityInfo();
  const handleCardDetailsNavigation = useCallback(
    (card: CardType) => {
      history.push(constructRoute(Routes.SPEND_CARD_DETAILS, { id: card.ID }));
    },
    [history],
  );

  const handleToggleSecurityInfo = useCallback(
    (cardID: string) => {
      if (cardSecurityInfoLoading) {
        return;
      }

      setActiveCardID(activeCardID ? null : cardID);
    },
    [activeCardID, cardSecurityInfoLoading, setActiveCardID],
  );

  const columns = useMemo(() => {
    const cols: (ColumnProps<CardType> & { hideOnSmall?: boolean })[] = [
      {
        title: "Card",
        dataIndex: "cardFormat",
        key: "cardFormat",
        className: "wrap-text",
        width: "38%",
        render: (_, card: CardType) => {
          const isActiveCard = activeCardID === card.ID;
          return (
            <CardInfoColumn
              isLoading={isActiveCard && cardSecurityInfoLoading}
              card={card}
              setIsActivateCardWizard={setIsActivateCardWizard}
              setCardToActivate={setCardToActivate}
              cardSecurityInfo={isActiveCard ? cardSecurityInfo : undefined}
              onToggleCardSecurityInfo={() => handleToggleSecurityInfo(card.ID)}
            />
          );
        },
      },
      {
        title: hasAdvancedCardControls ? "Available Balance" : "Balance",
        dataIndex: "balance",
        key: "balance",
        width: "21%",
        hideOnSmall: true,
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: (val: number, { limit, isProvisioning, scheduledEvents }: CardType) => (
          <BalanceColumn
            availableValue={val}
            limitValue={limit}
            decimalPrecision={2}
            isProvisioning={isProvisioning}
            scheduledEvents={scheduledEvents}
            title="Available"
          />
        ),
        sorter: true,
        sortOrder: sorter?.columnKey === "balance" && sorter.order,
      },
      ...(hasAdvancedCardControls
        ? [
            {
              title: "Frequency",
              key: "frequency",
              width: "15%",
              hideOnSmall: true,
              onCell: (card: CardType) => ({
                onClick: () => handleCardDetailsNavigation(card),
              }),
              className: "clickable-cell",
              render: (_: unknown, card: CardType) =>
                card ? <FrequencyColumn cadence={card.cadence} /> : null,
              sorter: true,
              sortOrder: sorter?.columnKey === "frequency" && sorter.order,
            },
          ]
        : [
            {
              title: "Limit",
              dataIndex: "limit",
              key: "limit",
              width: "15%",
              hideOnSmall: true,
              onCell: (card: CardType) => ({
                onClick: () => handleCardDetailsNavigation(card),
              }),
              className: "clickable-cell",
              render: (
                val: number,
                { isProvisioning, cardBehavior, scheduledEvents }: CardType,
              ) => (
                <LimitColumn
                  value={val}
                  decimalPrecision={0}
                  isProvisioning={isProvisioning}
                  scheduledEvents={scheduledEvents}
                  title={cardBehavior === cardBehaviorEnum.STANDARD ? "Monthly" : "Never resets"}
                />
              ),
              sorter: true,
              sortOrder: sorter?.columnKey === "limit" && sorter.order,
            },
          ]),
      {
        title: "Status",
        dataIndex: "statusCode",
        align: "right",
        key: "statusCode",
        width: "13%",
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: (
          statusCode: string,
          { isActive, isAdminLocked, isPendingClose, cardBehavior, scheduledEvents }: CardType,
        ) => {
          const values = [statusCode];
          const isOneTime = cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;
          if (statusCode === cardStatusCodesEnums.Inactive && isActive === false) {
            values.push(cardStatusCodesEnums.IssuedInactive);
          }
          return (
            <StatusColumn
              values={values}
              isAdminLocked={isAdminLocked}
              isPendingClose={isPendingClose}
              isOneTime={isOneTime}
              scheduledEvents={scheduledEvents}
            />
          );
        },
      },
      {
        key: "arrow",
        width: "13%",
        hideOnSmall: false,
        align: "right",
        render: (_, card: CardType) => {
          return <ActionsColumn handleOpenActionModal={handleOpenActionModal} card={card} />;
        },
      },
    ];
    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  }, [
    activeCardID,
    cardSecurityInfo,
    cardSecurityInfoLoading,
    handleCardDetailsNavigation,
    handleOpenActionModal,
    handleToggleSecurityInfo,
    isMobile,
    setCardToActivate,
    setIsActivateCardWizard,
    sorter?.columnKey,
    sorter.order,
    hasAdvancedCardControls,
  ]);

  if (error) return <ComponentError size="large" />;

  return (
    <TableStyled
      id="my-cards-table-v2"
      dataSource={userCards}
      columns={columns}
      onChange={sortChange}
      rowKey="ID"
      loading={loading}
      paginationParams={paginationParams}
      emptyStateParams={
        {
          image: emptyStateImg,
          alt: "Empty State",
          description: "No cards yet",
          "data-testid": "empty-list",
          styling: {
            "background-color": Colors.bg_gray,
            display: "block",
            "text-align": "center",
            padding: "1.5rem 0",
            color: Colors.dark_gray,
          },
        } as EmptyStateParams // FIXME: type EmptyStateParams is incomplete and missing a lot of necessary dependencies
      }
    />
  );
};

export default MyCardsList;
