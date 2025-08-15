import { useCallback, useContext, useMemo } from "react";
import { useQuery } from "react-apollo";
import { useHistory, useLocation } from "react-router-dom";

import { Avatar, Col, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import useCustomFields from "../../common/useCustomFields";
import useDelegateUser, { type DelegateUser } from "../../common/useDelegateUser";
import usePersistentCache, {
  MY_EXPENSE_ACTIVE_TAB,
  MY_EXPENSE_PAGE_FILTER,
} from "../../common/usePersistentCache";
import { userHasFeatures } from "../../common/userHasFeatures";
import SearchMultiselect from "../../components/SearchFlags/index";
import SearchInput from "../../components/SearchInput";
import SearchStatuses from "../../components/SearchStatuses";
import Section from "../../components/Section";
import UserList from "../../components/UserList";
import { GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { sortData } from "../../utils";
import { ExpenseStatuses, MyExpenseFilters } from "../../utils/expense";
import FeatureFlags from "../../utils/featureFlags";
import { constructRoute, MYCARD_EXPENSE_DETAILS, SPEND_EXPENSE_DETAILS } from "../../utils/routes";
import * as Routes from "../../utils/routes";
import { SPAddressVerificationBanner } from "../cards-expiration/banners";
import type { IAuthUser } from "../UserInfoPage/types";
import AddExpenseButton from "./AddExpenseButton";
import {
  BUBBLES_FIELD,
  CURRENT_PAGE_CACHING_KEY,
  DEFAULT_PAGE,
  defaultRaw,
  FILTER_QUERY,
  INPUT_SEARCH,
  MY_EXPENSE_CUSTOM_STATUS_QUERY,
  MY_EXPENSE_PAGE_FILTER_QUERY,
  myExpensesSearchBarID,
} from "./constants";
import {
  FilterCol,
  PageTitleStyled,
  SearchBarRow,
  TableCol,
  ViewingAsWrapper,
} from "./MyCardExpensesPage-styled";
import MyExpensesList from "./MyExpensesList";
import MyExpensesStatusFilter from "./MyExpensesStatusFilter";
import type { FilterOptions, Page } from "./types";
import { getSearchOptionsFromFields, prepareFilterQuery } from "./utils";

const MyCardExpensesPage = () => {
  const history = useHistory();
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const [filterOptions, setFilterOptions] = usePersistentCache<FilterOptions>(
    MY_EXPENSE_PAGE_FILTER_QUERY,
    {
      isQueryConstructed: true,
      [INPUT_SEARCH]: defaultRaw,
      [FILTER_QUERY]: null,
      [BUBBLES_FIELD]: {
        ...defaultRaw,
        rawValues: {},
      },
    },
  );
  const [customStatusQuery, setCustomStatusQuery] = usePersistentCache<string | undefined>(
    MY_EXPENSE_CUSTOM_STATUS_QUERY,
    undefined,
  );
  const [activeTab, setActiveTab] = usePersistentCache<string>(
    MY_EXPENSE_ACTIVE_TAB,
    MyExpenseFilters.NotSubmitted,
  );
  const [filter, setFilter] = usePersistentCache<string>(
    MY_EXPENSE_PAGE_FILTER,
    `${ExpenseStatuses.Unsubmitted},${ExpenseStatuses.PendingSettlement},${ExpenseStatuses.ReadyToSubmit}`,
  );

  const virtualMultiCardEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD]),
    [authUser.toggles],
  );

  const location = useLocation();

  if (virtualMultiCardEnabled && location.pathname.includes(Routes.MYCARD)) {
    history.push(Routes.SPEND_EXPENSES);
  }

  const [currentPage, setCurrentPage] = usePersistentCache<Page>(
    CURRENT_PAGE_CACHING_KEY,
    DEFAULT_PAGE,
  );

  const [delegateUser, setDelegateUser] = useDelegateUser();
  // check if authUser is still delegate for delegateUser which is stored in local storage
  const delegateOf =
    delegateUser && authUser.delegateOf.find((user) => delegateUser.ID === user.ID)?.ID;
  const hasDelegates = authUser.delegateOf && authUser.delegateOf.length > 0;
  const delegateUsers = useMemo<DelegateUser[]>(
    () => sortData(authUser.delegateOf, ["firstName", "lastName"]),
    [authUser.delegateOf],
  );

  const handlePageChange = useCallback(
    (page: Page) => {
      setCurrentPage(page);
    },
    [setCurrentPage],
  );

  const orgID = authUser?.organization?.ID;

  const handleFilter = (newFilter: string, key: string) => {
    setFilter(newFilter);
    setCurrentPage(DEFAULT_PAGE);
    setCustomStatusQuery("");
    setActiveTab(key);
  };

  const isReimbursementsEnabled = userHasFeatures(authUser.toggles, [FeatureFlags.REIMBURSEMENTS]);

  const hasVirtualMultiCardsFlag = userHasFeatures(authUser.toggles, [
    FeatureFlags.VIRTUAL_MULTI_CARD,
  ]);

  const { customFields, loading } = useCustomFields("searchCriteria");

  const searchOptions = useMemo(() => {
    if (!loading) {
      return getSearchOptionsFromFields(customFields);
    }
    return [];
  }, [customFields, loading]);

  const handleRedirectToExpense = useCallback(
    (expenseId: string) => {
      const route = hasVirtualMultiCardsFlag ? SPEND_EXPENSE_DETAILS : MYCARD_EXPENSE_DETAILS;
      history.push(
        constructRoute(route, {
          id: expenseId,
        }),
      );
    },
    [history, hasVirtualMultiCardsFlag],
  );

  const handleSelectDelegateUser = (user: DelegateUser) => {
    if (user.ID === authUser.ID) {
      // Switch to me
      setDelegateUser(null);
    } else {
      // Switch to delegate
      setDelegateUser(user);
    }

    setCurrentPage(DEFAULT_PAGE);
  };

  // TODO - consider placing orgDwollaCustomerData into something like authUser
  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !isReimbursementsEnabled || !orgID,
    variables: {
      orgID,
    },
    onError: (err) => {
      void API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "no-cache",
  });

  const showDirectReimbursementsFilter = useMemo<boolean>(() => {
    const wasDirectPolicyEverSelected =
      orgDwollaCustomerData?.orgDwollaCustomerInfo?.wasDirectPolicyEverSelected;
    return wasDirectPolicyEverSelected && isReimbursementsEnabled;
  }, [orgDwollaCustomerData, isReimbursementsEnabled]);

  const renderViewingAsDelegate = () => {
    if (!hasDelegates || virtualMultiCardEnabled) return null;
    const isMe = hasDelegates && !delegateUser;
    const { fullName, avatarURI, avatarBackgroundColor } = delegateUser || authUser;
    return (
      <ViewingAsWrapper id={`viewing-as-${delegateOf || authUser.ID}`}>
        <Avatar
          name={fullName}
          label={`Viewing as ${fullName}${isMe ? " (Me)" : ""}`}
          userID={delegateOf || authUser.ID}
          userColor={avatarBackgroundColor}
          styleName={{ fontWeight: 400, color: Colors.monumental }}
          styleAvatar={{ marginRight: "0.5rem", fontSize: "0.6rem" }}
          src={avatarURI}
          size="small"
        />
      </ViewingAsWrapper>
    );
  };

  const onStatusSearchApply = (statuses: string) => {
    setCurrentPage(DEFAULT_PAGE);
    setCustomStatusQuery(statuses);
  };

  const onStatusSearchClear = () => {
    if (customStatusQuery) {
      setCurrentPage(DEFAULT_PAGE);
      setCustomStatusQuery("");
    }
  };

  const renderSearchBar = () => {
    return (
      <SearchBarRow gutter={24} type="flex" id={myExpensesSearchBarID}>
        <Col md={10} xs={24}>
          <SearchInput
            {...{
              defaultValue: filterOptions?.[INPUT_SEARCH]?.rawValues,
              placeholder: "Search/filter expenses by merchant, cost center...",
              searchOptions,
              onSearch: (values, rawValues) => {
                setFilterOptions({
                  ...filterOptions,
                  [INPUT_SEARCH]: { values, rawValues },
                  [FILTER_QUERY]: constructFilterQuery(
                    prepareFilterQuery([
                      ...values,
                      ...(filterOptions?.[BUBBLES_FIELD]?.values ?? []),
                    ]),
                  ),
                });
              },
            }}
          />
        </Col>
        <Col md={5} xs={24}>
          <SearchMultiselect
            {...{
              containerID: myExpensesSearchBarID,
              onChange: (values, rawValues) => {
                setFilterOptions({
                  ...filterOptions,
                  [BUBBLES_FIELD]: { values, rawValues },
                  [FILTER_QUERY]: constructFilterQuery(
                    prepareFilterQuery([
                      ...values,
                      ...(filterOptions?.[INPUT_SEARCH]?.values ?? []),
                    ]),
                  ),
                });
              },
              defaultValue: filterOptions?.[BUBBLES_FIELD]?.rawValues,
              showIndirectReimbursementsFilter: isReimbursementsEnabled,
              showDirectReimbursementsFilter,
            }}
          />
        </Col>
        {activeTab === MyExpenseFilters.Submitted && (
          <Col md={3} xs={24}>
            <SearchStatuses
              containerID={myExpensesSearchBarID}
              onApply={onStatusSearchApply}
              onClear={onStatusSearchClear}
              defaultStatuses={customStatusQuery}
            />
          </Col>
        )}
      </SearchBarRow>
    );
  };

  const renderDelegatesList = () => {
    if (!hasDelegates) return null;
    return (
      <Section>
        <UserList
          title="Switch users"
          me={authUser}
          users={delegateUsers}
          selectedUserID={delegateOf || authUser.ID}
          onSelectUser={handleSelectDelegateUser}
        />
      </Section>
    );
  };

  return (
    <>
      <PageTitleStyled
        $hasDelegates={hasDelegates}
        actions={[<AddExpenseButton key="add-expense-button" {...{ delegateOf }} />]}
        leftStyle={virtualMultiCardEnabled ? { alignSelf: "flex-end" } : undefined}
      >
        Expenses
      </PageTitleStyled>
      <SPAddressVerificationBanner />
      {renderViewingAsDelegate()}
      {renderSearchBar()}
      <Row gutter={24} type="flex">
        <TableCol>
          <Section>
            <MyExpensesList
              {...{
                virtualMultiCardEnabled,
                filter: customStatusQuery || filter,
                filterQuery: filterOptions[FILTER_QUERY],
                delegateOf,
                onExpenseSelected: handleRedirectToExpense,
                orgDwollaCustomerData,
                onPageChange: handlePageChange,
                currentPage,
                onTabChange: handleFilter,
                activeTab,
              }}
            />
          </Section>
        </TableCol>
        {!virtualMultiCardEnabled && (
          <FilterCol>
            <Section>
              <MyExpensesStatusFilter
                {...{
                  delegateOf: delegateOf || undefined,
                  filter: customStatusQuery || filter,
                  onFilter: handleFilter,
                }}
              />
            </Section>
            {renderDelegatesList()}
          </FilterCol>
        )}
      </Row>
    </>
  );
};

export default MyCardExpensesPage;
