import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { NetworkStatus } from "apollo-client";
import { get, isEmpty, isEqual, isNil } from "lodash";
import { useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";

import { useFlag } from "@core/feature-flags/clients";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { Cardholder, CardType } from "../../common/types";
import useDelegateUser from "../../common/useDelegateUser";
import usePagination from "../../common/usePagination";
import usePersistentCache from "../../common/usePersistentCache";
import { userHasFeatures } from "../../common/userHasFeatures";
import ActivateCardDialog from "../../components/ActivateCardDialog";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { GET_MY_CARDS, MY_CARDS_PAGE_LIMIT } from "../../services/graphql/queries";
import { cardStatusCodesEnums } from "../../utils";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { SPAddressVerificationBanner } from "../cards-expiration/banners";
import { SearchIconStyled } from "../CardsPage/FilterBar/styles";
import type { IAuthUser } from "../UserInfoPage/types";
import ActionModals from "./CardListV2/components/ActionModals";
import MyCardsListV2 from "./CardListV2/MyCardsListV2";
import MyCardsList from "./MyCardsList";
import { SearchBoxStyled, StyledSpin } from "./styledComponents";
import type { ActionModalsType, Filters, MyCardsListProps, Sorter } from "./types";

const SEARCH_KEY = "cards-search";
const SORT_KEY = "cards-sorter";
const DEFAULT_SORTER: Sorter = {
  columnKey: "date",
  order: "ascend",
};

const SpendMyCards = () => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const [delegateUser] = useDelegateUser();
  const history = useHistory();
  const storageSort = sessionStorage.getItem(SORT_KEY);
  const storageSearch = sessionStorage.getItem(SEARCH_KEY);
  const searchVal = storageSearch ? JSON.parse(storageSearch) : undefined;
  const [sorter, setSorter] = useState(
    storageSort && !isEmpty(storageSort) ? JSON.parse(storageSort) : DEFAULT_SORTER,
  );
  const [activeModal, setActiveModal] = useState<ActionModalsType>();
  const [activeCard, setActiveCard] = useState<CardType>();

  const hasVirtualMultiCardFeatureFlag = userHasFeatures(authUser.toggles, [
    featureFlags.VIRTUAL_MULTI_CARD,
  ]);

  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  useEffect(() => {
    const delegateOf = authUser.delegateOf ?? [];

    if (delegateUser && delegateOf.some((user) => user.ID === delegateUser.ID)) {
      history.replace(
        hasVirtualMultiCardFeatureFlag ? Routes.SPEND_EXPENSES : Routes.MYCARD_EXPENSES,
      );
    }
  }, [authUser.delegateOf, delegateUser, history, hasVirtualMultiCardFeatureFlag]);

  const { page, handlePageChange, currentOffset, resetPage } = usePagination({
    pageSize: MY_CARDS_PAGE_LIMIT,
    cacheName: "MY_CARDS_PAGE_PAGINATION",
  });

  const [isActivateCardWizard, setIsActivateCardWizard] = useState(false);
  const [cardToActivate, setCardToActivate] = useState<CardType>();

  const [isKeyPressed, setIsKeyPressed] = usePersistentCache("CardSearch", {
    searchPrefix: searchVal || undefined, // undefined is not passed as variable prefix
    enterKey: !!searchVal,
  });

  const [filters, setFilters] = usePersistentCache<Filters>("MyCardsPage", {
    searchFieldValue: searchVal,
    prevOffsets: [],
  });

  const { searchFieldValue } = filters;
  const { searchPrefix, enterKey } = isKeyPressed;

  const { data, error, refetch, startPolling, stopPolling, networkStatus } = useQuery(
    GET_MY_CARDS,
    {
      variables: {
        limit: MY_CARDS_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        search: searchPrefix,
        offset: currentOffset,
        sort: `${sorter.columnKey}|${sorter.order === "ascend" ? "asc" : "desc"}`,
      },
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
    },
  );

  const loading =
    networkStatus === NetworkStatus.loading ||
    networkStatus === NetworkStatus.refetch ||
    networkStatus === NetworkStatus.setVariables;

  useEffect(() => {
    if (!data?.myCards?.items) {
      return;
    }

    if (data.myCards.items.some((card) => card.isProvisioning)) {
      startPolling(5000);
    } else {
      stopPolling();
    }
  }, [data, startPolling, stopPolling]);

  const handleEnterKeyPress = () => {
    setIsKeyPressed({
      enterKey: true,
      searchPrefix:
        !isNil(searchFieldValue) && searchFieldValue.length >= 2 ? searchFieldValue : undefined,
    });
  };

  const handleSearchValue = (value: string) => {
    setFilters({
      ...filters,
      searchFieldValue: value,
    });
    resetPage();
  };

  const onActiveCardSuccessful = () => {
    void refetch();
  };

  const handleKeyPress = (e: KeyboardEvent) => {
    if (e.keyCode === 8 && enterKey) {
      setFilters({
        ...filters,
        searchFieldValue: null,
      });
      resetPage();
      setIsKeyPressed({ enterKey: false, searchPrefix: undefined });
      sessionStorage.setItem(SEARCH_KEY, JSON.stringify(""));
    }
  };

  const sortChange: MyCardsListProps["sortChange"] = (_pagination, _filter, sortOrder) => {
    const newSort: Sorter = isEmpty(sortOrder.order) ? DEFAULT_SORTER : sortOrder;

    if (!isEqual(sorter.columnKey, newSort.columnKey) || !isEqual(sorter.order, newSort.order)) {
      resetPage();
      setSorter(newSort);
      sessionStorage.setItem(SORT_KEY, JSON.stringify(newSort));
    }
  };
  const cards = useMemo<CardType[]>(() => data?.myCards?.items, [data]);

  const handleCloseActionModal = useCallback(() => {
    setActiveModal(undefined);
    setActiveCard(undefined);
  }, [setActiveCard]);

  const handleOpenActionModal = useCallback(
    (modal: ActionModalsType, card: CardType) => {
      setActiveModal(modal);
      setActiveCard(card);
    },
    [setActiveCard],
  );

  const handleSuccessActionModal = useCallback(() => {
    setActiveModal(undefined);
    setActiveCard(undefined);
    // eslint-disable-next-line promise/prefer-await-to-then
    refetch().catch((e) => window.console.error(e));
  }, [refetch, setActiveCard]);

  return (
    <>
      <PageTitle>Cards</PageTitle>
      <SPAddressVerificationBanner />
      <Section>
        <SearchBoxStyled
          {...{
            placeholder: "Search cards",
            iconOption: "suffix",
            iconComponent: <SearchIconStyled />,
            value: searchFieldValue,
            onPressEnter: handleEnterKeyPress,
            onSearch: handleSearchValue,
            onKeyDown: handleKeyPress,
            allowClear: !enterKey,
          }}
        />
        <StyledSpin {...{ spinning: loading && !get(data, "myCards"), bordered: true }}>
          {hasCardManagementEnhancements ? (
            <MyCardsListV2
              cards={cards}
              handleOpenActionModal={handleOpenActionModal}
              setIsActivateCardWizard={setIsActivateCardWizard}
              setCardToActivate={setCardToActivate}
              loading={loading}
              error={error}
              paginationParams={{
                pagination: {
                  ...data?.myCards.pagination,
                  current: page,
                  hideOnSinglePage: false,
                },
                limit: MY_CARDS_PAGE_LIMIT,
                onPageChanged: handlePageChange(data?.myCards.pagination),
              }}
              sorter={sorter}
              sortChange={sortChange}
            />
          ) : (
            <MyCardsList
              cards={cards}
              setIsActivateCardWizard={setIsActivateCardWizard}
              setCardToActivate={setCardToActivate}
              loading={loading}
              error={error}
              paginationParams={{
                pagination: {
                  ...data?.myCards.pagination,
                  current: page,
                  hideOnSinglePage: false,
                },
                limit: MY_CARDS_PAGE_LIMIT,
                onPageChanged: handlePageChange(data?.myCards.pagination),
              }}
              sorter={sorter}
              sortChange={sortChange}
            />
          )}
        </StyledSpin>
        {isActivateCardWizard && (
          <ActivateCardDialog
            userID={data?.ID}
            phone={data?.phone}
            fraudEnrolled={data?.fraudEnrolled}
            cardsToActivate={[cardToActivate]}
            isModalOpen={isActivateCardWizard}
            setIsModalOpen={setIsActivateCardWizard}
            handleSuccessful={onActiveCardSuccessful}
          />
        )}
        {hasCardManagementEnhancements && activeCard && (
          <ActionModals
            activeModal={activeModal}
            card={activeCard}
            cardholder={authUser satisfies Cardholder}
            onCancel={handleCloseActionModal}
            onOk={handleSuccessActionModal}
          />
        )}
      </Section>
    </>
  );
};

export default SpendMyCards;
