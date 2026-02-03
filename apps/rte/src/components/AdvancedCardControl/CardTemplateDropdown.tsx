import { Dropdown, type DropdownOption } from "@core/ui";

export const CardTemplateDropdown = ({
  onChange,
  options = [],
  hasNoTemplateOption = false,
  value,
}) => {
  const dropdownOptions: DropdownOption[] = hasNoTemplateOption
    ? [{ value: "", label: "No template" }, ...options]
    : options;

  return (
    <Dropdown
      onChange={onChange}
      value={value || dropdownOptions[0]}
      options={dropdownOptions}
      noOptionsMessage="No results"
    />
  );
};
