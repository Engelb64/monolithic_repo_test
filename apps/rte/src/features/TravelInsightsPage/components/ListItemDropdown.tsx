import { useCallback, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MultiDropdown,
} from "@core/ui";

import { getFieldValuesList, getFieldValuesListQueryKey } from "../../../services/rest/forms/api";
import type { IAuthUser } from "../../UserInfoPage/types";
import type { SelectedFilter } from "./FilterOptions";
import RemoveFilterButton from "./RemoveFilterButton";

type ListItemDropdownProps = {
  fieldId: string;
  fieldName: string;
  onRemoveFilter: (fieldId: string) => void;
  onSelectItem: (selectedItems: string[]) => void;
  openDropdown: boolean;
  orgId: string;
  property: string;
  selectedItems: string[];
  setFilterParameters: (filters: SelectedFilter[]) => void;
  setOpenDropdown: (id: string | null) => void;
  userId: string;
  insightsViewerOf?: IAuthUser["insightsViewerOf"];
};

const ListItemDropdown = ({
  orgId,
  userId,
  fieldId,
  fieldName,
  onSelectItem,
  openDropdown,
  property,
  setOpenDropdown,
  insightsViewerOf,
  selectedItems,
  onRemoveFilter,
  setFilterParameters,
}: ListItemDropdownProps) => {
  const { data: fieldValuesData } = useQuery({
    queryKey: getFieldValuesListQueryKey({ orgId, userId, fieldId }),
    queryFn: () =>
      getFieldValuesList(fieldId, {
        limit: 1000,
        offset: "",
        contains: "",
        showdeleted: true,
        ruleids: null,
        showhidden: true,
      }),
  });

  const filteredItems = useMemo(() => {
    if (!fieldValuesData?.items) return [];
    return fieldValuesData.items.reduce(
      (acc, item) => {
        const isNotCostCenter = property !== "costCenterID";
        const hasNoRestictedCostCenters = !insightsViewerOf?.costCenters.length;
        const isAllowedCostCenter =
          hasNoRestictedCostCenters ||
          insightsViewerOf.costCenters.some((cc: unknown) => {
            if (typeof cc === "string") {
              return cc === item.ID;
            }
            if (cc && typeof cc === "object" && "ID" in cc && typeof cc.ID === "string") {
              return cc.ID === item.ID;
            }
            return false;
          });

        if (isNotCostCenter || isAllowedCostCenter) {
          acc.push({ value: item.ID, label: item.name });
        }
        return acc;
      },
      [] as { label: string; value: string }[],
    );
  }, [fieldValuesData, property, insightsViewerOf]);

  const handleDropdownChange = useCallback(
    (newValue) => {
      const newItems = newValue.map((option) => option.value);
      setFilterParameters(newItems);
      onSelectItem(newItems);
    },
    [onSelectItem, setFilterParameters],
  );

  const handleClearFilters = useCallback(() => {
    onRemoveFilter(fieldId);
  }, [onRemoveFilter, fieldId]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setOpenDropdown(open ? fieldId : null);
    },
    [fieldId, setOpenDropdown],
  );

  useEffect(() => {
    if (openDropdown) {
      setOpenDropdown(fieldId);
    }
  }, [openDropdown, setOpenDropdown, fieldId]);

  const displayFieldName =
    selectedItems.length > 0 ? `${fieldName} (${selectedItems.length})` : fieldName;

  return (
    <DropdownMenu open={openDropdown} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          iconPosition="both"
          iconNameRight={openDropdown ? "ChevronUp" : "ChevronDown"}
          shape="pill"
          size="medium"
          text={displayFieldName}
          variant="secondary"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="relative h-[19rem] w-[18.8125rem] py-3">
        <div className="absolute right-0 top-0 mr-3">
          <RemoveFilterButton onClearFilters={handleClearFilters} />
        </div>
        <div className="mt-6">
          <MultiDropdown
            id={`${fieldId}-multidropdown`}
            options={filteredItems}
            value={selectedItems.map((item) => ({
              value: item,
              label: filteredItems.find((option) => option.value === item)?.label || item,
            }))}
            onChange={handleDropdownChange}
            placeholder={fieldName}
            ariaLabel={`Select ${fieldName}`}
          />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ListItemDropdown;
