import { useEffect, useMemo, useRef, useState } from "react";
import Select, {
  components,
  type ClearIndicatorProps,
  type DropdownIndicatorProps,
  type GroupBase,
  type IndicatorsContainerProps,
  type MultiValue,
  type OptionProps,
  type SelectInstance,
  type StylesConfig,
} from "react-select";

import type { DropdownOption } from "../Dropdown";
import { Icon } from "../Icon";

export type MultiDropdownProps = {
  onChange: (newValue: MultiValue<DropdownOption>) => void;
  options: DropdownOption[];
  value: MultiValue<DropdownOption>;
  ariaLabel?: string;
  error?: string;
  id?: string;
  isRequired?: boolean;
  label?: string;
  noOptionsMessage?: string;
  placeholder?: string;
};

const CustomIndicatorsContainer = (
  props: IndicatorsContainerProps<DropdownOption, true, GroupBase<DropdownOption>>,
) => {
  const { children } = props;
  return <div className="flex items-center">{children}</div>;
};

const CustomClearIndicator = (
  props: ClearIndicatorProps<DropdownOption, true, GroupBase<DropdownOption>>,
) => {
  return (
    <components.ClearIndicator {...props}>
      <button
        className="m-0 flex cursor-pointer items-center justify-center border-none bg-transparent p-0"
        style={{ width: "20px", height: "20px" }}
      >
        <Icon
          data-testid="icon-container"
          name="X"
          color="text-50"
          background="neutrals-300"
          size="xsmall"
        />
      </button>
    </components.ClearIndicator>
  );
};

const CustomDropdownIndicator = (
  props: DropdownIndicatorProps<DropdownOption, true, GroupBase<DropdownOption>>,
) => (
  <components.DropdownIndicator {...props}>
    <div className="flex items-center justify-center" style={{ width: "20px", height: "20px" }}>
      <Icon name="ChevronsUpDown" size="xsmall" />
    </div>
  </components.DropdownIndicator>
);

const CustomOption = (props: OptionProps<DropdownOption, true, GroupBase<DropdownOption>>) => {
  const { data, isSelected } = props;
  return (
    <components.Option {...props}>
      <div className="flex items-center justify-start gap-4">
        <span className="flex w-4 justify-center">
          {isSelected && <Icon name="Check" color="primary-400" size="xsmall" />}
        </span>
        {data?.label}
      </div>
    </components.Option>
  );
};

const scrollbarStyles = {
  "&::-webkit-scrollbar": {
    width: "0.625rem",
    height: "2.5rem",
  },
  "&::-webkit-scrollbar-track": {
    background: "transparent",
  },
  "&::-webkit-scrollbar-thumb": {
    background: "#000000",
    borderRadius: "2.5rem",
  },
  "&::-webkit-scrollbar-thumb:hover": {
    background: "#000000",
  },
};

const customStyles: StylesConfig<DropdownOption, true> = {
  valueContainer: (provided) => ({
    ...provided,
    display: "flex",
    flexWrap: "wrap",
    maxHeight: "6rem",
    overflowY: "auto",
    padding: "0.25rem 0",
    margin: 0,
    ...scrollbarStyles,
  }),
  multiValue: (provided) => ({
    ...provided,
    borderRadius: "9999px",
    backgroundColor: "#D1E8FF",
    color: "#0F4C81",
    padding: "0 0.5rem",
    margin: "2px",
  }),
  multiValueLabel: (provided) => ({
    ...provided,
    color: "#0F4C81",
  }),
  multiValueRemove: (provided) => ({
    ...provided,
    color: "#0F4C81",
    cursor: "pointer",
    "&:hover": {
      backgroundColor: "#BAD8FB",
      color: "#0F4C81",
    },
  }),
  menu: (provided) => ({
    ...provided,
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: "#767676",
    boxShadow: "0 4px 8px rgba(0,0,0,0.1)",
    borderRadius: "0.5rem",
    marginTop: 4,
    overflow: "hidden",
  }),
  menuList: (provided) => ({
    ...provided,
    padding: 0,
    ...scrollbarStyles,
  }),
  option: (provided, state) => {
    const backgroundColor = state.isFocused ? "#F0F0F0" : "#FFFFFF";
    return {
      ...provided,
      backgroundColor,
      color: "#0F172A",
      padding: "0.5rem 1rem",
    };
  },
  indicatorsContainer: (provided) => ({
    ...provided,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: 0,
    margin: 0,
  }),
  placeholder: (provided) => ({
    ...provided,
    color: "#000000",
  }),
  input: (provided) => ({
    ...provided,
    color: "#000000",
    caretColor: "#000000",
  }),
  singleValue: (provided) => ({
    ...provided,
    color: "#000000",
  }),
};

export const MultiDropdown = ({
  id,
  options,
  label,
  error,
  isRequired = false,
  value,
  onChange,
  placeholder,
  noOptionsMessage = "No results",
  ariaLabel,
}: MultiDropdownProps) => {
  const selectRef = useRef<SelectInstance<DropdownOption, true>>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const lastNoResultsState = useRef(false);

  // usa id do label para aria-labelledby quando label existir
  const labelId = id ? `${id}-label` : undefined;

  useEffect(() => {
    if (selectRef.current) {
      const control = selectRef.current.controlRef;
      if (control) {
        control.scrollTop = control.scrollHeight;
      }
    }
  }, [value]);

  // Detectar "sem resultados" e anunciar no leitor de tela
  useEffect(() => {
    const hasInput = inputValue.trim().length > 0;
    const hasNoOptions = options.length === 0;
    const isCurrentlyFocused = isFocused;

    const currentNoResults = hasInput && hasNoOptions && isCurrentlyFocused;

    if (currentNoResults && !lastNoResultsState.current) {
      const liveRegion = document.querySelector(`#${id || "multidropdown"}-sr-status`);
      if (liveRegion) {
        liveRegion.textContent = "";
        (liveRegion as HTMLElement).setAttribute("aria-live", "off");
        setTimeout(() => {
          liveRegion.textContent = noOptionsMessage;
          (liveRegion as HTMLElement).setAttribute("aria-live", "polite");
        }, 100);
      }
    } else if (!currentNoResults && lastNoResultsState.current) {
      const liveRegion = document.querySelector(`#${id || "multidropdown"}-sr-status`);
      if (liveRegion) {
        liveRegion.textContent = "";
      }
    }

    lastNoResultsState.current = currentNoResults;
  }, [options.length, isFocused, inputValue, noOptionsMessage, id]);

  const styles = useMemo<StylesConfig<DropdownOption, true>>(
    () => ({
      ...customStyles,
      control: (provided, state) => {
        let borderColor: string;
        if (error) {
          borderColor = "#B73115";
        } else if (state.isFocused) {
          borderColor = "#4C7DF0";
        } else {
          borderColor = "#E4E7ED";
        }
        return {
          ...provided,
          width: "100%",
          minHeight: "40px",
          height: "40px",
          borderRadius: "0.375rem",
          borderColor,
          "&:hover": {
            borderColor: error ? "#B73115" : "#4C7DF0",
          },
          boxShadow: "none",
          overflow: "hidden",
          padding: "0 12px",
          display: "flex",
          alignItems: "center",
        };
      },
      dropdownIndicator: (provided) => ({
        ...provided,
        color: "neutral-700",
        padding: 0,
        margin: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }),
      clearIndicator: (provided) => ({
        ...provided,
        padding: 0,
        margin: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }),
    }),
    [error],
  );

  return (
    <>
      {label && (
        <label id={labelId} htmlFor={id} className="font-medium mb-1 block">
          {label}
          {isRequired && <span className="text-red-600">*</span>}
        </label>
      )}

      {/* Região viva para leitores de tela anunciar "No results" */}
      <div
        id={`${id || "multidropdown"}-sr-status`}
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

      <Select
        inputId={id}
        /* Se houver label visível, preferimos aria-labelledby; senão, cai no aria-label */
        aria-label={(() => {
          if (label) return undefined;
          if (ariaLabel) return ariaLabel;
          if (placeholder) return placeholder;
          return "Select options";
        })()}
        aria-labelledby={label ? labelId : undefined}
        tabIndex={0}
        ref={selectRef}
        isMulti
        options={options}
        value={value}
        onChange={onChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onInputChange={(newValue) => setInputValue(newValue)}
        styles={styles}
        placeholder={placeholder}
        noOptionsMessage={() => noOptionsMessage}
        components={{
          IndicatorsContainer: CustomIndicatorsContainer,
          ClearIndicator: CustomClearIndicator,
          DropdownIndicator: CustomDropdownIndicator,
          IndicatorSeparator: () => null,
          Option: CustomOption,
        }}
        closeMenuOnSelect={false}
        hideSelectedOptions={false}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </>
  );
};
