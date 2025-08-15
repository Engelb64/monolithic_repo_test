import { useState } from "react";
import PropTypes from "prop-types";

import useCustomFields from "../../common/useCustomFields";
import SearchInput from "../../components/SearchInput";
import { SearchBarClearButton, SearchBarWrapper } from "./styledComponents";

const baseOptionsMap = {
  costCenterID: "costCenterID",
  "merchant.name": "merchant.name",
  expenseTypeID: "expenseTypeID",
};

const baseOptions = [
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
];

export const SearchBar = ({ onSearch }) => {
  const [clearSelection, setClearSelection] = useState(false);

  const { customFields = [] } = useCustomFields("searchCriteria");

  const getSearchOptions = () => {
    // doing filtering to exclude duplicate items with base options
    const filteredCustomFields = customFields
      .filter((field) => !baseOptionsMap[field.property])
      .map((field) => ({
        id: field.property,
        key: field.property,
        label: field.name,
      }));

    return [...baseOptions, ...filteredCustomFields];
  };

  const onClear = () => {
    // TODO: rework Select from center-ui package to avoid using clearSelection prop.
    // Need to add a method for returning ref from select,
    // add a method to clear select from outside,
    // remove 'clearSelection' prop
    setClearSelection(true);
    setTimeout(() => setClearSelection(false));
  };

  return (
    <SearchBarWrapper>
      <SearchInput
        clearSelection={clearSelection}
        placeholder="Search"
        style={{ width: "35%" }}
        searchOptions={getSearchOptions()}
        onSearch={onSearch}
      />
      <SearchBarClearButton onClick={onClear}>Clear all</SearchBarClearButton>
    </SearchBarWrapper>
  );
};

SearchBar.propTypes = {
  onSearch: PropTypes.func.isRequired,
};
