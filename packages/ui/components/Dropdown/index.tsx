import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, LoaderCircle, PencilRuler } from "lucide-react";
import Select, {
  components,
  type ActionMeta,
  type DropdownIndicatorProps,
  type InputActionMeta,
  type MenuListProps,
  type SingleValue,
  type SingleValueProps,
  type StylesConfig,
} from "react-select";
import CreatableSelect from "react-select/creatable";

import { Text } from "../Text";
import { ClearIndicator } from "./ClearIndicator";
import { MenuList } from "./MenuList";

export type DropdownOption<T = string> = SingleValue<{
  label: string;
  value: T | null;
  isDisabled?: boolean;
}>;

export type DropdownProps<T> = {
  options: DropdownOption<T>[];
  ariaLabel?: string;
  describedByIds?: string[];
  enableInfiniteScroll?: boolean;
  error?: string;
  fetchMoreOptions?: () => void;
  hasMoreOptions?: boolean;
  hideDropdownIndicator?: boolean;
  hideSelectedOptions?: boolean;
  id?: string;
  inputEditable?: boolean;
  inputId?: string;
  isClearable?: boolean;
  isCreatable?: boolean;
  isDisabled?: boolean;
  isLoading?: boolean;
  isSearchable?: boolean;
  labelId?: string;
  maxMenuHeight?: number;
  noOptionsMessage?: string;
  onBlur?: () => void;
  onChange?: (newValue: DropdownOption<T>, action: ActionMeta<DropdownOption<T>>) => void;
  onInputChange?: (newValue: string) => void;
  placeholder?: string;
  value?: DropdownOption<T>;
};

const scrollbarStyles = {
  "&::-webkit-scrollbar": { width: "0.625rem", height: "2.5rem" },
  "&::-webkit-scrollbar-track": { background: "transparent" },
  "&::-webkit-scrollbar-thumb": { background: "neutrals-400", borderRadius: "2.5rem" },
  "&::-webkit-scrollbar-thumb:hover": { background: "neutrals-500" },
};

const setCustomStyles = <T,>(
  hasError: boolean,
  inputEditable?: boolean,
): StylesConfig<DropdownOption<T>, false> => ({
  control: (baseStyles, state) => ({
    ...baseStyles,
    borderRadius: "0.25rem",
    margin: "0 auto",
    minHeight: "40px",
    height: "40px",
    padding: "0 12px",
    display: "flex",
    alignItems: "center",

    borderColor: (() => {
      if (hasError) return "#AF2712";
      if (state.isFocused) return "#3B82F6";
      return "#767676";
    })(),
    borderWidth: state.isFocused ? "2px" : "1px",
    outline: (() => {
      if (state.isFocused) {
        if (hasError) return "2px solid #AF2712";
        return "2px solid #3B82F6";
      }
      return "none";
    })(),
    outlineOffset: "2px",

    backgroundColor: (() => {
      if (state.isFocused) {
        if (hasError) {
          return "#FEF2F2";
        }
        return "#EFF6FF";
      }
      return "white";
    })(),

    boxShadow: (() => {
      if (state.isFocused) {
        return hasError ? "0 0 0 2px rgba(175, 39, 18, 0.2)" : "0 0 0 2px rgba(59, 130, 246, 0.2)";
      }
      return "none";
    })(),

    "&:hover": {
      borderColor: (() => {
        if (hasError) return "#AF2712";
        if (state.isFocused) return "#3B82F6";
        return "#9CA3AF";
      })(),
    },
    "&:focus-within": {
      borderColor: hasError ? "#AF2712" : "#3B82F6",
      borderWidth: "2px",
      backgroundColor: hasError ? "#FEF2F2" : "#EFF6FF",
      outline: hasError ? "2px solid #AF2712" : "2px solid #3B82F6",
      outlineOffset: "2px",
    },

    overflow: "hidden",
    position: "relative",
    cursor: "pointer",
    ...scrollbarStyles,
  }),

  singleValue: (base) => ({
    ...base,
    color: "text-500",
    fontWeight: "normal",
    textDecoration: "none",
    margin: 0,
    padding: 0,
  }),

  placeholder: (base) => ({
    ...base,
    color: "#9CA3AF",
    fontWeight: "normal",
    fontStyle: "normal",
    margin: 0,
    padding: 0,
  }),

  input: (base) => ({
    ...base,
    margin: 0,
    padding: 0,
    "> input": { opacity: inputEditable ? "1 !important" : undefined },
    "&:focus": { outline: "none" },
  }),

  valueContainer: (base) => ({
    ...base,
    padding: 0,
    margin: 0,
    display: "flex",
    alignItems: "center",
  }),

  indicatorsContainer: (base) => ({
    ...base,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: 0,
    margin: 0,
  }),

  dropdownIndicator: (base) => ({
    ...base,
    color: "neutral-700",
    padding: 0,
    margin: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  }),

  clearIndicator: (base) => ({
    ...base,
    padding: 0,
    margin: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  }),

  option: (base, state) => ({
    ...base,
    backgroundColor: (() => {
      if (state.isFocused) return "#DBEAFE";
      if (state.isSelected) return "#3B82F6";
      return "white";
    })(),
    color: state.isSelected ? "white" : "#111827",
    cursor: "pointer",

    borderLeft: state.isFocused ? "4px solid #3B82F6" : "4px solid transparent",
    paddingLeft: "12px",

    fontWeight: state.isFocused ? "600" : "normal",
    textDecoration: state.isFocused && !state.isSelected ? "underline" : "none",

    "&:active": {
      backgroundColor: "#BFDBFE",
    },
  }),

  menu: (base) => ({
    ...base,
    zIndex: 9999,
    border: "1px solid #D1D5DB",
    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
  }),
});

export const Dropdown = <T,>({
  options,
  value,
  onChange,
  onBlur,
  placeholder,
  hideDropdownIndicator,
  onInputChange,
  isCreatable,
  isClearable = true,
  error,
  hideSelectedOptions,
  maxMenuHeight = 200,
  inputEditable = false,
  isSearchable = true,
  enableInfiniteScroll = false,
  fetchMoreOptions,
  hasMoreOptions = false,
  isLoading = false,
  isDisabled = false,
  inputId,
  labelId,
  describedByIds,
  ariaLabel,
  id,
  noOptionsMessage = "No results",
}: DropdownProps<T>) => {
  const [inputValue, setInputValue] = useState(value?.label || "");
  const [isFocused, setIsFocused] = useState(false);
  const lastNoResultsState = useRef(false);
  const DropdownComponent = isCreatable ? CreatableSelect : Select;
  const hasError = !!error;

  const currentValueId = inputId ? `${inputId}-value` : undefined;
  const ariaLabelledby = [labelId, currentValueId].filter(Boolean).join(" ");
  const ariaDescribedby = [
    hasError ? `dropdown-error-${placeholder}` : undefined,
    ...(describedByIds || []),
  ]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    if (inputEditable) {
      setInputValue(value?.label || "");
    }
  }, [value?.label, inputEditable]);

  useEffect(() => {
    // More robust detection of "no results" state
    const hasInput = inputValue.trim().length > 0;
    const hasNoOptions = options.length === 0;
    const isNotLoading = !isLoading;
    const isCurrentlyFocused = isFocused;

    const currentNoResults = hasInput && hasNoOptions && isNotLoading && isCurrentlyFocused;

    // Announce only when transitioning to "no results" state
    if (currentNoResults && !lastNoResultsState.current) {
      // Use a live region to announce the change
      const liveRegion = document.querySelector(`#${id || "dropdown"}-sr-status`);
      if (liveRegion) {
        // Clear the content first
        liveRegion.textContent = "";
        liveRegion.setAttribute("aria-live", "off");

        // Use setTimeout to ensure the announcement happens
        setTimeout(() => {
          liveRegion.textContent = noOptionsMessage;
          liveRegion.setAttribute("aria-live", "polite");
        }, 100);
      }
    } else if (!currentNoResults && lastNoResultsState.current) {
      // Clear the announcement when results are available again
      const liveRegion = document.querySelector(`#${id || "dropdown"}-sr-status`);
      if (liveRegion) {
        liveRegion.textContent = "";
      }
    }

    lastNoResultsState.current = currentNoResults;
  }, [options.length, inputValue, isLoading, isFocused, noOptionsMessage, id]);

  const handleInputChange = (newInputValue: string, actionMeta: InputActionMeta) => {
    if (onInputChange) onInputChange(newInputValue);
    if (actionMeta.action === "input-change" && inputEditable) setInputValue(newInputValue);
  };

  const handleOnChange = (selected: DropdownOption<T>, meta: ActionMeta<DropdownOption<T>>) => {
    if (onChange) onChange(selected, meta);
    if (inputEditable && selected) {
      setInputValue(selected.label);
    }
  };

  const handleFocus = () => setIsFocused(true);

  const handleBlur = () => {
    setIsFocused(false);
    if (onBlur) onBlur();
  };

  return (
    <div className="relative">
      {isFocused && !hasError && (
        <div className="absolute inset-x-0 -top-1 h-1 rounded-t bg-blue-500" />
      )}

      <div
        id={`${id || "dropdown"}-sr-status`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label="Search results status"
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          overflow: "hidden",
          clip: "rect(1px, 1px, 1px, 1px)",
          left: "-10000px",
          top: "-10000px",
        }}
      />

      <DropdownComponent<DropdownOption<T>, false>
        id={id}
        aria-label={ariaLabel || placeholder || "Select an option"}
        aria-invalid={hasError}
        aria-describedby={ariaDescribedby || undefined}
        aria-labelledby={ariaLabelledby || undefined}
        tabIndex={0}
        options={options}
        value={value || null}
        onChange={handleOnChange}
        onInputChange={handleInputChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        styles={setCustomStyles<T>(hasError, inputEditable)}
        components={{
          ClearIndicator,
          IndicatorSeparator: () => null,
          ...(hideDropdownIndicator
            ? { DropdownIndicator: () => null }
            : {
                DropdownIndicator: (props: DropdownIndicatorProps<DropdownOption<T>, false>) => {
                  if (isLoading)
                    return (
                      <components.DropdownIndicator {...props}>
                        <LoaderCircle
                          data-testid="loading-icon"
                          aria-label="Loading"
                          className="mx-2 animate-spin fill-none"
                        />
                      </components.DropdownIndicator>
                    );
                  if (isDisabled)
                    return (
                      <components.DropdownIndicator {...props}>
                        <PencilRuler
                          data-testid="disabled-icon"
                          className="mx-2 fill-none"
                          size={18}
                        />
                      </components.DropdownIndicator>
                    );

                  const {
                    selectProps: { menuIsOpen },
                  } = props;

                  return (
                    <components.DropdownIndicator {...props}>
                      <div className="flex items-center">
                        {isFocused && (
                          <div
                            className="mr-1 size-2 animate-pulse rounded-full bg-blue-500"
                            aria-hidden="true"
                          />
                        )}
                        {menuIsOpen ? (
                          <ChevronUp data-testid="chevron-up" className="mx-2 fill-none" />
                        ) : (
                          <ChevronDown data-testid="chevron-down" className="mx-2 fill-none" />
                        )}
                      </div>
                    </components.DropdownIndicator>
                  );
                },
              }),
          MenuList: ({ innerRef, children, ...props }: MenuListProps<DropdownOption<T>, false>) => (
            <components.MenuList {...props} innerRef={innerRef}>
              <MenuList
                innerRef={innerRef}
                maxMenuHeight={maxMenuHeight}
                enableInfiniteScroll={enableInfiniteScroll}
                hasMoreOptions={hasMoreOptions}
                isLoading={isLoading}
                fetchMoreOptions={fetchMoreOptions}
              >
                {children}
              </MenuList>
            </components.MenuList>
          ),
          SingleValue: ({ children, ...props }: SingleValueProps<DropdownOption<T>, false>) => (
            <components.SingleValue {...props}>
              <div id={currentValueId}>{children}</div>
            </components.SingleValue>
          ),
        }}
        noOptionsMessage={() => (
          <Text color="#666666" variant="subtext" role="status" aria-live="polite">
            No options
          </Text>
        )}
        placeholder={placeholder}
        isClearable={isClearable}
        formatCreateLabel={(val) => val}
        hideSelectedOptions={hideSelectedOptions}
        maxMenuHeight={maxMenuHeight}
        inputValue={inputEditable ? inputValue : undefined}
        controlShouldRenderValue={!inputEditable}
        isSearchable={isSearchable}
        isDisabled={isDisabled}
      />

      {isFocused && !hasError && (
        <div className="absolute inset-x-0 -bottom-1 h-1 rounded-b bg-blue-500" />
      )}

      {hasError && (
        <Text
          id={`dropdown-error-${placeholder}`}
          className="leading-5 text-[#AF2712]"
          variant="subtext"
          weight="light"
          role="alert"
          aria-live="polite"
        >
          {error}
        </Text>
      )}
    </div>
  );
};
