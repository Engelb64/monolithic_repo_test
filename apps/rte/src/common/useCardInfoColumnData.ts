import { useCallback, useMemo } from "react";
import { NetworkStatus } from "apollo-client";
import gql from "graphql-tag";
import { chain, keyBy } from "lodash";
import { useQuery } from "react-apollo";

import { cardStatusCodesEnums as CARD_STATUS } from "../utils";
import { CARD_REQUEST_STATUS } from "../utils/constants";

const SEARCH_CARDS = gql`
  query cardsSearch($limit: Int, $offset: String, $status: String, $userids: [String!]) {
    cardSearch(limit: $limit, offset: $offset, status: $status, userids: $userids) {
      items {
        ID
        cardholderID
      }
    }
  }
`;

const SEARCH_CARD_REQUESTS = gql`
  query cardRequestSearch($input: CardRequestSearch!) {
    cardRequestSearch(input: $input) {
      ID
      requestedFor {
        ID
      }
    }
  }
`;

type Card = {
  ID: string;
  cardholderID: string;
};

type CardRequest = {
  ID: string;
  requestedFor: {
    ID: string;
  };
};

type SearchCardsQueryResponse = {
  cardSearch: {
    items: Card[];
  };
};

type SearchCardRequestsQueryResponse = {
  cardRequestSearch: CardRequest[];
};

const useCardInfoColumnData = (userIDs: string[], skip: boolean) => {
  const {
    data: cardData,
    networkStatus: cardsNetworkStatus,
    error: cardsError,
    fetchMore: fetchMoreCards,
    variables: cardsVariables,
  } = useQuery<SearchCardsQueryResponse>(SEARCH_CARDS, {
    variables: {
      userids: userIDs,
      status: `${CARD_STATUS.Open},${CARD_STATUS.Inactive},${CARD_STATUS.IssuedInactive},${CARD_STATUS.FraudBlocked}`,
      limit: -1,
    },
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
    skip: userIDs.length === 0 || skip,
  });

  const {
    data: cardRequestData,
    networkStatus: cardRequestsNetworkStatus,
    error: cardRequestsError,
    fetchMore: fetchMoreCardRequests,
  } = useQuery<SearchCardRequestsQueryResponse>(SEARCH_CARD_REQUESTS, {
    variables: {
      input: {
        requestedForIDs: userIDs,
        statuses: [CARD_REQUEST_STATUS.IN_REVIEW],
      },
    },
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
    skip: userIDs.length === 0 || skip,
  });

  const cardsByUserID = useMemo(
    () =>
      chain(cardData?.cardSearch?.items ?? [])
        .groupBy("cardholderID")
        .mapValues((cards) => cards.length)
        .value(),
    [cardData],
  );

  const refetch = useCallback(
    (refetchUserIDs: string[]) => {
      const refetchCards = fetchMoreCards({
        variables: {
          ...cardsVariables,
          userids: userIDs,
        },
        updateQuery: (prev, { fetchMoreResult }) => {
          if (!fetchMoreResult) {
            return prev;
          }

          const cardsByID = keyBy(fetchMoreResult.cardSearch.items, "ID");

          return {
            ...prev,
            cardSearch: {
              ...prev.cardSearch,
              items: prev.cardSearch.items
                .filter((card) => !cardsByID[card.ID])
                .concat(fetchMoreResult.cardSearch.items),
            },
          };
        },
      });

      const refetchCardRequests = fetchMoreCardRequests({
        variables: {
          input: {
            requestedForIDs: refetchUserIDs,
            statuses: [CARD_REQUEST_STATUS.IN_REVIEW],
          },
        },
        updateQuery: (prev, { fetchMoreResult }) => {
          if (!fetchMoreResult) {
            return prev;
          }

          const cardRequestsByID = keyBy(fetchMoreResult.cardRequestSearch, "ID");

          return {
            ...prev,
            cardRequestSearch: prev.cardRequestSearch
              .filter((cardRequest) => !cardRequestsByID[cardRequest.ID])
              .concat(fetchMoreResult.cardRequestSearch),
          };
        },
      });

      return Promise.all([refetchCards, refetchCardRequests]);
    },
    [cardsVariables, fetchMoreCardRequests, fetchMoreCards, userIDs],
  );

  const cardRequestsByUserID = useMemo(
    () =>
      chain(cardRequestData?.cardRequestSearch ?? [])
        .groupBy("requestedFor.ID")
        .mapValues((cardRequests) => cardRequests.length)
        .value(),
    [cardRequestData],
  );

  return {
    data: {
      cardsByUserID,
      cardRequestsByUserID,
    },
    loading:
      cardsNetworkStatus === NetworkStatus.setVariables ||
      cardsNetworkStatus === NetworkStatus.loading ||
      cardRequestsNetworkStatus === NetworkStatus.setVariables ||
      cardRequestsNetworkStatus === NetworkStatus.loading,
    error: cardsError || cardRequestsError,
    refetch,
  };
};

export default useCardInfoColumnData;
