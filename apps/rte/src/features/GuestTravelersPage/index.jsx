import { useCallback, useMemo, useState } from "react";
import { get, includes, isEmpty, isEqual, isNil } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import { Checkbox, Button as LegacyButton, Notifier, Spin } from "@core/ui-legacy";
import colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useCardInfoColumnData from "../../common/useCardInfoColumnData";
import usePagination from "../../common/usePagination";
import usePersistentCache from "../../common/usePersistentCache";
import { userHasFeatures } from "../../common/userHasFeatures";
import CardApprovalRequestModal from "../../components/CardModals/CardApprovalRequestModal";
import CardApprovalRequestModalV2 from "../../components/CardModals/CardApprovalRequestModalV2/CardApprovalRequestModalV2";
import IssueCardModal, { GET_USER_CARD_ITEMS } from "../../components/CardModals/IssueCardModal";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import PageTitle from "../../components/PageTitle";
import ReviewCardRequestModal from "../../components/ReviewCardRequestModal";
import SearchBox from "../../components/SearchBox";
import Section from "../../components/Section";
import { DEFAULT_PAGE_LIMIT, GET_USERS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { Actions } from "../CardsPage";
import GuestTravelersList from "./GuestTravelersList";

const CheckboxStyled = sansProps(styled)(Checkbox)`
  margin-left: 0.75rem !important;
`;

const ClearFiltersButton = styled(LegacyButton)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${colors.link_blue} !important;
    font-size: 1rem;
    float: right;
  }
`;

const SearchBoxStyled = styled(SearchBox)`
  width: 20%;

  .ant-input-lg {
    border-radius: 25px;
    border: 1px solid ${colors.fog_gray};
    background-color: #fff !important;
  }
`;

const GuestTravelersPage = ({ authUser, history }) => {
  const {
    currencyCode,
    organization: { cardPrograms },
    roles,
  } = authUser;

  const searchKey = "guest-travelers-search";
  const sortKey = "guest-travelers-sorter";
  const defaultSorter = { columnKey: "fullName", order: "ascend" };
  const storageSort = sessionStorage.getItem(sortKey);
  const storageSearch = sessionStorage.getItem(searchKey);
  const searchVal = storageSearch ? JSON.parse(storageSearch) : undefined;
  const [sorter, setSorter] = useState(
    storageSort && !isEmpty(storageSort) ? JSON.parse(storageSort) : defaultSorter,
  );
  const [statusFilter, setStatusFilter] = useState(
    includes(["cardLimit", "cardStatus"], sorter.columnKey)
      ? [`${sorter.columnKey}|${sorter.order}`]
      : [],
  );
  const [userToDeactivate, setUserToDeactivate] = useState(null);
  const [{ selectedUser, action }, setState] = useState({
    selectedUser: null,
    action: null,
  });

  const [reviewCardRequestModalData, setReviewCardRequestModalData] = useState(null);

  const [isKeyPressed, setIsKeyPressed] = usePersistentCache("GuestTravelersPageSearch", {
    searchPrefix: searchVal || undefined, // undefined is not passed as variable prefix
    enterKey: !!searchVal,
  });

  const [filters, setFilters] = usePersistentCache("GuestTravelersPage", {
    searchFieldValue: searchVal,
    showDeactivated: false,
  });

  const { page, handlePageChange, currentOffset, resetPage } = usePagination({
    pageSize: DEFAULT_PAGE_LIMIT,
    cacheName: "GUEST_TRAVELERS_PAGE_PAGINATION",
  });

  const showRequestCardModal = selectedUser && action === Actions.requestCard;
  const showIssueCardModal = selectedUser && action === Actions.issueCard;

  const { showDeactivated, searchFieldValue } = filters;
  const { searchPrefix, enterKey } = isKeyPressed;

  const hasVirtualMultiCardsFlag = useMemo(
    () => userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [authUser.toggles],
  );
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  const prioritizeRole = useMemo(() => {
    if (roles?.includes(RoleCode.TM)) {
      return RoleCode.TM;
    }
    if (roles?.includes(RoleCode.travelArranger)) {
      return RoleCode.travelArranger;
    }
    return null;
  }, [roles]);

  const { data, loading, error, refetch } = useQuery(GET_USERS, {
    variables: {
      limit: DEFAULT_PAGE_LIMIT,
      archived: showDeactivated,
      prefix: searchPrefix,
      sortby: sorter?.columnKey,
      order: sorter?.order,
      showcarditems: !hasVirtualMultiCardsFlag,
      offset: currentOffset,
      prioritizeRole,
    },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const userIDs = useMemo(() => data?.users.items.map((user) => user.ID) ?? [], [data]);

  const {
    data: cardInfoColumnData,
    loading: cardInfoColumnLoading,
    error: cardInfoColumnError,
    refetch: refetchCardInfoColumn,
  } = useCardInfoColumnData(userIDs, !hasVirtualMultiCardsFlag);

  const handleKeyPress = (e) => {
    if (e.keyCode === 8 && enterKey) {
      setFilters({
        ...filters,
        searchFieldValue: null,
      });
      resetPage();
      setIsKeyPressed({ enterKey: false, searchPrefix: undefined });
      sessionStorage.setItem(searchKey, JSON.stringify(""));
    }
  };

  const handleEnterKeyPress = () => {
    setIsKeyPressed({
      enterKey: true,
      searchPrefix:
        !isNil(searchFieldValue) && searchFieldValue.length >= 2 ? searchFieldValue : undefined,
    });
  };

  const handleSearchValue = (value) => {
    setFilters({
      ...filters,
      searchFieldValue: value,
      pageNumber: undefined,
      offset: undefined,
      prevOffsets: [],
    });
  };

  const onFilterChange = (value) => {
    const [columnKey, order] = isEmpty(value) ? ["", ""] : value.split("|");
    setSorter({ columnKey, order });
    setStatusFilter([value]);
    sessionStorage.setItem(sortKey, JSON.stringify({ columnKey, order }));
    resetPage();
  };

  const clearFilters = async () => {
    if (
      !filters.searchFieldValue &&
      isEqual(sorter.columnKey, defaultSorter.columnKey) &&
      isEqual(sorter.order, defaultSorter.order)
    ) {
      await refetch({
        limit: DEFAULT_PAGE_LIMIT,
        sortby: sorter?.columnKey,
        order: sorter?.order,
      });
    }
    setSorter(defaultSorter);
    setStatusFilter([]);
    sessionStorage.setItem(sortKey, JSON.stringify(defaultSorter));
    sessionStorage.setItem(searchKey, JSON.stringify(""));
    setFilters({
      ...filters,
      searchFieldValue: null,
      showDeactivated: false,
    });
    resetPage();
    setIsKeyPressed({ enterKey: false, searchPrefix: undefined });
  };

  const sortChange = async (pagination, filter, sortOrder) => {
    if (
      !isEmpty(sortOrder) &&
      !includes(["cardStatus", "cardLimit"], sortOrder.columnKey) &&
      (!isEqual(sorter.columnKey, sortOrder.columnKey) || !isEqual(sorter.order, sortOrder.order))
    ) {
      resetPage();
      setStatusFilter([]);
      setSorter(sortOrder);
      sessionStorage.setItem(sortKey, JSON.stringify(sortOrder));
    }
  };

  const handleDeactivationToggle = useCallback(
    (e) => {
      const value = e.target.checked;
      setFilters({
        ...filters,
        showDeactivated: value,
      });
      resetPage();
      refetch({ limit: DEFAULT_PAGE_LIMIT, archived: value });
    },
    [filters, refetch, resetPage, setFilters],
  );

  const handleSendWelcomeEmail = (user) => {
    API.sendWelcomeEmail(user.ID)
      .then(() =>
        Notifier.notification({
          type: "success",
          message: `Send welcome email`,
          description: `${user.fullName} has been sent a welcome email`,
        }),
      )
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Send welcome email",
          description: "Oops. There was a problem sending the welcome email. Please try again.",
        });
      });
  };

  const handleEditGuestTraveler = (id) => {
    const editUserRoute = Routes.constructRoute(Routes.GUEST_TRAVELER_EDIT, {
      id,
    });
    history.push(editUserRoute);
  };

  const handleDeactivateSuccess = () => {
    setUserToDeactivate(null);
    refetch({ limit: DEFAULT_PAGE_LIMIT, archived: filters.showDeactivated });
    resetPage();
  };

  const handleViewGuestTraveler = (id) => {
    const viewGuestTravelerRoute = Routes.constructRoute(Routes.GUEST_TRAVELER_INFO, {
      id,
    });
    history.push(viewGuestTravelerRoute);
  };

  const toggleModal = useCallback((selectedUser = null, action = null) => {
    setState({
      selectedUser,
      action,
    });
  }, []);

  const handleRequestCardCancel = useCallback(() => {
    if (selectedUser) {
      refetchCardInfoColumn([selectedUser.ID]);
    }

    toggleModal();
  }, [refetchCardInfoColumn, selectedUser, toggleModal]);

  const handleRequestCardSuccess = useCallback(
    (name) => {
      handleRequestCardCancel();

      Notifier.notification({
        type: "success",
        message: `Card has been requested`,
        description: `A card has been requested for ${name}.`,
      });
    },
    [handleRequestCardCancel],
  );

  const handleIssueCardCancel = useCallback(() => {
    if (selectedUser) {
      refetchCardInfoColumn([selectedUser.ID]);
    }

    toggleModal();
  }, [refetchCardInfoColumn, selectedUser, toggleModal]);

  const handleIssueCardSuccess = (name) => {
    handleIssueCardCancel();

    Notifier.notification({
      type: "success",
      message: `Card issued to ${name}`,
      description: `${name}’s new CenterCard is on its way.`,
    });
  };

  const addNewGuest = () => {
    if (hasCardManagementEnhancements) {
      return [
        <Button
          key="create-new-guest-btn"
          text="New guest"
          size="large"
          iconName="Plus"
          iconPosition="left"
          onClick={() => history.push(Routes.USER_CREATE, { creatorType: RoleCode.travelArranger })}
        />,
      ];
    }
    return [
      <LegacyButton
        id="create-new-guest-btn"
        key="create-new-guest-btn"
        data-testid="create-new-guest-btn"
        type="primary"
        icon="plus"
        size="large"
        onClick={() => history.push(Routes.USER_CREATE, { creatorType: RoleCode.travelArranger })}
      >
        New guest
      </LegacyButton>,
    ];
  };

  const handleReviewCardRequestModalClose = useCallback(() => {
    setReviewCardRequestModalData(null);
  }, []);

  const pageTitleLabel = hasVirtualMultiCardsFlag ? "Guests" : "Guest Travelers";

  const handleRequestCardModal = useCallback((user) => {
    setState({
      selectedUser: user,
      action: Actions.requestCard,
    });
  }, []);

  const handleIssueCardModal = useCallback((user) => {
    setState({
      selectedUser: user,
      action: Actions.issueCard,
    });
  }, []);

  return (
    <>
      <PageTitle actions={addNewGuest()}>{pageTitleLabel}</PageTitle>
      <Section>
        <SearchBoxStyled
          value={searchFieldValue}
          onPressEnter={handleEnterKeyPress}
          onSearch={handleSearchValue}
          onKeyDown={handleKeyPress}
          allowClear={!enterKey}
          iconOption="suffix"
          dependency={filters.showDeactivated}
          placeholder="Search users"
        />
        <CheckboxStyled
          hasPagination={get(data, "users.pagination.pages", 1) > 1}
          data-testid="toggle-showing-users"
          defaultChecked={filters.showDeactivated}
          onChange={handleDeactivationToggle}
          checked={filters.showDeactivated}
        >
          Show deactivated users
        </CheckboxStyled>
        <ClearFiltersButton
          id="clear-guest-travelers-filters-btn"
          key="clear-guest-travelers-filters-btn"
          data-testid="clear-guest-travelers-filters-btn"
          type="link"
          size="large"
          onClick={clearFilters}
        >
          Clear all filters & sorting
        </ClearFiltersButton>
      </Section>
      {userToDeactivate && (
        <DeactivateUserModal
          {...{
            userID: userToDeactivate.ID,
            userName: userToDeactivate.fullName,
            roles: userToDeactivate.roles,
            onClose: () => setUserToDeactivate(null),
            onDeactivate: handleDeactivateSuccess,
          }}
        />
      )}
      {showRequestCardModal &&
        (hasVirtualMultiCardsFlag ? (
          <CardApprovalRequestModalV2
            user={selectedUser}
            authUser={authUser}
            onCancel={handleRequestCardCancel}
            history={history}
          />
        ) : (
          <CardApprovalRequestModal
            user={selectedUser}
            authUser={authUser}
            onOk={handleRequestCardSuccess}
            onCancel={toggleModal}
            history={history}
          />
        ))}
      {showIssueCardModal && (
        <IssueCardModal
          {...{
            user: selectedUser,
            authUser,
            onOk: handleIssueCardSuccess,
            onCancel: handleIssueCardCancel,
            history,
            isCardholderEditable: false,
          }}
        />
      )}
      <ReviewCardRequestModal
        {...{
          cardRequestID: reviewCardRequestModalData?.cardRequestID,
          onOk: handleReviewCardRequestModalClose,
          onCancel: handleReviewCardRequestModalClose,
          refetchQueries: isNil(reviewCardRequestModalData)
            ? null
            : [
                {
                  query: GET_USER_CARD_ITEMS,
                  variables: { id: reviewCardRequestModalData?.user.ID },
                },
              ],
        }}
      />
      <Section>
        <Spin spinning={loading && !get(data, "users")} bordered>
          <GuestTravelersList
            cardPrograms={cardPrograms}
            users={get(data, "users.items")}
            loading={loading}
            error={error || cardInfoColumnError}
            currencyCode={currencyCode}
            sorter={sorter}
            onFilterChange={onFilterChange}
            sortChange={sortChange}
            statusFilter={statusFilter}
            onSendWelcomeEmail={handleSendWelcomeEmail}
            onEditGuestTraveler={handleEditGuestTraveler}
            onDeactivate={setUserToDeactivate}
            onCardApprovalRequest={handleRequestCardModal}
            onIssueCard={handleIssueCardModal}
            authUser={authUser}
            onViewGuestTraveler={handleViewGuestTraveler}
            paginationParams={{
              pagination: {
                ...data?.users.pagination,
                current: page,
              },
              limit: DEFAULT_PAGE_LIMIT,
              onPageChanged: handlePageChange(data?.users.pagination),
            }}
            hasVirtualMultiCardsFlag={hasVirtualMultiCardsFlag}
            cardInfoColumnData={cardInfoColumnData}
            cardInfoColumnLoading={cardInfoColumnLoading}
          />
        </Spin>
      </Section>
    </>
  );
};

GuestTravelersPage.propTypes = {
  authUser: PropTypes.object,
  history: PropTypes.object,
};

export default withAuthUser(GuestTravelersPage);
