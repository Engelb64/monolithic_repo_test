import { useContext, useEffect, useMemo } from "react";
import { NetworkStatus } from "apollo-client";
import { useQuery } from "react-apollo";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import type { IAuthUser } from "../../UserInfoPage/types";
import { GET_CARD, GET_CARDHOLDER } from "../queries";
import type { GetCardholderQueryResponse, GetCardQueryResponse, useDataResponse } from "../types";

const useData = (cardID: string): useDataResponse => {
  const authUser = useContext<IAuthUser>(AuthUserContext);

  const {
    data: cardData,
    error: cardError,
    refetch: refetchCard,
    networkStatus: cardNetworkStatus,
    startPolling,
    stopPolling,
  } = useQuery<GetCardQueryResponse>(GET_CARD, {
    variables: {
      ID: cardID,
    },
    notifyOnNetworkStatusChange: true,
  });

  useEffect(() => {
    if (!cardData?.card) {
      return;
    }

    if (cardData.card.isProvisioning) {
      startPolling(2000);
    } else {
      stopPolling();
    }
  }, [cardData, startPolling, stopPolling]);

  const {
    data: cardholderData,
    loading: cardholderLoading,
    error: cardholderError,
  } = useQuery<GetCardholderQueryResponse>(GET_CARDHOLDER, {
    variables: {
      ID: cardData?.card.cardholderID,
      orgID: authUser.organization.ID,
    },
    skip: !cardData?.card.cardholderID,
  });

  const loading =
    cardNetworkStatus === NetworkStatus.loading ||
    cardNetworkStatus === NetworkStatus.refetch ||
    cardNetworkStatus === NetworkStatus.setVariables ||
    cardholderLoading;

  const error = cardError || cardholderError;
  const cardholder = cardholderData?.user;

  const cardWithDefaultValues = useMemo(
    () =>
      cardData?.card && {
        ...cardData.card,
        cardBehavior: cardData.card.cardBehavior ?? "standard",
        cardFormat: cardData.card.cardFormat ?? "physical",
      },
    [cardData?.card],
  );

  return {
    card: cardWithDefaultValues,
    cardholder,
    loading,
    error,
    refetchCard,
  };
};

export default useData;
