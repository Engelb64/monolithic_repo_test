import { Controller, type Control, type ControllerProps, type FieldValues } from "react-hook-form";

import { Dropdown, type DropdownOption, type DropdownProps } from "@core/ui";

type ControlledInputProps<T extends FieldValues, V> = Omit<
  ControllerProps<T>,
  "render" | "control"
> &
  Omit<DropdownProps<V>, "onChange" | "value"> & {
    control: Control<T>;
    onChange?: (onChange: (...event: unknown[]) => void) => (e: DropdownOption<V>) => void;
  };

export const ControlledDropdown = <T extends FieldValues, V>({
  name,
  control,
  onChange,
  options,
  placeholder,
  hideDropdownIndicator,
  isCreatable,
  isClearable,
  hideSelectedOptions,
  onInputChange,
}: ControlledInputProps<T, V>) => (
  <Controller
    name={name}
    control={control}
    render={({ field, fieldState }) => (
      <Dropdown
        error={fieldState.error?.message}
        onChange={(val) => (onChange ? onChange(field.onChange)(val) : field.onChange(val))}
        onInputChange={onInputChange}
        options={options}
        onBlur={field.onBlur}
        value={field.value}
        placeholder={placeholder}
        hideDropdownIndicator={hideDropdownIndicator}
        isCreatable={isCreatable}
        isClearable={isClearable}
        hideSelectedOptions={hideSelectedOptions}
        ariaLabel={placeholder || "Select an option"}
      />
    )}
  />
);
