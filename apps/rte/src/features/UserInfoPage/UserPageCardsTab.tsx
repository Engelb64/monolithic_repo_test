import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { NetworkStatus } from "apollo-client";
import { isNil } from "lodash";
import { useQuery } from "react-apollo";

import { Permissions, RoleCode } from "@core/access-checker";

import type { Cardholder, CardType } from "../../common/types";
import type { CardRequest } from "../../components/CardPreview/types";
import ComponentError from "../../components/ComponentError";
import ReviewCardRequestModalV2 from "../../components/ReviewCardRequestModalV2";
import { GET_CARDS } from "../../services/graphql/queries";
import { cardStatusCodesEnums } from "../../utils";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { Section } from "../CardDetailsPage/styles";
import type { CardsQueryResponse } from "../CardsPage/types";
import type { UserPageCardsTabProps } from "./types";
import { CardPageContainerStyled, CardStyled } from "./UserInfoPage-styled";
import UserPageCardDetails from "./UserPageCardDetails";
import UserPageCardRequestDetails from "./UserPageCardRequestDetails";

const UserPageCardsTab = forwardRef(
  (
    {
      user,
      cardRequestsError,
      refetchCardRequests,
      cardRequestsLoading,
      cardRequests,
    }: UserPageCardsTabProps,
    ref,
  ) => {
    const canReadCards = useIsUserEntitledTo({
      roles: [RoleCode.FM],
      permissions: [Permissions.cards.read],
    });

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
      skip: !user.ID || !canReadCards,
      notifyOnNetworkStatusChange: true,
    });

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

    const cardHolder: Cardholder = useMemo(
      () => ({
        ID: user.ID,
        fullName: user.fullName,
        firstName: user.firstName,
        lastName: user.lastName,
        billingAddress: user.billingAddress,
        defaultCostCenter: user.defaultCostCenter,
        roles: user.roles,
        fraudEnrolled: user.fraudEnrolled,
      }),
      [
        user.ID,
        user.billingAddress,
        user.defaultCostCenter,
        user.firstName,
        user.fraudEnrolled,
        user.fullName,
        user.lastName,
        user.roles,
      ],
    );

    const refetchCardRequestsAndCards = useCallback(
      () => Promise.all([refetchCardRequests(), refetchCards()]),
      [refetchCardRequests, refetchCards],
    );

    useImperativeHandle(ref, () => ({
      refetchCards,
    }));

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

    const [reviewCardRequestModalData, setReviewCardRequestModalData] = useState<string | null>(
      null,
    );

    const handleReviewCardRequest = useCallback((cardRequestID: string) => {
      setReviewCardRequestModalData(cardRequestID);
    }, []);

    const handleReviewCardRequestModalClose = useCallback(() => {
      setReviewCardRequestModalData(null);
    }, []);

    const isModalVisible = !isNil(reviewCardRequestModalData);

    if (cardsError || cardRequestsError) return <ComponentError size="large" />;

    return (
      <CardStyled
        {...{
          loading:
            cardsNetworkStatus === NetworkStatus.setVariables ||
            cardsNetworkStatus === NetworkStatus.loading ||
            cardsNetworkStatus === NetworkStatus.refetch ||
            cardRequestsLoading ||
            !user.ID,
          blur: itemsToRender.length > 0,
          spinBordered: itemsToRender.length === 0,
        }}
      >
        <CardPageContainerStyled>
          {itemsToRender.length === 0 && <Section>This user does not have any cards.</Section>}
          {itemsToRender.length > 0 &&
            itemsToRender.map((item) =>
              item._kind === "card" ? (
                <UserPageCardDetails
                  {...{
                    key: item.card.ID,
                    card: item.card,
                    cardHolder,
                    refetchCards,
                  }}
                />
              ) : (
                <UserPageCardRequestDetails
                  {...{
                    key: item.cardRequest.ID,
                    cardRequest: item.cardRequest,
                    handleReviewCardRequest,
                  }}
                />
              ),
            )}
        </CardPageContainerStyled>

        {/* @ts-expect-error This is an existing TS error that should be handled in future edit */}
        <ReviewCardRequestModalV2
          {...{
            isModalVisible,
            cardRequestID: reviewCardRequestModalData,
            onOk: handleReviewCardRequestModalClose,
            onCancel: handleReviewCardRequestModalClose,
            refetchQueries: isNil(reviewCardRequestModalData) ? null : refetchCardRequestsAndCards,
          }}
        />
      </CardStyled>
    );
  },
);

export default UserPageCardsTab;
