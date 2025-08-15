import { forwardRef, useEffect, useImperativeHandle, useMemo } from "react";
import { NetworkStatus } from "apollo-client";
import { useQuery } from "react-apollo";

import { Spin } from "@core/ui-legacy";

import type { CardType } from "../../common/types";
import type { CardRequest } from "../../components/CardPreview/types";
import ComponentError from "../../components/ComponentError";
import { GET_CARDS } from "../../services/graphql/queries";
import { cardStatusCodesEnums } from "../../utils";
import type { CardsQueryResponse } from "../CardsPage/types";
import CardDetails from "./CardDetails";
import CardRequestDetails from "./CardRequestDetails";
import { GuestPageCardsTabContainer, InfoWrapper } from "./styledComponents";
import type { GuestPageCardsTabProps } from "./types";

const GuestPageCardsTab = forwardRef(
  (
    {
      user,
      userLoading,
      cardRequests,
      cardRequestsLoading,
      cardRequestsError,
      onActionClick,
    }: GuestPageCardsTabProps,
    ref,
  ) => {
    const {
      data: cardsData,
      networkStatus: cardsNetworkStatus,
      refetch: refetchCards,
      error: cardsError,
      startPolling,
      stopPolling,
    } = useQuery<CardsQueryResponse>(GET_CARDS, {
      variables: {
        userids: user.ID,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        sort: "date|desc",
        limit: -1,
      },
      fetchPolicy: "cache-and-network",
      skip: !user.ID,
      notifyOnNetworkStatusChange: true,
    });

    useImperativeHandle(ref, () => ({
      refetchCards,
    }));

    useEffect(() => {
      if (!cardsData?.cards?.items) {
        return;
      }
      if (
        cardsData.cards.items.some((card) => card.isProvisioning) &&
        cardsNetworkStatus !== NetworkStatus.refetch
      ) {
        startPolling(5000);
      } else {
        stopPolling();
      }
    }, [cardsData, cardsNetworkStatus, startPolling, stopPolling]);

    const itemsToRender = useMemo(() => {
      const cardRequestsToRender = cardRequests.map((cardRequest: CardRequest) => ({
        _kind: "card-request" as const,
        cardRequest,
      }));

      const cardsToRender =
        cardsData?.cards.items.map((card: CardType) => ({
          _kind: "card" as const,
          card,
        })) ?? [];

      return [...cardRequestsToRender, ...cardsToRender];
    }, [cardsData, cardRequests]);

    if (cardsError || cardRequestsError) {
      return <ComponentError size="large" />;
    }

    return (
      <Spin
        {...{
          spinning:
            userLoading ||
            cardRequestsLoading ||
            cardsNetworkStatus === NetworkStatus.setVariables ||
            cardsNetworkStatus === NetworkStatus.loading ||
            cardsNetworkStatus === NetworkStatus.refetch,
          blur: itemsToRender.length > 0,
          bordered: itemsToRender.length === 0,
        }}
      >
        <GuestPageCardsTabContainer>
          {user.archived || !itemsToRender?.length ? (
            <InfoWrapper>This user does not have Center access.</InfoWrapper>
          ) : (
            itemsToRender.map((item) =>
              item._kind === "card-request" ? (
                <CardRequestDetails
                  {...{
                    key: item.cardRequest.ID,
                    cardRequest: item.cardRequest,
                    onActionClick,
                  }}
                />
              ) : (
                <CardDetails
                  {...{
                    key: item.card.ID,
                    card: item.card,
                    onActionClick,
                  }}
                />
              ),
            )
          )}
        </GuestPageCardsTabContainer>
      </Spin>
    );
  },
);

export default GuestPageCardsTab;
