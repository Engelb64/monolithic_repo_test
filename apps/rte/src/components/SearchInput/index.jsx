import { isValidElement, memo, useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Icon, OverlineLabel, Select } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { generateRandomString } from "@core/ui-legacy/utils";

const containerID = generateRandomString("search-input");

const SelectStyled = styled(Select)`
  width: 100% !important;

  .ant-select-selection {
    .ant-select-selection__clear {
      display: absolute;
      right: 2.1875rem;
    }

    &:not(:hover) {
      border-color: ${Colors.bg_gray};
    }

    border-radius: 6.25rem;
    background-color: ${Colors.bg_gray};
    cursor: text !important;

    &::before {
      content: url("data:image/svg+xml,%3Csvg width='12' height='14' viewBox='0 0 12 14' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath fill-rule='evenodd' clip-rule='evenodd' d='M10.698 0.509277C11.223 0.509277 11.6918 0.821777 11.8918 1.30615C12.0918 1.79209 11.9824 2.34365 11.6105 2.71553L7.7277 6.80146V12.9452C7.7277 13.1749 7.58864 13.3812 7.37614 13.4671C7.30739 13.4937 7.23551 13.5077 7.1652 13.5077C7.0152 13.5077 6.86832 13.4483 6.76051 13.3358L4.80426 11.3124C4.7027 11.2077 4.64645 11.0671 4.64645 10.9218V6.82803L0.380823 2.71396C0.0105108 2.34209 -0.0988642 1.79053 0.102698 1.30615C0.304261 0.821777 0.773011 0.509277 1.29645 0.509277H10.698ZM6.7683 6.17023L10.8152 1.91866C10.8808 1.8546 10.8714 1.78429 10.8527 1.73741C10.8324 1.69054 10.7902 1.63429 10.698 1.63429H1.29642C1.20424 1.63429 1.16049 1.69054 1.14174 1.73741C1.12299 1.78429 1.11205 1.85304 1.17768 1.91866L5.60892 6.19679C5.71361 6.30148 5.77299 6.44523 5.77299 6.59366V10.6937L6.60424 11.5999V6.56866C6.60424 6.41866 6.66205 6.27647 6.7683 6.17023Z' fill='%23001C3D'/%3E%3C/svg%3E");
      display: inline-block !important;
      position: absolute;
      top: -0.188rem;
      right: 1rem;
      font-size: 1.625rem;
      color: ${Colors.midnight};
    }
  }

  .ant-select-selection__rendered {
    margin: 0 3rem 0 0.5rem !important;

    li {
      height: 1.625rem !important;
      line-height: 1.625rem !important;
      margin-top: 0.375rem !important;
      font-size: 0.75rem !important;
    }
  }

  .ant-select-selection__choice {
    background-color: rgb(0 79 224 / 10%) !important;
    border-color: rgb(0 79 224 / 10%) !important;
  }

  .ant-select-dropdown-menu-item-active,
  .ant-select-dropdown-menu-item:hover {
    .ant-select-selected-icon {
      color: ${Colors.monumental} !important;
      font-size: 0.75rem !important;
      font-weight: 400 !important;
      text-shadow: none !important;
      transition: none !important;

      .anticon {
        vertical-align: unset;
        font-size: 0.875rem !important;
      }
    }
  }

  .ant-select-selection__clear {
    background: ${Colors.bg_gray} !important;
  }

  .ant-select-selection--multiple {
    .ant-select-selection__rendered {
      line-height: 1.938rem;

      li {
        margin-top: 0.25rem !important;
      }
    }
  }
`;

const DropdownHeader = styled.div`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  padding: 0.75rem;
`;

const SearchInput = ({
  searchOptions,
  onSearch,
  defaultValue,
  style,
  placeholder,
  clearSelection,
}) => {
  const getOptionLabel = (newSearchWord, field) => (
    <span>
      <b>{newSearchWord}</b> in {field}
    </span>
  );

  const [options, setOptions] = useState([]);

  const [selectedOptions, setSelectedOptions] = useState([]);

  const handleChange = useCallback(
    (newSelectedOptions, runSearch = true) => {
      if (onSearch) {
        const rawValues = [];
        const fields = newSelectedOptions.map(({ key, label }) => {
          const i = key.indexOf(":");
          const field = key.slice(0, i);
          const value = key.slice(i + 1);
          const chosenOption = options?.find((op) => op.key?.split(":")[0] === field);

          rawValues.push({
            key,
            value,
            label: isValidElement(label) ? label.props.children[2] : label,
            operator: chosenOption?.operator,
          });
          return {
            field,
            value,
            operator: chosenOption?.operator,
          };
        });
        if (runSearch) {
          onSearch(fields, rawValues);
        }
      }
      if (!newSelectedOptions.length) {
        setOptions([]);
        setSelectedOptions([]);
        return;
      }
      setSelectedOptions(newSelectedOptions);
    },
    [onSearch, options],
  );

  useEffect(
    () => {
      if (defaultValue) {
        setOptions(defaultValue);
        const defaultSelected = defaultValue.map((v) => ({
          ...v,
          label: getOptionLabel(v.value, v.label),
        }));
        handleChange(defaultSelected, false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultValue],
  );

  const filteredOptions = options.filter(
    (o) => !selectedOptions.map((so) => so.key).includes(o.key),
  );

  const reset = () => {
    setOptions([]);
  };
  // User typing action
  const handleSearch = (newSearchWord) => {
    // If search text is empty then reset the options list
    if (!newSearchWord) {
      reset();
      return;
    }

    if (searchOptions) {
      const newOptions = searchOptions.map((o) => ({
        key: `${o.key}:${newSearchWord}`,
        value: newSearchWord,
        label: o.label,
        operator: o.operator,
      }));

      setOptions(newOptions);
    }
  };

  return (
    <OverlineLabel
      style={style}
      styleLabel={{
        fontSize: "0.75rem",
        color: Colors.monumental,
      }}
      styleText={{
        fontSize: "0.875rem",
        fontWeight: 400,
      }}
      text={
        <SelectStyled
          id={containerID}
          allowClear
          labelInValue
          value={selectedOptions}
          mode="multiple"
          placeholder={placeholder}
          clearSelection={clearSelection}
          onSearch={handleSearch}
          onChange={handleChange}
          size="large"
          notFoundContent={null}
          getPopupContainer={() => document.getElementById(containerID)}
          onDropdownVisibleChange={(visible) => !visible && reset()}
          aria-label={placeholder || "Search expenses"}
          menuItemSelectedIcon={
            <span>
              Enter to search <Icon type="enter" />
            </span>
          }
          dropdownRender={(menu) => (
            <>
              {selectedOptions.length === 0 && <DropdownHeader>Search for</DropdownHeader>}
              {menu}
            </>
          )}
        >
          {filteredOptions.map((item) => (
            <Select.Option key={item.key} label={item.label}>
              {getOptionLabel(item.value, item.label)}
            </Select.Option>
          ))}
        </SelectStyled>
      }
    />
  );
};

SearchInput.propTypes = {
  searchOptions: PropTypes.array.isRequired,
  onSearch: PropTypes.func,
  defaultValue: PropTypes.array,
  style: PropTypes.object,
  placeholder: PropTypes.string,
  clearSelection: PropTypes.bool,
};

SearchInput.defaultProps = {
  style: {},
  placeholder: "Search/filter expenses by employee, merchant, cost center...",
  clearSelection: false,
};

export default memo(SearchInput);
