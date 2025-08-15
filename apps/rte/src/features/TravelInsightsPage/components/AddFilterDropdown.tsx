import { useCallback, useMemo, useState } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ScrollArea,
  Text,
} from "@core/ui";

import type { Field } from "../../../services/rest/forms/forms";
import SearchInput from "./SearchInput";

type AddFilterDropdownProps = {
  fields: Field[];
  onAddFilter: (field: Field) => void;
  selectedFilters: Field[];
};

const AddFilterDropdown = ({ fields, onAddFilter, selectedFilters }: AddFilterDropdownProps) => {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredFields = useMemo(
    () => fields.filter((field) => field.name.toLowerCase().includes(searchTerm.toLowerCase())),
    [fields, searchTerm],
  );

  const handleSearch = useCallback((searchValue) => {
    setSearchTerm(searchValue);
  }, []);

  const handleAddFilter = useCallback(
    (field: Field) => {
      if (!selectedFilters.some((selectedFilter) => selectedFilter.ID === field.ID)) {
        onAddFilter(field);
      }
    },
    [onAddFilter, selectedFilters],
  );

  const isFilterSelected = useCallback(
    (fieldId: string) => selectedFilters.some((filter) => filter.ID === fieldId),
    [selectedFilters],
  );

  const handleSelectFilter = useCallback(
    (field: Field) => {
      if (!isFilterSelected(field.ID)) {
        handleAddFilter(field);
      }
    },
    [isFilterSelected, handleAddFilter],
  );

  const handleOpenChange = useCallback((isOpen) => {
    if (!isOpen) {
      setSearchTerm("");
    }
  }, []);

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          iconName="Plus"
          iconPosition="left"
          shape="pill"
          size="medium"
          text="Add Filter"
          variant="ghost"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 py-3" align="start">
        <div className="px-3 pb-2 pt-1">
          <SearchInput
            placeholder="Search"
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        <ScrollArea>
          <div className="max-h-52 pl-3">
            {filteredFields.length === 0 && (
              <div className="py-2 text-center">No filters found</div>
            )}
            {filteredFields.map((field) => (
              <DropdownMenuItem key={field.ID} asChild>
                <div
                  className="hover:bg-neutrals-200 cursor-pointer p-2"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectFilter(field)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectFilter(field);
                    }
                  }}
                >
                  <Text color={isFilterSelected(field.ID) ? "text-300" : "primary-500"}>
                    {field.name}
                  </Text>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default AddFilterDropdown;
