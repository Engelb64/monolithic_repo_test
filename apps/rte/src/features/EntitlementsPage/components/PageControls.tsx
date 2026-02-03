import { useCallback, useMemo, type ChangeEvent } from "react";
import { debounce } from "lodash";

import { Icon, Input } from "@core/ui";

import type { ViewMode } from "../types";
import ViewModeSwitch from "./ViewModeSwitch";

type PageControlsProps = {
  onSearchQueryChange: (searchQuery: string) => void;
  onViewModeChange: (viewMode: ViewMode) => void;
  viewMode: ViewMode;
};

const PageControls = ({ viewMode, onViewModeChange, onSearchQueryChange }: PageControlsProps) => {
  const handleSearchQueryChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      onSearchQueryChange(e.target.value);
    },
    [onSearchQueryChange],
  );

  const debouncedSearch = useMemo(
    () => debounce(handleSearchQueryChange, 400),
    [handleSearchQueryChange],
  );

  return (
    <div className="my-6 flex h-8 justify-between">
      <div className="w-[17.875rem]">
        <Input
          placeholder="Search roles"
          iconAfter={
            <Icon name="Search" size="small" background="[#F8F8FA]" color="neutrals-400" />
          }
          className="rounded-[2.75rem] border-0 bg-[#F8F8FA] placeholder:!text-[color:var(--cen-colors-placeholder-500)]"
          onChange={debouncedSearch}
        />
      </div>
      <ViewModeSwitch mode={viewMode} onChange={onViewModeChange} />
    </div>
  );
};

export default PageControls;
