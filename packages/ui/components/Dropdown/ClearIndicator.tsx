import { X } from "lucide-react";
import { components, type ClearIndicatorProps, type GroupBase } from "react-select";

import type { DropdownOption } from "../..";

export const ClearIndicator = <T,>(
  props: ClearIndicatorProps<DropdownOption<T>, false, GroupBase<DropdownOption<T>>>,
) => {
  const {
    clearValue,
    selectProps: { isDisabled },
  } = props;

  return (
    <components.ClearIndicator {...props}>
      <button
        title="Clear"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          if (!isDisabled) clearValue();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!isDisabled) clearValue();
          }
        }}
        className="m-0 flex cursor-pointer items-center justify-center border-none bg-transparent p-0"
        style={{ width: "20px", height: "20px" }}
      >
        <X className="fill-none" size={16} />
      </button>
    </components.ClearIndicator>
  );
};
