import { useCallback, useEffect, useMemo, useState } from "react";
import { NetworkStatus } from "apollo-client";
import { useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import { Notifier, Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import type { CardType } from "../../common/types";
import usePagination from "../../common/usePagination";
import { userHasFeatures } from "../../common/userHasFeatures";
import { AdjustLimitSidebar } from "../../components/AdjustLimitSidebar";
import ApplyTemplateModal from "../../components/CardActionModals/ApplyTemplate/ApplyTemplateModal";
import CloseAndReplaceModal from "../../components/CardActionModals/CloseAndReplaceModal";
// eslint-disable-next-line import/no-cycle
import CloseCardModal from "../../components/CardActionModals/CloseCardModal";
import LockCardModal from "../../components/CardActionModals/LockCardModal";
import LockMultiCardsModal from "../../components/CardActionModals/LockMultiCardsModal";
import UnlockCardModal from "../../components/CardActionModals/UnlockCardModal";
import UnlockMultiCardsModal from "../../components/CardActionModals/UnlockMultiCardsModal";
// eslint-disable-next-line import/no-cycle
import UpdateCardLimitModal from "../../components/CardActionModals/UpdateCardLimitModal";
import { CardControlsSidebar } from "../../components/CardControlsSidebar";
import IssueCardModal from "../../components/CardModals/IssueCardModal";
import { AutoCloseCardsModal } from "../../components/CardModalsV2/AutoCloseCardsModal";
import { BulkLockCardsModal } from "../../components/CardModalsV2/BulkLockCardsModal";
import { BulkUnlockCardsModal } from "../../components/CardModalsV2/BulkUnlockCardsModal";
import { CloseCardModal as CloseCardModalV2 } from "../../components/CardModalsV2/CloseCardModal";
import { LockCardModal as LockCardModalV2 } from "../../components/CardModalsV2/LockCardModal";
import { UnlockCardModal as UnlockCardModalV2 } from "../../components/CardModalsV2/UnlockCardModal";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import useSelectedRows from "../../components/Table/useSelectedRows";
import { DEFAULT_PAGE_LIMIT, GET_CARDS } from "../../services/graphql/queries";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { featureFlags } from "../../utils/featureFlags";
import { ReviewShippingPreferenceBanner } from "../cards-expiration/banners";
import CardsList from "./CardsList";
import FilterBar from "./FilterBar";
import type { FilterChangeHandler } from "./FilterBar/types";
import useFiltering from "./hooks/useFiltering";
import useSorting, { type SortingValue } from "./hooks/useSorting";
import { PageHeader, PageSubtitle, StyledButton } from "./styledComponents";
import type {
  Action,
  CardsPageProps,
  CardsQueryResponse,
  OnCompleteProps,
  StateProps,
} from "./types";

const PAGE_SIZE_OPTIONS = ["25", "50", "75", "100"];

export const Actions = {
  autoCloseCards: "autoCloseCards",
  updateCardLimit: "updateCardLimit",
  applyTemplate: "applyTemplate",
  closeCard: "closeCard",
  lockCard: "lockCard",
  unlockCard: "unlockCard",
  requestCard: "requestCard",
  issueCard: "issueCard",
  replaceCard: "replaceCard",
  lockCards: "lockCards",
  unlockCards: "unlockCards",
  cardsLimitChange: "cardsLimitChange",
  cardsClose: "cardsClose",
  editLock: "editLock",
  editCardControls: "editCardControls",
};

const defaultState = {
  selectedCards: [],
  selectedAction: null,
};

const CardsPage = ({ authUser }: CardsPageProps) => {
  const { toggles } = authUser;
  const virtualMultiCardEnabled = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const [{ selectedCards, selectedAction }, setState] = useState<StateProps>(defaultState);

  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.edit],
  });

  const canIssueCard = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.action.issue],
  });

  const hasAdminLockFlag = useFlag("release-admin-lock");

  const showCardControlsSidebar = selectedCards && selectedAction === Actions.editCardControls;

  const showUpdateCardLimitModal =
    (selectedCards && selectedAction === Actions.updateCardLimit) ||
    selectedAction === Actions.cardsLimitChange;
  const showApplyTemplateModal = selectedCards && selectedAction === Actions.applyTemplate;
  const showCloseCardModal =
    (selectedCards && selectedAction === Actions.closeCard) ||
    selectedAction === Actions.cardsClose;
  const showLockCardModal = selectedCards && selectedAction === Actions.lockCard;
  const showUnlockCardModal = selectedCards && selectedAction === Actions.unlockCard;
  const showReplaceCardModal = selectedCards && selectedAction === Actions.replaceCard;
  const showLockCards = selectedCards && selectedAction === Actions.lockCards;
  const showUnlockCards = selectedCards && selectedAction === Actions.unlockCards;
  const showEditLockModal = selectedCards && selectedAction === Actions.editLock;
  const showAutoCloseCards = selectedCards && selectedAction === Actions.autoCloseCards;

  const {
    filters,
    queryVariables: queryFilteringVariables,
    onChange: onFilteringChange,
    clear: clearFiltering,
  } = useFiltering();

  const [showIssueCardModal, setShowIssueCardModal] = useState(false);

  const {
    value: sortingValue,
    queryVariable: sortingQueryVariable,
    clear: clearSorting,
    onChange: onSortingChange,
  } = useSorting();

  const [{ selectedItems, selectedItemKeys }, setSelectedItems] = useSelectedRows<CardType>(
    [],
    "ID",
  );

  const { page, pageSize, resetPage, handlePageChange, handlePageSizeChange, currentOffset } =
    usePagination({
      pageSize: DEFAULT_PAGE_LIMIT,
      pageSizeOptions: PAGE_SIZE_OPTIONS,
      cacheName: "CARDS_PAGE_PAGINATION",
      setSelectedItems,
    });

  const { data, error, refetch, variables, networkStatus, startPolling, stopPolling } =
    useQuery<CardsQueryResponse>(GET_CARDS, {
      variables: {
        limit: pageSize,
        offset: currentOffset,
        behavior: queryFilteringVariables.behavior,
        ispendingclose: queryFilteringVariables.ispendingclose,
        search: queryFilteringVariables.search,
        format: queryFilteringVariables.format,
        status: queryFilteringVariables.status,
        includeguestcards: queryFilteringVariables.includeguestcards,
        sort: sortingQueryVariable,
        templateids: queryFilteringVariables.templateids,
      },
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
    });

  const loading = useMemo(
    () =>
      [NetworkStatus.loading, NetworkStatus.refetch, NetworkStatus.setVariables].includes(
        networkStatus,
      ),
    [networkStatus],
  );

  useEffect(() => {
    if (!data?.cards?.items) {
      return;
    }

    if (data.cards.items.some((card) => card.isProvisioning)) {
      startPolling(5000);
    } else {
      stopPolling();
    }
  }, [data, startPolling, stopPolling]);

  useEffect(() => {
    const ids = new Set(selectedItems.map((item: CardType) => item.ID));
    const cards = data?.cards.items.filter((card: CardType) => ids.has(card.ID));

    setSelectedItems(cards || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.cards.items]);

  const handleClear = useCallback(() => {
    clearFiltering();
    clearSorting();
    resetPage();
    setSelectedItems([]);
  }, [clearFiltering, resetPage, clearSorting, setSelectedItems]);

  const handleFilteringChange = useCallback<FilterChangeHandler>(
    (...params) => {
      onFilteringChange(...params);
      resetPage();
      setSelectedItems([]);
    },
    [resetPage, onFilteringChange, setSelectedItems],
  );

  const handleSortingChange = useCallback(
    (value: SortingValue) => {
      onSortingChange(value);
      resetPage();
      setSelectedItems([]);
    },
    [resetPage, onSortingChange, setSelectedItems],
  );
  const history = useHistory();

  const handleActionClick = (cards: CardType[], action: Action) => {
    setState({
      selectedCards: cards,
      selectedAction: action,
    });
  };

  const handleOnComplete = ({ message, description, refetchData }: OnCompleteProps) => {
    if (refetchData) void refetch();

    if (showReplaceCardModal) {
      setSelectedItems(
        selectedItems.filter((item) => selectedCards.every((card) => card.ID !== item.ID)),
      );
    }

    setState(defaultState);
    if (message && description)
      Notifier.notification({
        type: "success",
        message,
        description,
      });
  };

  const handleCompleteV2 = useCallback(async () => {
    setState(defaultState);
    await refetch();
  }, [refetch]);

  const handleCardsChangeStatus = () => {
    setState(defaultState);
  };

  const handleOnCancel = useCallback(() => {
    setState(defaultState);
  }, [setState]);

  return (
    <>
      <PageHeader>
        <div>
          <PageTitle className="!mb-0">Manage Cards</PageTitle>
          <PageSubtitle>Issue and manage cards for your employees.</PageSubtitle>
        </div>
        {virtualMultiCardEnabled &&
          (hasCardManagementEnhancements ? (
            <Button
              variant="primary"
              size="large"
              text="New card"
              iconPosition="left"
              iconName="Plus"
              onClick={() => setShowIssueCardModal(true)}
              disabled={!canIssueCard}
            />
          ) : (
            <StyledButton
              onClick={() => setShowIssueCardModal(true)}
              type="primary"
              icon="plus"
              disabled={!canIssueCard}
            >
              New card
            </StyledButton>
          ))}
        <ReviewShippingPreferenceBanner />
      </PageHeader>
      {showIssueCardModal && (
        <IssueCardModal
          user={{}}
          authUser={authUser}
          onOk={null}
          onCancel={() => setShowIssueCardModal(false)}
          history={history}
          queryOptional={{
            query: GET_CARDS,
            variables,
          }}
        />
      )}
      {showCardControlsSidebar && (
        <CardControlsSidebar
          card={selectedCards[0]!}
          cardholder={selectedCards[0]!.cardholder}
          open
          onClose={handleOnCancel}
          onConfirm={handleCompleteV2}
        />
      )}
      {showUpdateCardLimitModal &&
        (hasCardManagementEnhancements ? (
          <AdjustLimitSidebar
            selectedCards={selectedCards}
            open
            onClose={handleOnCancel}
            onConfirm={handleCompleteV2}
          />
        ) : (
          <UpdateCardLimitModal
            actionType={selectedAction}
            cards={selectedCards}
            onOk={handleOnComplete}
            onCancel={handleOnCancel}
          />
        ))}
      {showApplyTemplateModal && (
        <ApplyTemplateModal
          actionType={selectedAction}
          cards={selectedCards}
          onCancel={handleOnCancel}
        />
      )}
      {showCloseCardModal &&
        (hasAdminLockFlag && selectedCards.length === 1 ? (
          <CloseCardModalV2
            card={selectedCards[0]!}
            cardholder={selectedCards[0]!.cardholder}
            isOpen
            onClose={handleOnCancel}
            onConfirm={handleCompleteV2}
          />
        ) : (
          <CloseCardModal
            actionType={selectedAction}
            cards={selectedCards}
            onOk={handleOnComplete}
            onCancel={handleOnCancel}
          />
        ))}
      {showLockCardModal &&
        (hasAdminLockFlag && selectedCards.length === 1 ? (
          <LockCardModalV2
            card={selectedCards[0]!}
            cardholder={selectedCards[0]!.cardholder}
            isOpen
            onClose={handleOnCancel}
            onConfirm={handleCompleteV2}
          />
        ) : (
          <LockCardModal cards={selectedCards} onOk={handleOnComplete} onCancel={handleOnCancel} />
        ))}
      {showUnlockCardModal &&
        (hasAdminLockFlag && selectedCards.length === 1 ? (
          <UnlockCardModalV2
            card={selectedCards[0]!}
            cardholder={selectedCards[0]!.cardholder}
            isOpen
            onClose={handleOnCancel}
            onConfirm={handleCompleteV2}
          />
        ) : (
          <UnlockCardModal
            cards={selectedCards}
            onOk={handleOnComplete}
            onCancel={handleOnCancel}
          />
        ))}
      {showReplaceCardModal && (
        <CloseAndReplaceModal
          cards={selectedCards}
          onOk={handleOnComplete}
          onCancel={handleOnCancel}
        />
      )}
      {showAutoCloseCards && (
        <AutoCloseCardsModal
          isOpen
          cards={selectedCards}
          onClose={handleOnCancel}
          onConfirm={handleCompleteV2}
        />
      )}
      {showLockCards &&
        (hasAdminLockFlag ? (
          <BulkLockCardsModal
            isOpen
            cards={selectedCards}
            onClose={handleOnCancel}
            onConfirm={handleCardsChangeStatus}
          />
        ) : (
          <LockMultiCardsModal
            cards={selectedCards}
            onOk={handleCardsChangeStatus}
            onCancel={handleOnCancel}
          />
        ))}
      {showUnlockCards &&
        (hasAdminLockFlag ? (
          <BulkUnlockCardsModal
            isOpen
            cards={selectedCards}
            onClose={handleOnCancel}
            onConfirm={handleCardsChangeStatus}
          />
        ) : (
          <UnlockMultiCardsModal
            cards={selectedCards}
            onOk={handleCardsChangeStatus}
            onCancel={handleOnCancel}
          />
        ))}
      {hasAdminLockFlag && showEditLockModal && (
        <LockCardModalV2
          card={selectedCards[0]!}
          cardholder={selectedCards[0]!.cardholder}
          isOpen
          onClose={handleOnCancel}
          onConfirm={handleCompleteV2}
        />
      )}
      <Section>
        <Spin spinning={loading && !data?.cards} bordered>
          <FilterBar
            filters={filters}
            onFilterChange={handleFilteringChange}
            onClear={handleClear}
          />
          <CardsList
            cards={data?.cards.items ?? []}
            loading={loading}
            error={error}
            toggles={toggles}
            paginationParams={{
              pagination: {
                ...data?.cards.pagination,
                current: page,
                pageSize,
                pageSizeOptions: PAGE_SIZE_OPTIONS,
                showSizeChanger: true,
                onShowSizeChange: handlePageSizeChange,
                hideOnSinglePage: false,
              },
              limit: DEFAULT_PAGE_LIMIT,
              onPageChanged: handlePageChange(data?.cards.pagination),
            }}
            rowSelection={{
              selectedRowKeys: selectedItemKeys,
              selectedItems,
              onChange: (_, items) => {
                setSelectedItems(items);
              },
              getCheckboxProps: (card?: CardType) => ({
                disabled: card
                  ? card.isProvisioning || card.isPendingClose || !hasEditAccess
                  : false,
                "aria-label": card
                  ? `Select card ${card.firstName}${card.cardholder?.fullName ? ` for ${card.cardholder.fullName}` : ""}${
                      card.isProvisioning ? " (provisioning)" : ""
                    }${card.isPendingClose ? " (pending close)" : ""}${
                      hasEditAccess ? "" : " (no edit access)"
                    }`
                  : "Select all cards",
              }),
            }}
            sortingParams={{ value: sortingValue, onChange: handleSortingChange }}
            onActionClick={handleActionClick}
          />
        </Spin>
      </Section>
    </>
  );
};

export default withAuthUser(CardsPage);
