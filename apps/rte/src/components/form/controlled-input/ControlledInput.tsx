import type { ChangeEvent } from "react";
import { Controller, type Control, type ControllerProps, type FieldValues } from "react-hook-form";

import { Input, type InputProps } from "@core/ui";

type ControlledInputProps<T extends FieldValues> = Omit<ControllerProps<T>, "render" | "control"> &
  InputProps & {
    control: Control<T>;
    onChange?: (
      onChange: (...event: unknown[]) => void,
    ) => (e: ChangeEvent<HTMLInputElement>) => void;
  };

export const ControlledInput = <T extends FieldValues>({
  name,
  control,
  type,
  onChange,
  placeholder,
}: ControlledInputProps<T>) => (
  <Controller
    name={name}
    control={control}
    render={({ field, fieldState }) => (
      <Input
        id={name}
        error={fieldState.error?.message}
        onChange={onChange ? onChange(field.onChange) : field.onChange}
        onBlur={field.onBlur}
        type={type}
        value={field.value}
        placeholder={placeholder}
      />
    )}
  />
);
