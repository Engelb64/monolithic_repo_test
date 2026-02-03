import { memo, useContext, useMemo } from "react";
import _forEach from "lodash/forEach";
import _groupBy from "lodash/groupBy";
import PropTypes from "prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Col, OverlineLabel, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { styleConstructor } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import useCustomFields from "../../common/useCustomFields";
import { userHasFeatures } from "../../common/userHasFeatures";
import {
  allowedStatusFilteringTabs,
  allowedStatusFilteringViews,
  expenseHubCheckboxes,
} from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import DateRangePicker from "../DateRangePicker";
import SearchMultiselect from "../SearchFlags";
import SearchInput from "../SearchInput";
import SearchNumericRange from "../SearchNumericRange";
import SearchStatuses from "../SearchStatuses/index";

const media = generateMedia({
  large: `1680px`,
});

const AMOUNT_FIELD = "amount";
const DATETIME_FIELD = "postedDateTime";
const INPUT_SEARCH = "inputSearch";
const BUBBLES_FIELD = "bubbles";
const STATUS_FIELD = "status";
const OPERATOR_ENUMS = {
  eq: "eq",
  range: "range",
  contains: "contains",
};
const { range, contains } = OPERATOR_ENUMS;

const id = "expense-search-bar";

const StyledRow = sansProps(styled, {
  styling: true,
})(Row)`
  ${({ styling }) => styling && styleConstructor(styling)};
  ${media.greaterThan("large")`
    width: 80%;
`};
${({ view }) =>
  view === "insights" &&
  `.expense-search-bar {
  width: 32.375rem;
}
.expense-flag-filter {
  width: 14rem;
}`} 
`;

let searchParams = {};
const searchObj = {};

const hasValue = (value) => value !== null && value !== undefined && value !== "";

const handleKeydown = (e) => e.stopPropagation();

function getSearchOptionsFromFields(fields) {
  // add base search options
  const baseOptions = [
    {
      id: "userID",
      key: "userFullName",
      label: "Employee",
    },
    {
      id: "costCenterID",
      key: "costCenterName",
      label: "Cost Center",
    },
    {
      id: "merchant.name",
      key: "merchant.name",
      label: "Merchant",
    },
    {
      id: "expenseTypeID",
      key: "expenseTypeName",
      label: "Expense Type",
    },
    {
      id: "approvers",
      key: "approvers",
      label: "Approver",
    },
    {
      id: "expenseID",
      key: "expenseID",
      label: "Expense ID",
    },
  ];
  let fieldsForSearchOptions = [];

  // filter those fields, that already exist in base search options
  const baseSearchFieldsIDs = new Set(baseOptions.map((field) => field.id));
  const filteredFields = fields.filter(({ property }) => !baseSearchFieldsIDs.has(property));
  // map them to search options
  fieldsForSearchOptions = filteredFields.map((field) => ({
    id: field.property,
    key: field.property,
    label: field.name,
  }));
  // append options for recieved fields to base options
  return [...baseOptions, ...fieldsForSearchOptions];
}

const ExpenseSearchBar = ({
  styling,
  renderView,
  excludeOptions,
  hideDateFilter,
  hideAmountFilter,
  searchBarPosition,
  onSearch,
  defaultValues,
  orgDwollaCustomerData,
  selectedTab,
}) => {
  const authUser = useContext(AuthUserContext);

  const isUserHasReimbursementToggle = userHasFeatures(authUser.toggles, [
    featureFlags.REIMBURSEMENTS,
  ]);

  const hasAccessToStatusFilter = useMemo(() => {
    if (!allowedStatusFilteringViews.has(renderView)) {
      return false;
    }
    if (!allowedStatusFilteringTabs.has(selectedTab)) {
      return false;
    }
    return userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]);
  }, [authUser.toggles, renderView, selectedTab]);

  const showDirectReimbursementsFilter = useMemo(() => {
    const wasDirectPolicyEverSelected =
      orgDwollaCustomerData?.orgDwollaCustomerInfo?.wasDirectPolicyEverSelected;
    return wasDirectPolicyEverSelected && isUserHasReimbursementToggle;
  }, [orgDwollaCustomerData, isUserHasReimbursementToggle]);

  let searchOptions = [];

  const { customFields, loading } = useCustomFields("searchCriteria");

  if (!loading) {
    searchOptions = getSearchOptionsFromFields(customFields);
  }

  const handleSearchQuery = (field, values, rawValues) => {
    let params = { ...searchParams };
    const updateSearchField = (searchField, val, op) => {
      if (val) {
        params[searchField] = { value: val, operator: op };
      } else {
        delete params[searchField];
      }
    };

    const cleanSearchParams = () => {
      // Preserve known fields; reset searchParams
      const amount = params[AMOUNT_FIELD];
      const dateTime = params[DATETIME_FIELD];
      const bubbles = params[BUBBLES_FIELD];
      params = {};
      if (amount) params[AMOUNT_FIELD] = amount;
      if (dateTime) params[DATETIME_FIELD] = dateTime;
      if (bubbles) params[BUBBLES_FIELD] = bubbles;
    };

    switch (field) {
      case AMOUNT_FIELD: {
        const { min, max } = values;

        const minVal = hasValue(min) ? min : -99999999;
        const maxVal = hasValue(max) ? max : 99999999;

        updateSearchField(field, hasValue(min) || hasValue(max) ? [minVal, maxVal] : null, range);
        break;
      }
      case DATETIME_FIELD: {
        const { from, to } = values;
        updateSearchField(field, hasValue(from) && hasValue(to) ? [from, to] : null, range);
        break;
      }
      case INPUT_SEARCH: {
        cleanSearchParams();
        const groupedFields = _groupBy(values, "field");
        _forEach(groupedFields, (vals, searchField) => {
          // vals[0] because vals is an Array of values equal by property
          updateSearchField(
            searchField,
            vals.map((val) => val.value),
            vals[0].operator || contains,
          );
        });
        break;
      }
      case BUBBLES_FIELD: {
        // Clear previously selected filters
        updateSearchField("bubbles");
        const groupedFields = _groupBy(values, "field");
        _forEach(groupedFields, (vals, searchField) => {
          updateSearchField(
            searchField,
            vals.map((val) => val.value),
            contains,
          );
        });
        break;
      }
      default: {
        break;
      }
    }
    searchObj[field] = rawValues;
    searchParams = params;
    if (onSearch) onSearch(params, searchObj);
  };

  const filteredSearchOptions = searchOptions.filter((opt) => !excludeOptions.includes(opt.id));

  const renderSearchInput = () => (
    <SearchInput
      defaultValue={defaultValues?.[INPUT_SEARCH]}
      searchOptions={filteredSearchOptions}
      onSearch={(vals, rawValues) => handleSearchQuery(INPUT_SEARCH, vals, rawValues)}
    />
  );

  const renderFlagsSearch = () => (
    <SearchMultiselect
      {...{
        containerID: id,
        onChange: (vals, rawValues) => handleSearchQuery(BUBBLES_FIELD, vals, rawValues),
        defaultValue: defaultValues?.[BUBBLES_FIELD],
        showIndirectReimbursementsFilter: isUserHasReimbursementToggle,
        showDirectReimbursementsFilter,
      }}
    />
  );

  const renderDateSearch = () => (
    <OverlineLabel
      styleLabel={{
        fontSize: "0.75rem",
        color: Colors.monumental,
      }}
      styleText={{
        fontSize: "0.875rem",
        fontWeight: 700,
      }}
      text={
        <DateRangePicker
          id="expense-search-date-range-filter"
          onChange={(vals, rawValues) => handleSearchQuery(DATETIME_FIELD, vals, rawValues)}
          defaultValue={defaultValues?.[DATETIME_FIELD]}
        />
      }
    />
  );

  const renderAmountSearch = () => (
    <SearchNumericRange
      containerID={id}
      currencyCode={authUser.organization.currencyCode}
      onChange={(vals, rawValues) => handleSearchQuery(AMOUNT_FIELD, vals, rawValues)}
      defaultValue={defaultValues?.[AMOUNT_FIELD]}
    />
  );

  const renderStatusSearch = () => (
    <SearchStatuses
      checkboxes={expenseHubCheckboxes[selectedTab]}
      containerID={id}
      onApply={(statuses) => handleSearchQuery(STATUS_FIELD, statuses, statuses)}
      onClear={() => handleSearchQuery(STATUS_FIELD)}
      defaultStatuses={defaultValues[STATUS_FIELD]}
    />
  );

  const getFlagsFilterCols = () => {
    if (searchBarPosition === "adjacent") {
      return 7;
    }

    return 5;
  };

  const getAmountFilterCols = () => {
    if (searchBarPosition === "adjacent") {
      return 7 * !hideAmountFilter;
    }

    return 5 * !hideAmountFilter;
  };

  const getDateFilterCols = () => {
    if (searchBarPosition === "adjacent") {
      return 7 * !hideDateFilter;
    }

    return 5 * !hideDateFilter;
  };

  const getStatusFilterCols = () => {
    if (!hasAccessToStatusFilter) {
      return 0;
    }
    if (searchBarPosition === "adjacent") {
      return 4;
    }
    return 3;
  };

  const getSearchCols = () =>
    24 -
    (getDateFilterCols() + getAmountFilterCols() + getFlagsFilterCols() + getStatusFilterCols());

  return (
    <StyledRow
      styling={styling}
      view={renderView}
      onKeyDown={handleKeydown}
      gutter={4}
      id={id}
      type="flex"
    >
      <Col md={getSearchCols()} xs={24} className="expense-search-bar" tabIndex={0}>
        {renderSearchInput()}
      </Col>
      <Col md={getFlagsFilterCols()} xs={24} className="expense-flag-filter" tabIndex={0}>
        {renderFlagsSearch()}
      </Col>
      <Col md={getDateFilterCols() * !hideDateFilter} xs={24 * !hideDateFilter} tabIndex={0}>
        {renderDateSearch()}
      </Col>
      <Col md={getAmountFilterCols() * !hideAmountFilter} xs={24 * !hideAmountFilter} tabIndex={0}>
        {renderAmountSearch()}
      </Col>
      {hasAccessToStatusFilter && (
        <Col md={getStatusFilterCols()} tabIndex={0}>
          {renderStatusSearch()}
        </Col>
      )}
    </StyledRow>
  );
};

ExpenseSearchBar.propTypes = {
  styling: PropTypes.object,
  renderView: PropTypes.string,
  excludeOptions: PropTypes.array,
  hideDateFilter: PropTypes.bool,
  hideAmountFilter: PropTypes.bool,
  searchBarPosition: PropTypes.oneOf(["above", "adjacent"]),
  onSearch: PropTypes.func,
  defaultValues: PropTypes.object,
  orgDwollaCustomerData: PropTypes.object,
  selectedTab: PropTypes.string,
};

ExpenseSearchBar.defaultProps = {
  excludeOptions: [],
  hideDateFilter: false,
  hideAmountFilter: false,
  searchBarPosition: "above",
};

export default memo(ExpenseSearchBar);
