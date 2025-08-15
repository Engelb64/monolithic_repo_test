import { useMemo, useState, type ChangeEvent } from "react";
import { debounce } from "lodash";
import styled from "styled-components";

import SearchIcon from "../../../assets/imgs/search-icon.svg?react";
import SearchBox from "../../../components/SearchBox";
import type { FilterBarProps } from "./types";

// Leave only this piece as styled components to avoid rewriting to tailwind
export const SearchBoxStyled = styled(SearchBox)`
  height: 2rem;
  width: 17.875rem;

  .ant-input {
    height: 2rem;
    border-radius: 2.75rem;
    padding: 0.38rem 3.5rem 0.38rem 1rem !important;
    background-color: white !important;
  }

  .ant-input-suffix {
    right: 1rem;
  }
`;

const FilterBar = ({ onPrefixChange, prefix }: FilterBarProps) => {
  const [rawPrefix, setRawSearch] = useState(prefix);

  const debouncedPrefixChange = useMemo(
    () =>
      debounce((newPrefix: string) => {
        if (prefix !== newPrefix) {
          onPrefixChange(newPrefix);
        }
      }, 400),
    [prefix, onPrefixChange],
  );

  return (
    <div className="mb-3 flex justify-between">
      <div className="flex items-center gap-3">
        <SearchBoxStyled
          className="h-8 w-72"
          iconOption="suffix"
          iconComponent={<SearchIcon className="ml-[0.3125rem] size-4" />}
          value={rawPrefix}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setRawSearch(e.target.value);
          }}
          onPressEnter={(e: ChangeEvent<HTMLInputElement>) => {
            debouncedPrefixChange(e.target.value);
          }}
          onBlur={(e: ChangeEvent<HTMLInputElement>) => {
            debouncedPrefixChange(e.target.value);
          }}
          placeholder="Search templates"
          allowClear={false}
        />
      </div>
    </div>
  );
};

export default FilterBar;
