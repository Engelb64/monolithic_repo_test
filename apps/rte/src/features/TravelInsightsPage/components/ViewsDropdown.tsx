import { useCallback, useState } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@core/ui";

import type { View } from "../../../services/rest/views/views";
import DropdownItem from "./DropdownItem";
import { type SelectedFilter } from "./FilterOptions";
import SearchInput from "./SearchInput";

export type ViewData = {
  endDate: string;
  orgId: string;
  selectedFilters: SelectedFilter[];
  startDate: string;
  userId: string;
};

type ViewDropdownProps = {
  defaultView: string;
  onViewSelect: (view: View) => void;
  setDefaultView: (view: string) => void;
  setFilterParameters: (filters: SelectedFilter[]) => void;
  viewData: ViewData;
  views?: View[];
};

const ViewDropdown = ({
  views,
  defaultView,
  setDefaultView,
  setFilterParameters,
  viewData,
  onViewSelect,
}: ViewDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSelect = useCallback(
    (view: View) => {
      setDefaultView(view.name);
      setFilterParameters(
        view.filters.map(({ property, values }) => ({
          property,
          selectedValues: values,
        })) as SelectedFilter[],
      );
      onViewSelect(view);
      setIsOpen(false);
    },
    [onViewSelect, setDefaultView, setFilterParameters],
  );

  const handleSearch = useCallback((searchValue) => {
    setSearchQuery(searchValue);
  }, []);

  const handleOpenChange = useCallback((isMenuOpen) => {
    setIsOpen(isMenuOpen);
    if (!isMenuOpen) {
      setSearchQuery("");
    }
  }, []);

  if (!views) return null;

  const filteredViews = views.filter((view) =>
    view?.name?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="medium"
          shape="pill"
          iconName="LayoutDashboard"
          iconNameRight={isOpen ? "ChevronUp" : "ChevronDown"}
          iconPosition="both"
          text={defaultView || "Default View"}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[19rem] w-[17rem] overflow-y-auto py-3" align="start">
        <div className="px-3 pb-2 pt-1">
          <SearchInput
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        {filteredViews.map((view) => (
          <DropdownMenuItem key={view.ID} asChild>
            <DropdownItem
              view={view}
              onSelect={() => handleSelect(view)}
              isSelected={view.name === defaultView}
              viewData={viewData}
            />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ViewDropdown;
