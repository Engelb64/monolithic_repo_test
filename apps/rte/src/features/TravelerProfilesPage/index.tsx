import { useState, type ReactElement } from "react";
import { isEmpty, isEqual, isNil } from "lodash";
import { useQuery } from "react-apollo";

import { RoleCode } from "@core/access-checker";
import { Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import usePagination from "../../common/usePagination";
import usePersistentCache from "../../common/usePersistentCache";
import ComponentError from "../../components/ComponentError";
import type { Pagination, PaginationParams } from "../../components/Table";
import { GET_TRAVELER_PROFILES } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";
import TravelerProfilesTable from "./components/TravelerProfilesTable";
import {
  Body,
  ClearFiltersButton,
  ClearFilterWrapper,
  Content,
  Main,
  Search,
  SearchBlock,
  SearchField,
  SearchIconStyled,
  Subtitle,
  Title,
  Wrapper,
} from "./styledComponents";

const PAGINATION_LIMIT = 10;

export type ISorter = {
  columnKey: string;
  field: string;
  order: "descend" | "ascend";
};

type componentPropTypes = {
  history: any;
};

const TravelerProfiles = ({ history }: componentPropTypes): ReactElement => {
  const searchKey = "traveler-profiles-search";
  const sortKey = "traveler-profiles-sorter";
  const defaultSorter: ISorter = {
    columnKey: "fullName",
    order: "ascend",
    field: "fullName",
  };
  const storageSort = sessionStorage.getItem(sortKey);
  const storageSearch = sessionStorage.getItem(searchKey);
  const searchVal = storageSearch ? JSON.parse(storageSearch) : undefined;
  const [sorter, setSorter] = useState<ISorter>(
    storageSort && !isEmpty(storageSort) ? JSON.parse(storageSort) : defaultSorter,
  );

  const { page, handlePageChange, currentOffset, resetPage } = usePagination({
    pageSize: PAGINATION_LIMIT,
    cacheName: "TRAVELER_PROFILES_PAGINATION",
  });

  const [isKeyPressed, setIsKeyPressed] = usePersistentCache("TravelerProfilesPageSearch", {
    searchPrefix: searchVal || undefined, // undefined is not passed as variable prefix
    enterKey: !!searchVal,
  });

  const [filters, setFilters] = usePersistentCache("TravelerProfilesPage", {
    searchFieldValue: searchVal,
  });

  const { searchFieldValue } = filters;
  const { searchPrefix, enterKey } = isKeyPressed;

  const { data, loading, error, refetch } = useQuery(GET_TRAVELER_PROFILES, {
    variables: {
      limit: PAGINATION_LIMIT,
      roles: "",
      archived: false,
      prefix: searchPrefix,
      sortby: "fullName",
      order: sorter?.order,
      offset: currentOffset,
    },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const handleEnterKeyPress = () => {
    setIsKeyPressed({
      enterKey: true,
      searchPrefix:
        !isNil(searchFieldValue) && searchFieldValue.length >= 2 ? searchFieldValue : undefined,
    });
  };

  const handleKeyPress = (e: any) => {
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

  const handleSearchValue = (value: string) => {
    setFilters({
      ...filters,
      searchFieldValue: value,
    });
    resetPage();
  };

  const clearFilters = async () => {
    resetPage();
    if (
      !filters.searchFieldValue &&
      isEqual(sorter.columnKey, defaultSorter.columnKey) &&
      isEqual(sorter.order, defaultSorter.order)
    ) {
      await refetch({
        roles: RoleCode.traveler,
        limit: PAGINATION_LIMIT,
        sortby: "fullName",
        order: sorter?.order,
        archived: false,
        prefix: null,
        offset: currentOffset,
      });
    }
    setSorter(defaultSorter);
    sessionStorage.setItem(sortKey, JSON.stringify(defaultSorter));
    sessionStorage.setItem(searchKey, JSON.stringify(""));
    setFilters({
      ...filters,
      searchFieldValue: null,
    });
    setIsKeyPressed({ enterKey: false, searchPrefix: undefined });
  };

  const sortChange = async (pagination: Pagination, filter: any, sortOrder: ISorter) => {
    if (
      !isEmpty(sortOrder) &&
      (!isEqual(sorter.columnKey, sortOrder.columnKey) || !isEqual(sorter.order, sortOrder.order))
    ) {
      resetPage();
      setSorter(sortOrder);
      sessionStorage.setItem(sortKey, JSON.stringify(sortOrder));
    }
  };

  const handleViewUser = (id) => {
    const viewUserRoute = Routes.constructRoute(Routes.TRAVEL_INFO_USER_SETTINGS, { id });
    history.push(viewUserRoute);
  };

  if (error) return <ComponentError size="large" />;

  const paginationParams: PaginationParams = {
    pagination: {
      ...data?.users.pagination,
      current: page,
    },
    limit: PAGINATION_LIMIT,
    onPageChanged: handlePageChange(data?.users.pagination),
  };

  return (
    <Wrapper>
      <Body>
        <Main>
          <Title>Traveler Profiles</Title>
          <SearchBlock>
            <SearchField>
              <Search
                delay={0}
                onAllowClear={!enterKey}
                value={searchFieldValue}
                onSearch={handleSearchValue}
                onPressEnter={handleEnterKeyPress}
                iconOption="suffix"
                data-testid="search-box"
                dependency={null}
                iconComponent={<SearchIconStyled />}
                placeholder="Search"
                onKeyDown={handleKeyPress}
              />
            </SearchField>
            <ClearFilterWrapper>
              <ClearFiltersButton
                id="clear-travelers-filters-btn"
                key="clear-travelers-filters-btn"
                data-testid="clear-travelers-filters-btn"
                type="link"
                size="large"
                onClick={clearFilters}
              >
                Clear all filters and sorting
              </ClearFiltersButton>
            </ClearFilterWrapper>
          </SearchBlock>
          <Content>
            <Subtitle>Travelers</Subtitle>
            <Spin blur spinning={loading}>
              <TravelerProfilesTable
                travelerProfiles={data?.users.items}
                sorter={sorter}
                sortChange={sortChange}
                paginationParams={paginationParams}
                handleViewUser={handleViewUser}
              />
            </Spin>
          </Content>
        </Main>
      </Body>
    </Wrapper>
  );
};

export default withAuthUser(TravelerProfiles);
