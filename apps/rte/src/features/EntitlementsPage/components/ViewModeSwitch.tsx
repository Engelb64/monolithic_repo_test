import { useCallback } from "react";

import { SwitchRoot, SwitchThumb } from "@core/ui";

import GridIcon from "../../../assets/imgs/grid.svg?react";
import ListIcon from "../../../assets/imgs/list.svg?react";
import type { ViewMode } from "../types";

export type ViewModeSwitchProps = {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
};

const ViewModeSwitch = ({ mode, onChange }: ViewModeSwitchProps) => {
  const handleCheckChange = useCallback(
    (checked: boolean) => {
      onChange(checked ? "grid" : "list");
    },
    [onChange],
  );

  return (
    <SwitchRoot
      className="cursor-pointer rounded-full border-0 bg-[#F8F8FA] p-0.5"
      onCheckedChange={handleCheckChange}
      checked={mode === "grid"}
    >
      <SwitchThumb className="group flex">
        <span className="absolute z-0 size-7 rounded-full bg-white shadow-[0px_2.5px_10px_rgba(0,0,0,0.08)] transition-transform duration-300 group-data-[state=checked]:translate-x-[calc(100%+0.25rem)]" />
        <div className="flex gap-1">
          <div className="relative z-10 size-7">
            <ListIcon className="transition-colors duration-300 group-data-[state=checked]:text-neutrals-400 group-data-[state=unchecked]:text-[#6C7580]" />
          </div>
          <div className="relative z-10 size-7">
            <GridIcon className="transition-colors duration-300 group-data-[state=checked]:text-[#6C7580] group-data-[state=unchecked]:text-neutrals-400" />
          </div>
        </div>
      </SwitchThumb>
    </SwitchRoot>
  );
};

export default ViewModeSwitch;
