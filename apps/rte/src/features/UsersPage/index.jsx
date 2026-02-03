import { useCallback, useMemo, useState } from "react";
import { useQuery as useTanStackQuery } from "@tanstack/react-query";
import { get, includes, isEmpty, isEqual, isNil, isString } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled, { css } from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Checkbox, Button as LegacyButton, Notifier, Progress, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import SearchIcon from "../../assets/imgs/search-icon.svg?react";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import useCardInfoColumnData from "../../common/useCardInfoColumnData";
import { useImportCSV } from "../../common/useImportCSV";
import usePagination from "../../common/usePagination";
import usePersistentCache from "../../common/usePersistentCache";
import { userHasFeatures } from "../../common/userHasFeatures";
import IssueCardModal, { GET_USER_CARD_ITEMS } from "../../components/CardModals/IssueCardModal";
import IssueReplacementCardModal from "../../components/CardModals/IssueReplacementCardModal";
import SetCardStatusModal from "../../components/CardModals/SetCardStatusModal";
import UpdateCardLimitModal from "../../components/CardModals/UpdateCardLimitModal";
import DeactivateUserModal from "../../components/DeactivationUserModal";
import { DisableUserModal } from "../../components/DisableUserModal";
import ImportCSVModal from "../../components/ImportCSV/ImportCSVDialog";
import PageTitle from "../../components/PageTitle";
import ReviewCardRequestModal from "../../components/ReviewCardRequestModal";
import SearchBox from "../../components/SearchBox";
import Section from "../../components/Section";
import useSelectedRows from "../../components/Table/useSelectedRows";
import UserTypeSelect from "../../components/UserTypeSelect";
import { DEFAULT_PAGE_LIMIT, GET_USERS, IMPORT_USERS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { getOrgConfig, orgConfigQueryKey, useHasHRIS } from "../../services/rest/hris";
import { fileDownloadFromURL } from "../../utils";
import { IMPORT_TYPES } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { UpdateTeam } from "./UpdateTeamMenu";
import UserList from "./UserList";

const Search = styled((props) => <SearchBox {...props} />)`
  .ant-input {
    border-radius: 44px;
  }

  width: ${({ virtualMultiCardEnabled }) => (virtualMultiCardEnabled ? "17.875rem" : "20%")};

  ${({ virtualMultiCardEnabled }) =>
    virtualMultiCardEnabled &&
    css`
      height: 2rem;

      .ant-input {
        height: 2rem;
        border-radius: 2.75rem;
        padding: 0.38rem 3.5rem 0.38rem 1rem !important;
      }

      .ant-input-suffix {
        right: 1rem;
      }
    `}
`;

const SearchIconStyled = styled(SearchIcon)`
  height: 1rem;
  width: 1rem;
  margin-left: 0.3125rem;
`;

const CheckboxStyled = sansProps(styled, { hasPagination: true })(Checkbox)`
    ${css`
      margin-left: 0.75rem !important;
      align-items: center;
      display: flex;
      margin-bottom: 0 !important;

      .ant-checkbox {
        top: 0 !important;
      }

      ${({ virtualMultiCardEnabled }) =>
        virtualMultiCardEnabled &&
        css`
          height: 2rem;
        `}
    `}
`;

const DownloadListItemsButton = styled(LegacyButton)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    border: 0 !important;
    color: #166fbd !important;
    padding: 0;
  }

  :disabled {
    border: 0 !important;
    background-color: white;
  }
`;

const ClearFilterWrapper = styled.div`
  flex: 1;
  display: flex;
  justify-content: end;
`;

const ClearFiltersButton = styled(LegacyButton)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.link_blue} !important;
    font-size: 1rem;
  }
`;

const Actions = {
  issueCard: "issueCard",
  setCardStatus: "setCardStatus",
  updateCardLimit: "updateCardLimit",
  issueReplacementCard: "issueReplacementCard",
  disableUser: "disableUser",
  deactivateUser: "deactivateUser",
  reviewCardRequest: "reviewCardRequest",
};

const ContentWrapper = styled.div`
  display: flex;
  align-items: center;

  .ant-input {
    border-radius: 44px;
  }
`;

const StylesSubText = styled.div`
  color: ${Colors.monumental};
  font-size: 0.75rem;
`;

const ErrorBtn = styled(LegacyButton)`
  padding: 0;

  & * {
    color: ${Colors.link_blue};
  }

  & span {
    text-decoration: underline;
  }

  &[disabled] {
    & * {
      color: ${Colors.monumental};
    }
  }
`;

const handleSendWelcomeEmail = async (user) => {
  try {
    await API.sendWelcomeEmail(user.ID);

    Notifier.notification({
      type: "success",
      message: `Send welcome email`,
      description: `${user.fullName} has been sent a welcome email`,
    });
  } catch (error) {
    window.console.error(error);
    Notifier.notification({
      type: "error",
      message: "Send welcome email",
      description: "Oops. There was a problem sending the welcome email. Please try again.",
    });
  }
};

const UsersPage = ({ authUser, isInSandboxTools, history }) => {
  const {
    currencyCode,
    toggles,
    organization: { cardPrograms, ID: orgId },
    loginID,
  } = authUser;

  const virtualMultiCardEnabled = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );

  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.users.edit],
  });

  const canReadCards = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.read],
  });

  const [{ selectedUser, selectedCard, selectedCardRequestID, action }, setState] = useState({
    selectedUser: null,
    selectedUsers: null,
    selectedCard: null,
    selectedCardRequestID: null,
    action: null,
  });

  const { page, handlePageChange, currentOffset, resetPage } = usePagination({
    pageSize: DEFAULT_PAGE_LIMIT,
    cacheName: "USERS_PAGE_PAGINATION",
  });

  const [{ selectedItems, selectedItemKeys }, setSelectedItems] = useSelectedRows([]);

  const {
    setShowImportModal,
    setManualImportLoadingState,
    setImportError,
    bucketInfo,
    deactivateExistingItems,
    manualImportLoadingState,
    importError,
    showImportModal,
    setBucketInfo,
    setDeactivateItemsCheckbox,
  } = useImportCSV();
  const [validationError, setValidationError] = useState(null);
  const [downloadErrorData, setDownloadErrorData] = useState(null);
  const [cardPopupStatus, setCardPopupStatus] = useState(false);

  const searchKey = "users-search";
  const sortKey = "users-sorter";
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

  const [userType, setUserType] = useState("");

  const [isKeyPressed, setIsKeyPressed] = usePersistentCache("UsersPageSearch", {
    searchPrefix: searchVal || undefined, // undefined is not passed as variable prefix
    enterKey: !!searchVal,
  });
  const [filters, setFilters] = usePersistentCache("UsersPage", {
    searchFieldValue: searchVal,
    showDeactivated: false,
  });

  const { showDeactivated, searchFieldValue } = filters;
  const { searchPrefix, enterKey } = isKeyPressed;

  const { data, loading, error, refetch } = useQuery(GET_USERS, {
    variables: {
      limit: DEFAULT_PAGE_LIMIT,
      archived: showDeactivated,
      prefix: searchPrefix,
      sortby: sorter?.columnKey,
      order: sorter?.order,
      showcarditems: !virtualMultiCardEnabled,
      offset: currentOffset,
      usertype: userType,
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
  } = useCardInfoColumnData(userIDs, !virtualMultiCardEnabled || !canReadCards);

  const toggleModal = (
    // TODO Refactor to use object to pass params
    user = null,
    card = null,
    users = null,
    cardRequestID = null,
    actionParam = "",
  ) => {
    setState({
      selectedUser: user,
      selectedUsers: users,
      selectedCard: card,
      selectedCardRequestID: cardRequestID,
      action: actionParam,
    });
  };

  const errorImportDownloadButton = (URI) => (
    <DownloadListItemsButton icon="file-text" onClick={() => fileDownloadFromURL(URI)}>
      Download the error file
    </DownloadListItemsButton>
  );

  const errorImportNotifier = (URI) => {
    Notifier.notification({
      type: "error",
      message: `Import errors`,
      description: "Not all users were created. Download the error file for details.",
      btn: errorImportDownloadButton(URI),
    });
  };

  const warnImportNotifier = (URI) => {
    Notifier.notification({
      type: "warning",
      message: `Import successful`,
      description: "*Some non-critical issues were found. Download the error file for details.",
      btn: errorImportDownloadButton(URI),
      duration: 30,
    });
  };

  const getCardOrderingProcess = (info) => {
    if (info?.status && info?.progress) {
      const isError = ["completeWithWarning", "failed"].includes(info.status);

      if (info.jobStatus !== "pending" && info.jobStatus !== "active") {
        refetch();
      }

      let URI = "";
      if (isError) {
        const response = isString(info.response) ? JSON.parse(info.response) : info.response;
        if (typeof response === "object" && response?.downloadURI) {
          URI = response.downloadURI;
        }
      }

      if (!cardPopupStatus) {
        Notifier.notification({
          type: isError ? "error" : "plain",
          onClose: () => setCardPopupStatus(true),
          key: "notification-card_ordering",
          message: isError ? (
            <div
              style={{
                fontSize: "1rem",
                color: Colors.danger_red,
              }}
            >
              Error processing card orders
            </div>
          ) : (
            <div style={{ fontSize: "1rem" }}>Processing card orders</div>
          ),
          placement: "bottom-right",
          duration: info.status === "active" ? null : 30,
          style: {
            transform: "translateX(-50%)",
            animation: "none",
            zIndex: 1011,
            width: isError ? "36.5rem" : "34rem",
            maxWidth: "calc(100vw - 2rem)",
            bottom: "1.5rem",
            fontSize: "1rem",
            lineHeight: "1.5rem",
          },
          description: (
            <ContentWrapper>
              <div>
                <div>
                  {isError ? (
                    <span>
                      An email with the error file attached has been sent to <br /> {loginID}
                    </span>
                  ) : (
                    `An email will be sent to ${loginID} when the order is
                  complete. Closing this page will not disrupt the process.`
                  )}
                </div>
                {isError ? (
                  <ErrorBtn
                    type="link"
                    icon="file-text"
                    disabled={!URI}
                    onClick={() => fileDownloadFromURL(URI)}
                  >
                    Download error file
                  </ErrorBtn>
                ) : (
                  <>
                    <Progress
                      strokeLinecap="square"
                      percent={(info.progress.ordered / info.progress.total) * 100}
                      showInfo={false}
                      strokeWidth={4}
                    />
                    <StylesSubText>
                      {info.progress.ordered} of {info.progress.total} cards ordered
                    </StylesSubText>
                  </>
                )}
              </div>
            </ContentWrapper>
          ),
        });
      }
    }
  };

  const [importUsers, { loading: isLoadingUsers }] = useMutation(IMPORT_USERS, {
    onCompleted: async (res) => {
      setManualImportLoadingState(true);
      setDownloadErrorData(null);
      const jobID = get(res, "importUsers.ID");
      await API.checkImportUsersJobStatus({
        jobID,
        isReturnCount: true,
        onSuccess: async (count) => {
          setManualImportLoadingState(true);
          await refetch();
          setImportError(null);
          setManualImportLoadingState(false);
          setValidationError(null);
          setShowImportModal(false);
          if (downloadErrorData?.downloadURI) {
            if (downloadErrorData?.criticalErrRawCount)
              errorImportNotifier(downloadErrorData.downloadURI);
            else warnImportNotifier(downloadErrorData.downloadURI);
          } else {
            Notifier.notification({
              type: "success",
              message: `Import successful`,
              description: `${count} users records have been processed.`,
            });
          }
        },
        onError: (err) => {
          setImportError(err);
          setManualImportLoadingState(false);
        },
        setValidationError: setDownloadErrorData,
        checkCardOrderingProcess: getCardOrderingProcess,
      });
    },
  });

  const onImportCSV = async () => {
    setCardPopupStatus(false);

    try {
      await importUsers({
        variables: {
          fileName: bucketInfo.fileID,
        },
      });
    } catch (err) {
      setImportError({ message: err?.message?.replace("GraphQL error: ", "") });
      API.logError(API.LogLevel.error, {
        message: "GraphQL error in importUsers mutation",
        details: {
          error: err,
        },
      });
    }
  };

  const handleDeactivationToggle = (value) => {
    setFilters({
      ...filters,
      showDeactivated: value,
    });
    resetPage();
    refetch({ limit: DEFAULT_PAGE_LIMIT, archived: value, usertype: userType });
  };

  const handleIssueCard = (user) => {
    toggleModal(user, null, null, null, Actions.issueCard);
  };

  const handleIssueReplacementCard = ({ card, user }) => {
    toggleModal(user, { card }, null, null, Actions.issueReplacementCard);
  };

  const handleSetCardStatus = ({ card, user }, newStatus) => {
    toggleModal(user, { card, newStatus }, null, null, Actions.setCardStatus);
  };

  const handleDisable = (user) => {
    toggleModal(user, null, null, null, Actions.disableUser);
  };

  const handleDeactivateUser = (user) => {
    toggleModal(user, null, null, null, Actions.deactivateUser);
  };

  const handleUpdateCardLimit = ({ card, user }) => {
    toggleModal(user, { card }, null, null, Actions.updateCardLimit);
  };

  const handleViewUser = (id) => {
    const viewUserRoute = Routes.constructRoute(Routes.USER_INFO, { id });
    history.push(viewUserRoute);
  };

  const handleEditUser = (id) => {
    const editUserRoute = Routes.constructRoute(Routes.USER_EDIT, { id });
    history.push(editUserRoute);
  };

  const handleEditCards = (id) => {
    const viewUserCardsRoute = Routes.constructRoute(Routes.USER_INFO, { id });
    history.push(viewUserCardsRoute, { isCardsTab: true });
  };

  const handleIssueCardCancel = useCallback(() => {
    if (selectedUser) {
      refetchCardInfoColumn([selectedUser.ID]);
    }

    toggleModal();
  }, [refetchCardInfoColumn, selectedUser]);

  const handleIssueCardSuccess = useCallback(
    (name, isVirtual) => {
      handleIssueCardCancel();

      if (!isVirtual) {
        Notifier.notification({
          type: "success",
          message: `Card issued to ${name}`,
          description: `New CenterCard for ${name} is being sent to company address.`,
        });
      }
    },
    [handleIssueCardCancel],
  );

  const handleIssueReplacementCardSuccess = (name) => {
    toggleModal();
    Notifier.notification({
      type: "success",
      message: `Replacement card issued`,
      description: `${name}'s new CenterCard is on its way.`,
    });
  };

  const handleSetCardStatusSuccess = (config) => {
    toggleModal();
    if (!isNil(config)) {
      Notifier.notification({
        type: "success",
        message: config.message,
        description: config.description,
      });
    }
  };

  const handleUpdateCardLimitSuccess = (name) => {
    toggleModal();
    Notifier.notification({
      type: "success",
      message: "Card limit changed",
      description: `${name}'s card limit has been changed successfully.`,
    });
  };

  const handleDeactivateSuccess = () => {
    setSelectedItems(selectedItems.filter(({ ID }) => selectedUser.ID !== ID));
    toggleModal();
    refetch({
      limit: DEFAULT_PAGE_LIMIT,
      archived: showDeactivated,
      usertype: userType,
    });
    resetPage();
  };

  const onApproverAssign = ({ newSelectedKeys }) => {
    if (newSelectedKeys.length === 0) {
      setSelectedItems([]);
    } else {
      setSelectedItems(selectedItems.filter(({ ID }) => newSelectedKeys.includes(ID)));
    }
  };

  const handleEnterKeyPress = () => {
    setIsKeyPressed({
      enterKey: true,
      searchPrefix:
        !isNil(searchFieldValue) && searchFieldValue.length >= 2 ? searchFieldValue : undefined,
    });
  };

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

  const handleSearchValue = (value) => {
    setFilters({
      ...filters,
      searchFieldValue: value,
    });
    resetPage();
  };

  const onFilterChange = (value) => {
    const [columnKey, order] = isEmpty(value) ? ["", ""] : value.split("|");
    setSorter({ columnKey, order });
    setStatusFilter([value]);
    sessionStorage.setItem(sortKey, JSON.stringify({ columnKey, order }));
    resetPage();
  };

  const onUserTypeChange = async (values) => {
    let userTypeData = "";
    if (values.length !== 0 && values.length !== 2) {
      userTypeData = values.includes("guest") ? "guest" : "employee";
    }

    await refetch({
      limit: DEFAULT_PAGE_LIMIT,
      sortby: sorter?.columnKey,
      order: sorter?.order,
      usertype: userTypeData,
    });
    setUserType(userTypeData);
  };

  const clearFilters = async () => {
    if (
      !searchFieldValue &&
      isEqual(sorter.columnKey, defaultSorter.columnKey) &&
      isEqual(sorter.order, defaultSorter.order)
    ) {
      await refetch({
        limit: DEFAULT_PAGE_LIMIT,
        sortby: sorter?.columnKey,
        order: sorter?.order,
        usertype: userType,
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

  const handleReviewCardRequest = useCallback((user, cardRequestID) => {
    toggleModal(user, null, null, cardRequestID, Actions.reviewCardRequest);
  }, []);

  const handleReviewCardRequestModalClose = useCallback(() => {
    toggleModal(null);
  }, []);

  const showIssueCardModal = selectedUser && action === Actions.issueCard;
  const showSetCardStatusModal = selectedUser && selectedCard && action === Actions.setCardStatus;
  const showUpdateCardLimitModal =
    selectedUser && selectedCard && action === Actions.updateCardLimit;
  const showIssueReplacementCardModal =
    selectedUser && selectedCard && action === Actions.issueReplacementCard;
  const showDisableModal = selectedUser && action === Actions.disableUser;
  const showDeactivateModal = selectedUser && action === Actions.deactivateUser;

  const hasGuestTravelerToggle = toggles.includes("web.ui.travel.guestTraveler");

  const hasHRIS = useHasHRIS();
  const orgConfig = useTanStackQuery({
    queryKey: orgConfigQueryKey({ orgId }),
    enabled: hasHRIS,
    queryFn: getOrgConfig,
  });

  return (
    <>
      {!isInSandboxTools && (
        <div className="mb-8 flex justify-between">
          <PageTitle className="!mb-0">Users</PageTitle>
          <div className="flex gap-2">
            <ImportCSVModal
              key="import-csv-btn"
              fieldName={IMPORT_TYPES.users}
              uploading={(defaultArgs) =>
                API.uploadUsersFile({
                  ...defaultArgs,
                  setValidationError,
                })
              }
              importAction={onImportCSV}
              importError={importError}
              setImportError={setImportError}
              isLoading={isLoadingUsers || manualImportLoadingState}
              showImportModal={showImportModal}
              setShowImportModal={setShowImportModal}
              setBucketInfo={setBucketInfo}
              deactivateExistingItems={deactivateExistingItems}
              setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
              setManualImportLoadingState={setManualImportLoadingState}
              buttonSize="large"
              validationError={validationError}
              setValidationError={setValidationError}
              downloadAction={API.exportUsers}
              isDownloadEnabled
              disableImport={!hasEditAccess}
            />
            {orgConfig?.data?.orgId ? (
              <UpdateTeam
                key="update-item"
                history={history}
                orgConfig={orgConfig.data}
                disabled={!hasEditAccess}
              />
            ) : (
              <Button
                id="create-new-user-btn"
                data-testid="create-new-user-btn"
                text="Add new user"
                iconName="Plus"
                iconPosition="left"
                size="large"
                onClick={() => history.push(Routes.USER_CREATE, { creatorType: RoleCode.FM })}
                type="button"
                disabled={!hasEditAccess}
              />
            )}
          </div>
        </div>
      )}
      <Section style={{ display: "flex" }}>
        <Search
          {...{
            virtualMultiCardEnabled,
            placeholder: virtualMultiCardEnabled ? "Search users" : undefined,
            value: searchFieldValue,
            onPressEnter: handleEnterKeyPress,
            onSearch: handleSearchValue,
            onKeyDown: handleKeyPress,
            allowClear: !enterKey,
            iconOption: "suffix",
            dependency: showDeactivated,
            iconComponent: virtualMultiCardEnabled ? <SearchIconStyled /> : undefined,
          }}
        />
        {hasGuestTravelerToggle && (
          <UserTypeSelect
            {...{
              onChange: onUserTypeChange,
              virtualMultiCardEnabled,
            }}
          />
        )}
        <CheckboxStyled
          virtualMultiCardEnabled={virtualMultiCardEnabled}
          hasPagination={get(data, "users.pagination.pages", 1) > 1}
          data-testid="toggle-showing-users"
          id="show-deactivated-users-checkbox"
          defaultChecked={showDeactivated}
          onChange={(e) => handleDeactivationToggle(e.target.checked)}
          checked={showDeactivated}
          aria-label="Show deactivated users"
          aria-checked={showDeactivated}
        >
          Show deactivated users
        </CheckboxStyled>
        <ClearFilterWrapper>
          <ClearFiltersButton
            id="clear-users-filters-btn"
            key="clear-users-filters-btn"
            data-testid="clear-users-filters-btn"
            type="link"
            size="large"
            onClick={clearFilters}
          >
            Clear all filters & sorting
          </ClearFiltersButton>
        </ClearFilterWrapper>
      </Section>

      {showIssueCardModal && (
        <IssueCardModal
          user={selectedUser}
          authUser={authUser}
          onOk={handleIssueCardSuccess}
          onCancel={handleIssueCardCancel}
          history={history}
          isCardholderEditable={false}
        />
      )}
      {showSetCardStatusModal && (
        <SetCardStatusModal
          user={selectedUser}
          card={selectedCard.card}
          newStatus={selectedCard.newStatus}
          onOk={handleSetCardStatusSuccess}
          onCancel={toggleModal}
        />
      )}
      {showUpdateCardLimitModal && (
        <UpdateCardLimitModal
          user={selectedUser}
          card={selectedCard.card}
          onOk={handleUpdateCardLimitSuccess}
          onCancel={toggleModal}
        />
      )}
      {showIssueReplacementCardModal && (
        <IssueReplacementCardModal
          user={selectedUser}
          card={selectedCard.card}
          authUser={authUser}
          onOk={handleIssueReplacementCardSuccess}
          onCancel={toggleModal}
        />
      )}
      {showDisableModal && (
        <DisableUserModal
          userName={selectedUser.fullName}
          userEmail={selectedUser.emailAddress}
          onClose={toggleModal}
          onDisable={handleDeactivateSuccess}
        />
      )}
      {showDeactivateModal && (
        <DeactivateUserModal
          {...{
            userID: selectedUser.ID,
            userName: selectedUser.fullName,
            roles: selectedUser.roles,
            onClose: toggleModal,
            onDeactivate: handleDeactivateSuccess,
          }}
        />
      )}
      <ReviewCardRequestModal
        {...{
          cardRequestID: selectedCardRequestID,
          onOk: handleReviewCardRequestModalClose,
          onCancel: handleReviewCardRequestModalClose,
          refetchQueries: isNil(selectedUser)
            ? null
            : [
                {
                  query: GET_USER_CARD_ITEMS,
                  variables: { id: selectedUser.ID },
                },
              ],
        }}
      />
      <Spin spinning={loading && !get(data, "users")} bordered>
        <UserList
          {...{
            cardPrograms,
            sortChange,
            sorter,
            users: get(data, "users.items"),
            loading,
            onFilterChange,
            error: error || cardInfoColumnError,
            currencyCode,
            toggles,
            rowSelection: {
              selectedRowKeys: selectedItemKeys,
              selectedItems,
              onChange: (keys, items) => {
                setSelectedItems(items);
              },
              onReset: () => setSelectedItems([]),
              getCheckboxProps: (record) => ({
                "aria-label": `Select user ${record.fullName || record.emailAddress || ""}`,
                id: `user-select-checkbox-${record.ID}`,
              }),
            },
            paginationParams: {
              pagination: {
                ...data?.users.pagination,
                current: page,
              },
              limit: DEFAULT_PAGE_LIMIT,
              onPageChanged: handlePageChange(data?.users.pagination),
            },
            isInSandboxTools,
            authUser,
            onIssueCard: handleIssueCard,
            onIssueReplacementCard: handleIssueReplacementCard,
            onSetCardStatus: handleSetCardStatus,
            onUpdateCardLimit: handleUpdateCardLimit,
            onViewUser: handleViewUser,
            onEditUser: handleEditUser,
            onEditCards: handleEditCards,
            onSendWelcomeEmail: handleSendWelcomeEmail,
            onDisable: handleDisable,
            onDeactivate: handleDeactivateUser,
            onApproverAssign,
            statusFilter,
            onReviewCardRequest: handleReviewCardRequest,
            virtualMultiCardEnabled,
            cardInfoColumnData,
            cardInfoColumnLoading,
          }}
        />
      </Spin>
    </>
  );
};

UsersPage.propTypes = {
  authUser: PropTypes.object,
  history: PropTypes.object,
  isInSandboxTools: PropTypes.bool,
};

export default withAuthUser(UsersPage);
