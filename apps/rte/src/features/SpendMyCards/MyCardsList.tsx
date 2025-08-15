import { useCallback } from "react";
import { identity } from "lodash";
import { useMediaQuery } from "react-responsive";
import { useHistory } from "react-router-dom";

import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars } from "@core/ui-legacy/utils";

import emptyStateImg from "../../assets/imgs/empty-state.svg";
import goToCardView from "../../assets/imgs/go-to-card.svg";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import type { CardType } from "../../common/types";
import useCardSecurityInfo from "../../common/useCardSecurityInfo";
import ComponentError from "../../components/ComponentError";
import type { ColumnProps } from "../../components/Table";
import { getCardStatus, getStatusColor } from "../../utils";
import * as Routes from "../../utils/routes";
import { constructRoute } from "../../utils/routes";
import CardInfoColumn from "./CardInfoColumn";
import {
  CardCell,
  CellStyled,
  CurrencyStyled,
  GoToCardViewStyled,
  Status,
  TableStyled,
  TitleStyled,
  TransparentSpin,
} from "./styledComponents";
import type { MyCardsListProps } from "./types";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const MyCardsList = ({
  cards: userCards,
  setIsActivateCardWizard,
  setCardToActivate,
  error,
  loading,
  paginationParams,
  sorter,
  sortChange,
}: MyCardsListProps) => {
  const isMobile = useMediaQuery({ query: TABLET_LANDSCAPE.query });
  const history = useHistory();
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

  const genColumns = () => {
    const cols: (ColumnProps<CardType> & { hideOnSmall?: boolean })[] = [
      {
        title: "Card",
        dataIndex: "cardFormat",
        key: "cardFormat",
        className: "wrap-text",
        width: "30%",
        render: (_, card: CardType) => (
          <CellStyled {...{ isCardCell: true }}>
            <TransparentSpin
              {...{
                spinning: activeCardID === card.ID && cardSecurityInfoLoading,
              }}
            >
              <CardCell {...{ "data-testid": "my-cards-list" }}>
                <CardInfoColumn
                  {...{
                    card,
                    setIsActivateCardWizard,
                    setCardToActivate,
                    cardSecurityInfo: activeCardID === card.ID ? cardSecurityInfo : undefined,
                    onToggleCardSecurityInfo: () => {
                      if (activeCardID === card.ID) {
                        if (cardSecurityInfoLoading) {
                          return;
                        }

                        setActiveCardID(null);
                      } else {
                        setActiveCardID(card.ID);
                      }
                    },
                  }}
                />
              </CardCell>
            </TransparentSpin>
          </CellStyled>
        ),
      },
      {
        title: "Available Balance",
        dataIndex: "balance",
        key: "balance",
        width: "24%",
        hideOnSmall: true,
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: (val: number, rec: CardType) => (
          <CellStyled>
            <CurrencyStyled
              {...{
                value: convertToDollars(val),
                transform: identity,
                decimalPrecision: 2,
                "data-testid": "card-balance",
                $isBalance: true,
                $isCardProvisioning: rec.isProvisioning,
              }}
            />
            <TitleStyled>Available</TitleStyled>
          </CellStyled>
        ),
        sorter: true,
        sortOrder: sorter?.columnKey === "balance" && sorter.order,
      },
      {
        title: "Limit",
        dataIndex: "limit",
        key: "limit",
        width: "24%",
        hideOnSmall: true,
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: (val: number, rec: CardType) => (
          <CellStyled>
            <CurrencyStyled
              {...{
                value: convertToDollars(val),
                transform: identity,
                decimalPrecision: 0,
                "data-testid": "card-limit",
                $isCardProvisioning: rec.isProvisioning,
              }}
            />
            <TitleStyled>Monthly</TitleStyled>
          </CellStyled>
        ),
        sorter: true,
        sortOrder: sorter?.columnKey === "limit" && sorter.order,
      },
      {
        title: "status",
        dataIndex: "statusCode",
        key: "statusCode",
        width: "18%",
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: (val: string, { isAdminLocked }: CardType) => (
          <CellStyled>
            <Status
              {...{
                color: getStatusColor(val),
                "data-testid": "card-status",
              }}
            >
              {getCardStatus(val, isAdminLocked)}
            </Status>
          </CellStyled>
        ),
      },
      {
        key: "arrow",
        width: "4%",
        hideOnSmall: false,
        onCell: (card: CardType) => ({
          onClick: () => handleCardDetailsNavigation(card),
        }),
        className: "clickable-cell",
        render: () => (
          <CellStyled>
            <GoToCardViewStyled
              {...{
                alt: "User CenterCard",
                src: goToCardView,
                width: "100%",
              }}
            />
          </CellStyled>
        ),
      },
    ];
    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  };

  if (error) return <ComponentError {...{ "data-testid": "error-message", size: "large" }} />;

  return (
    <TableStyled
      {...{
        id: "my-cards-table",
        dataSource: userCards,
        columns: genColumns(),
        onChange: sortChange,
        rowKey: "ID",
        loading,
        paginationParams,
        emptyStateParams: {
          ...{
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
          },
        },
      }}
    />
  );
};

export default MyCardsList;
