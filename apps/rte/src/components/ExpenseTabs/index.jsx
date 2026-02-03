import { useCallback, useEffect, useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import MediaQuery from "react-responsive";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { RoleCode } from "@core/access-checker";
import { Tabs } from "@core/ui-legacy";

import useExpensePageSize from "../../common/useExpensePageSize";
import usePersistentCache from "../../common/usePersistentCache";
import {
  ExpensesViewNames,
  GET_EXPENSE_LIMIT,
  GET_EXPENSES_PAGE_SIZE,
  getApprovalStatusGroupByTabName,
  getExpenseStatusGroupByTabName,
  getTableFilterByID,
  RENDER_VIEW_HUB,
  RENDER_VIEW_INSIGHTS,
  RENDER_VIEW_MY_APPROVALS,
  TabName,
} from "../../utils/expense";
import { MY_APPROVALS } from "../../utils/routes";
import { ExpensesTable } from "../Expenses/ExpensesTable";
import { useIsBulkActionsV2Enabled } from "../Expenses/useExpenseBulkActions/useIsBulkActionsEnabled";
import ExpenseSearchBar from "../ExpenseSearchBar";
import Section from "../Section";
import InReviewKPIs from "./InReviewKPIs";
import MyApprovalsKPIs from "./MyApprovalsKPIs";
import ReviewedKPIs from "./ReviewedKPIs";
import UnsubmittedKPIs from "./UnsubmittedKPIs";

const { TabPane } = Tabs;

const largeSize = 1350;
const media = generateMedia({ large: `${largeSize}px` });

// Search bar positions
const SEARCH_BAR_POSITION_ABOVE = "above";
const SEARCH_BAR_POSITION_ADJ = "adjacent";

const TabsWrapper = styled.div`
  overflow: visible !important;
  height: 100%;
  display: flex;
  flex-direction: column;
`;

const TabsBarWrapper = styled.div`
  align-items: flex-end !important;
  display: flex !important;
  justify-content: space-between !important;
  margin-bottom: 1.5rem !important;

  ${media.lessThan("large")`
    flex-direction: column !important;
    align-items: flex-start !important;
  `};
`;

const SearchBarWrapper = styled.div`
  line-height: 20px !important;
  order: 2 !important;

  ${media.lessThan("large")`
    width: 100%;
    order: 1;
    margin-bottom: 1rem;
  `};
`;

const TabsNavWrapper = styled.div`
  float: none !important;
  order: 1 !important;

  ${media.lessThan("large")`
    order: 2;
    width: 100% !important;
  `};
`;

// Dictionary to get a viewName by renderView and tab id
export const viewNames = {
  hub: {
    unsubmitted: ExpensesViewNames.FMUnsubmitted,
    inReview: ExpensesViewNames.FMInReview,
    reviewed: ExpensesViewNames.FMReviewed,
    archived: ExpensesViewNames.FMArchived,
    all: ExpensesViewNames.FMAll,
  },
  insights: {
    unsubmitted: ExpensesViewNames.InsightsUnsubmitted,
    inReview: ExpensesViewNames.InsightsInReview,
    reviewed: ExpensesViewNames.InsightsReviewed,
    archived: ExpensesViewNames.InsightsArchived,
    all: ExpensesViewNames.InsightsAll,
  },
  /** @deprecated This section should be blocked in the UI but is still tightly integrated into tests. */
  myApprovals: {
    done: ExpensesViewNames.EADone,
  },
};

// Dictionary to get priority role by renderView
const priorityRoles = {
  hub: undefined,
  insights: RoleCode.insightsViewer,
  myApprovals: RoleCode.EA,
};

const TabsStyled = styled(Tabs)`
  overflow: visible !important;
  height: 100%;
  display: flex;
  flex-direction: column;

  .ant-tabs-content {
    height: 100%;

    .ant-tabs-tabpane-active {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
  }

  .ant-tabs-bar {
    margin-bottom: 0 !important;
  }

  .ant-tabs-bar:focus-visible .ant-tabs-tab-active {
    outline: auto;
    outline-offset: 4px;
  }
`;

let tileQuery = { kpiID: "", query: {} };
let currentPage;

const MAX_PAGE_SIZE = GET_EXPENSES_PAGE_SIZE.at(-1);

const ExpenseTabs = ({
  showKpiTile,
  onExpenseClick,
  searchBarPosition,
  hideDateFilter,
  hideAmountFilter,
  queryFilter,
  showAllTabFirst,
  canSelectRows,
  cachingKey,
  onSendEmailReminder,
  renderView,
  isBulkActionsDisabled,
  showNewTabsName,
  hideSyncCol,
  match,
  orgDwollaCustomerData,
  isVirtualized,
}) => {
  const isBulkActionsV2Enabled = useIsBulkActionsV2Enabled();
  const [defaultFilter, setDefaultFilter] = usePersistentCache(cachingKey);

  const myApprovals = match.path.includes(MY_APPROVALS);

  const defaultTab = myApprovals ? TabName.TAB_TODO : TabName.TAB_UNSUBMITTED;

  const defaultTabKey = get(
    defaultFilter,
    "selectedTab",
    showAllTabFirst ? TabName.TAB_ALL : defaultTab,
  );

  const defaultSearchBarValues = get(defaultFilter, "searchObj", {});
  const defaultCurrentPage = get(defaultFilter, "currentPage");

  const [filter, setFilter] = useState({
    searchQuery: defaultFilter ? defaultFilter.searchQuery : {},
    searchObj: defaultSearchBarValues,
    tileQuery: defaultFilter ? defaultFilter.tileQuery : { kpiID: "", query: {} },
    selectedTab: defaultTabKey,
    currentPage: defaultCurrentPage,
  });

  const persistStateToCache = useCallback(() => {
    if (cachingKey) {
      setDefaultFilter({
        ...filter,
        tileQuery,
        selectedTab: filter.selectedTab,
        currentPage,
      });
    }
  }, [cachingKey, filter, setDefaultFilter]);

  useEffect(() => {
    // set default filters
    persistStateToCache();
    const resetLocalVars = () => {
      tileQuery = { kpiID: "", query: {} };
    };
    return resetLocalVars;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => {
      persistStateToCache();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filter],
  );

  const { getTabPageSize, setTabPageSize } = useExpensePageSize(match.path, GET_EXPENSE_LIMIT);

  const expensesPageSize = getTabPageSize(filter.selectedTab) || GET_EXPENSE_LIMIT;

  // In the event selected page size in localStorage exceeds maximum allowed, reset to default
  useEffect(() => {
    if (!isBulkActionsV2Enabled && expensesPageSize > MAX_PAGE_SIZE) {
      setTabPageSize(filter.selectedTab, GET_EXPENSE_LIMIT);
    }
  }, [expensesPageSize, filter.selectedTab, isBulkActionsV2Enabled, setTabPageSize]);

  const handleSearch = (searchQuery, searchObj) => {
    currentPage = undefined;
    const searchFilter = {
      searchQuery,
      searchObj,
      selectedTab: filter.selectedTab,
      tileQuery,
      currentPage,
      pageSize: expensesPageSize,
    };
    setFilter(searchFilter);
  };

  const handleSelectTab = (activeKey) => {
    currentPage = undefined;
    tileQuery = { query: {}, kpiID: "" };
    const newFilter = { ...filter };
    if (newFilter?.searchObj?.status) {
      delete newFilter?.searchObj?.status;
    }
    setFilter({
      ...newFilter,
      tileQuery,
      selectedTab: activeKey,
      currentPage,
    });
  };

  const handleTileAction = (query, kpiID) => {
    currentPage = undefined;
    tileQuery = { kpiID, query };
    setFilter({
      ...filter,
      tileQuery,
      currentPage,
    });
  };

  const handleOnPageChanged = useCallback(
    (newPage, newPageSize) => {
      currentPage = newPage;
      setFilter((prevFilter) => {
        setTabPageSize(prevFilter.selectedTab, newPageSize);
        return {
          ...prevFilter,
          currentPage,
        };
      });
      persistStateToCache();
    },
    [persistStateToCache, setTabPageSize],
  );

  const renderTabContent = (tableFilter) => {
    const { id } = tableFilter;
    const viewName = viewNames[renderView][id];

    return (
      <ExpensesTable
        priorityRole={priorityRoles[renderView]}
        currentPage={filter.currentPage}
        pageSize={expensesPageSize}
        onExpenseClick={onExpenseClick}
        onPageChanged={handleOnPageChanged}
        queryFilter={queryFilter}
        canSelectRows={canSelectRows}
        hideSyncCol={hideSyncCol}
        renderView={renderView}
        searchFilter={tableFilter}
        viewName={viewName}
        cachingKey={cachingKey}
        isVirtualized={isVirtualized}
      />
    );
  };

  const renderKpiSection = (section) => showKpiTile && <Section>{section}</Section>;

  const getTabs = () => {
    if (!showNewTabsName) {
      const tabs = [
        <TabPane key={TabName.TAB_UNSUBMITTED} tab="Unsubmitted">
          {renderKpiSection(
            <UnsubmittedKPIs
              activeTile={filter.tileQuery.kpiID}
              onTileActionClick={handleTileAction}
              onSendEmailReminder={onSendEmailReminder}
              searchQuery={filter.searchQuery}
            />,
          )}
          {renderTabContent(getTableFilterByID(TabName.TAB_UNSUBMITTED, filter))}
        </TabPane>,
        <TabPane key={TabName.TAB_IN_REVIEW} tab="In Review">
          {renderKpiSection(
            <InReviewKPIs
              activeTile={filter.tileQuery.kpiID}
              onTileActionClick={handleTileAction}
              onSendEmailReminder={onSendEmailReminder}
              isBulkActionsDisabled={isBulkActionsDisabled}
              searchQuery={filter.searchQuery}
            />,
          )}
          {renderTabContent(getTableFilterByID(TabName.TAB_IN_REVIEW, filter))}
        </TabPane>,
        <TabPane key={TabName.TAB_REVIEWED} tab="Reviewed">
          {renderKpiSection(
            <ReviewedKPIs
              onSendEmailReminder={onSendEmailReminder}
              isBulkActionsDisabled={isBulkActionsDisabled}
              searchQuery={filter.searchQuery}
              customStatus={filter.searchObj?.status}
            />,
          )}
          {renderTabContent(getTableFilterByID(TabName.TAB_REVIEWED, filter))}
        </TabPane>,
        <TabPane key={TabName.TAB_ARCHIVED} tab="Archived">
          {renderTabContent(getTableFilterByID(TabName.TAB_ARCHIVED, filter))}
        </TabPane>,
      ];

      const allTab = (
        <TabPane key={TabName.TAB_ALL} tab="All">
          {renderTabContent(getTableFilterByID(TabName.TAB_ALL, filter))}
        </TabPane>
      );

      if (showAllTabFirst) {
        tabs.unshift(allTab);
      } else {
        tabs.push(allTab);
      }
      return tabs;
    }

    const tabs = [
      <TabPane key={TabName.TAB_TODO} tab="To do">
        {renderKpiSection(
          <MyApprovalsKPIs
            activeTile={filter.tileQuery.kpiID}
            onTileActionClick={handleTileAction}
            isBulkActionsDisabled={isBulkActionsDisabled}
            expenseStatus={getExpenseStatusGroupByTabName("todo")}
            priorityRole={priorityRoles[renderView]}
            approvalStatus={getApprovalStatusGroupByTabName("todo")}
            searchQuery={filter.searchQuery}
          />,
        )}
        {renderTabContent(getTableFilterByID(TabName.TAB_TODO, filter))}
      </TabPane>,
      <TabPane key={TabName.TAB_DONE} tab="Done">
        {renderTabContent(getTableFilterByID(TabName.TAB_DONE, filter))}
      </TabPane>,
    ];

    return tabs;
  };

  const renderSearchBar = (searchBarProps) => (
    <ExpenseSearchBar
      excludeOptions={Object.keys(queryFilter)}
      hideDateFilter={hideDateFilter}
      hideAmountFilter={hideAmountFilter}
      onSearch={handleSearch}
      defaultValues={defaultSearchBarValues}
      orgDwollaCustomerData={orgDwollaCustomerData}
      renderView={renderView}
      selectedTab={filter.selectedTab}
      {...searchBarProps}
    />
  );

  return (
    <MediaQuery maxWidth={largeSize}>
      {(isMobile) => (
        <>
          {searchBarPosition === SEARCH_BAR_POSITION_ABOVE && (
            <Section>
              {renderSearchBar({
                styling: {
                  marginBottom: isMobile ? "1rem" : ".5rem",
                  width: renderView === RENDER_VIEW_INSIGHTS ? "46.5rem" : "100%",
                },
              })}
            </Section>
          )}
          {searchBarPosition === SEARCH_BAR_POSITION_ADJ ? (
            <TabsWrapper>
              <TabsBarWrapper>
                <TabsNavWrapper>
                  <TabsStyled
                    defaultActiveKey={filter.selectedTab}
                    animated={false}
                    destroyInactiveTabPane
                    onChange={handleSelectTab}
                  >
                    {getTabs()}
                  </TabsStyled>
                </TabsNavWrapper>
                <SearchBarWrapper>
                  {renderSearchBar({
                    styling: {
                      marginBottom: isMobile ? "1rem" : ".5rem",
                      width: isMobile ? "100%" : "40rem",
                    },
                  })}
                </SearchBarWrapper>
              </TabsBarWrapper>
            </TabsWrapper>
          ) : (
            <TabsStyled
              defaultActiveKey={filter.selectedTab}
              animated={false}
              destroyInactiveTabPane
              onChange={handleSelectTab}
            >
              {getTabs()}
            </TabsStyled>
          )}
        </>
      )}
    </MediaQuery>
  );
};

ExpenseTabs.propTypes = {
  onExpenseClick: PropTypes.func,
  onSendEmailReminder: PropTypes.func,
  canSelectRows: PropTypes.bool,
  queryFilter: PropTypes.object,
  showAllTabFirst: PropTypes.bool,
  showKpiTile: PropTypes.bool,
  searchBarPosition: PropTypes.oneOf([SEARCH_BAR_POSITION_ABOVE, SEARCH_BAR_POSITION_ADJ]),
  renderView: PropTypes.oneOf([RENDER_VIEW_HUB, RENDER_VIEW_MY_APPROVALS, RENDER_VIEW_INSIGHTS]),
  hideDateFilter: PropTypes.bool,
  hideAmountFilter: PropTypes.bool,
  cachingKey: PropTypes.string,
  isBulkActionsDisabled: PropTypes.bool,
  showNewTabsName: PropTypes.bool,
  hideSyncCol: PropTypes.bool,
  match: PropTypes.object,
  sortFieldId: PropTypes.string,
  sortDirection: PropTypes.string,
  orgDwollaCustomerData: PropTypes.object,
  isVirtualized: PropTypes.bool,
};

ExpenseTabs.defaultProps = {
  queryFilter: {},
  showAllTabFirst: false,
  showKpiTile: false,
  hideDateFilter: false,
  hideAmountFilter: false,
  searchBarPosition: SEARCH_BAR_POSITION_ABOVE,
  canSelectRows: true,
  renderView: RENDER_VIEW_HUB,
  hideSyncCol: true,
};

export default withRouter(ExpenseTabs);
