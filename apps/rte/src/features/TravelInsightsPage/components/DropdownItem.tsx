import { forwardRef, useCallback } from "react";

import { Text } from "@core/ui";

import type { View } from "../../../services/rest/views/views";
import PopoverMenu from "./PopoverMenu";
import { type ViewData } from "./ViewsDropdown";

type DropdownItemProps = {
  isSelected: boolean;
  onSelect: () => void;
  view: View;
  viewData: ViewData;
};

const DropdownItem = forwardRef<HTMLDivElement, DropdownItemProps>(
  ({ view, onSelect, isSelected, viewData }, ref) => {
    const handleKeyPress = useCallback(
      (event) => {
        if (event.key === "Enter" || event.key === " ") {
          onSelect();
        }
      },
      [onSelect],
    );

    return (
      <div
        ref={ref}
        className="hover:bg-neutrals-200 flex w-full cursor-pointer items-center justify-between px-4 py-2"
        role="menuitem"
        tabIndex={0}
        onClick={onSelect}
        onKeyPress={handleKeyPress}
      >
        <Text weight={isSelected ? "bold" : "normal"}>{view.name}</Text>
        {view.ID !== "DEFAULT" && (
          <PopoverMenu viewName={view.name} viewId={view.ID} viewData={viewData} />
        )}
      </div>
    );
  },
);

export default DropdownItem;
