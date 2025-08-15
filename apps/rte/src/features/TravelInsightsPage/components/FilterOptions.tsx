import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { toast } from "sonner";

import { DatePickerWithRange, type DateRange } from "@core/ui";

import type { Field } from "../../../services/rest/forms/forms";
import { addView } from "../../../services/rest/views/api";
import type { View } from "../../../services/rest/views/views";
import type { IAuthUser } from "../../UserInfoPage/types";
import { LabelViewModal } from "../modals/LabelViewModal";
import {
  compareFilters,
  findMatchingDateRange,
  getDateRanges,
  handleSuccess,
  mapFilters,
  mapSelectedFilters,
  useUpdateViewMutation,
} from "../utils";
import ActionButtons from "./ActionButtons";
import AddFilterDropdown from "./AddFilterDropdown";
import ListItemDropdown from "./ListItemDropdown";
import ViewDropdown from "./ViewsDropdown";

export type SelectedFilter = Field & { selectedValues: string[] };

type FilterOptionsProps = {
  defaultView: string;
  endDate: string;
  fields: Field[];
  onDateRangeSelect: (range?: DateRange) => void;
  orgId: string;
  selectedFilters: SelectedFilter[];
  setDefaultView: (view: string) => void;
  setEndDate: (date: string) => void;
  setFilterParameters: (filters: SelectedFilter[]) => void;
  setStartDate: (date: string) => void;
  startDate: string;
  userId: string;
  views: View[];
  insightsViewerOf?: IAuthUser["insightsViewerOf"];
};

const FilterOptions = ({
  fields,
  views,
  defaultView,
  setDefaultView,
  onDateRangeSelect,
  orgId,
  userId,
  startDate,
  endDate,
  setFilterParameters,
  selectedFilters,
  setStartDate,
  setEndDate,
  insightsViewerOf,
}: FilterOptionsProps) => {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [isMutationSuccess, setIsMutationSuccess] = useState(false);
  const [isViewChanged, setIsViewChanged] = useState(false);
  const [isViewSelected, setIsViewSelected] = useState(false);
  const [defaultSelectedOption, setDefaultSelectedOption] = useState("Last 12 months");
  const [dateRangeChanged, setDateRangeChanged] = useState(false);

  const currentView = useMemo(
    () => views.find((view) => view.name === defaultView),
    [views, defaultView],
  );

  const isDefaultView = useMemo(() => defaultView === "Default view", [defaultView]);

  useEffect(() => {
    setFilterParameters(selectedFilters);
  }, [selectedFilters, setFilterParameters]);

  useEffect(() => {
    if (currentView) {
      setIsViewChanged(compareFilters(currentView.filters, selectedFilters));
      setStartDate(currentView.startDate);
      setEndDate(currentView.endDate);
    }
  }, [currentView, defaultView, selectedFilters, setEndDate, setStartDate, views]);

  const queryClient = useQueryClient();

  const addViewMutation = useMutation({
    mutationFn: addView,
    onSuccess: async () => {
      await handleSuccess({
        queryClient,
        successMessage: `"${newViewName}" saved successfully.`,
        errorMessage: "Failed to update view list.",
        orgId,
        userId,
      });
      setIsMutationSuccess(true);
      setDefaultView(currentView?.name ?? defaultView);
    },
  });

  const updateViewMutation = useUpdateViewMutation({
    queryClient,
    successMessage: `Changes to "${defaultView}" saved successfully.`,
    errorMessage: "Failed to update view",
    orgId,
    userId,
  });

  const handleSave = useCallback(async () => {
    if (currentView) {
      const updatedView = {
        ID: currentView.ID,
        name: currentView.name,
        startDate,
        endDate,
        filters: mapSelectedFilters(selectedFilters),
      };
      try {
        await updateViewMutation.mutateAsync({ idView: currentView.ID, view: updatedView });
      } catch {
        toast.error("Failed to update view");
      }
    }
    setIsMutationSuccess(true);
    setDefaultView(currentView?.name ?? defaultView);
    setDateRangeChanged(false);
  }, [
    currentView,
    setDefaultView,
    defaultView,
    startDate,
    endDate,
    selectedFilters,
    updateViewMutation,
  ]);

  const handleAddFilter = useCallback(
    (field: Field) => {
      if (!selectedFilters.some((selectedFilter) => selectedFilter.ID === field.ID)) {
        const newFilters = [...selectedFilters, { ...field, selectedValues: [] }];
        setOpenDropdown(field.ID);
        setFilterParameters(newFilters);
        setIsMutationSuccess(false);
        setIsViewChanged(true);
      }
    },
    [selectedFilters, setFilterParameters],
  );

  const handleResetFilters = useCallback(() => {
    if (currentView) {
      const mappedFilters = mapFilters(currentView.filters);
      setFilterParameters(mappedFilters as SelectedFilter[]);
      setStartDate(currentView.startDate);
      setEndDate(currentView.endDate);
      setDefaultSelectedOption(findMatchingDateRange(currentView.startDate, currentView.endDate));
    }
    setOpenDropdown(null);
    setIsMutationSuccess(false);
    setIsViewChanged(false);
    setDateRangeChanged(false);
  }, [currentView, setEndDate, setFilterParameters, setStartDate]);

  const handleSaveNewClick = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleModalSave = useCallback(
    async (viewName: string) => {
      const newView = {
        ID: "",
        name: viewName,
        startDate,
        endDate,
        filters: mapSelectedFilters(selectedFilters),
      };
      await addViewMutation.mutateAsync(newView);
      setDefaultView(viewName);
      setIsModalOpen(false);
      setDateRangeChanged(false);
    },
    [addViewMutation, endDate, selectedFilters, setDefaultView, startDate],
  );

  const handleModalClose = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const handleSelectItem = useCallback(
    (fieldId: string, selectedItems: string[]) => {
      const newFilters = selectedFilters.map((filter) =>
        filter.ID === fieldId ? { ...filter, selectedValues: selectedItems } : filter,
      );
      setFilterParameters(newFilters);
      setIsMutationSuccess(false);
      setIsViewChanged(true);
    },
    [selectedFilters, setFilterParameters],
  );

  const handleRemoveFilter = useCallback(
    (fieldId: string) => {
      const newFilters = selectedFilters.filter((filter) => filter.ID !== fieldId);
      setFilterParameters(newFilters);
      setIsMutationSuccess(false);
      setIsViewChanged(true);
    },
    [selectedFilters, setFilterParameters],
  );

  const handleViewSelect = useCallback(
    (view: View) => {
      const mappedFilters = mapFilters(view.filters);
      setFilterParameters(mappedFilters as SelectedFilter[]);
      setStartDate(view.startDate);
      setEndDate(view.endDate);
      const matchingOption = findMatchingDateRange(view.startDate, view.endDate);
      setDefaultSelectedOption(matchingOption);
      setIsViewChanged(true);
      setIsViewSelected(true);
      setDateRangeChanged(false);
    },
    [setEndDate, setFilterParameters, setStartDate],
  );
  const handleDateRangeSelect = useCallback(
    (range?: DateRange) => {
      if (range) {
        const newStartDate = dayjs(range.from).startOf("day").format("YYYY-MM-DD");
        const newEndDate = dayjs(range.to).endOf("day").format("YYYY-MM-DD");
        const isDateRangeDifferent = newStartDate !== startDate || newEndDate !== endDate;
        if (isDateRangeDifferent) {
          setStartDate(newStartDate);
          setEndDate(newEndDate);
          setDateRangeChanged(true);
        } else {
          setDateRangeChanged(false);
        }
        onDateRangeSelect(range);
      }
    },
    [setStartDate, setEndDate, onDateRangeSelect, startDate, endDate],
  );

  const dateRangeOptions = useMemo(() => getDateRanges(), []);

  return (
    <div className="flex w-full items-start justify-between gap-4">
      <div className="my-1 flex flex-wrap items-center gap-2">
        <ViewDropdown
          views={views}
          defaultView={defaultView}
          setDefaultView={setDefaultView}
          viewData={{ startDate, endDate, selectedFilters, orgId, userId }}
          setFilterParameters={setFilterParameters}
          onViewSelect={handleViewSelect}
        />
        <DatePickerWithRange
          dateRangeOptions={dateRangeOptions}
          defaultSelectedOption={defaultSelectedOption}
          onChange={handleDateRangeSelect}
          startDate={currentView?.startDate}
          endDate={currentView?.endDate}
        />
        {selectedFilters.map((filter) => (
          <ListItemDropdown
            key={filter.ID}
            orgId={orgId}
            property={filter.property}
            userId={userId}
            insightsViewerOf={insightsViewerOf}
            fieldId={filter.ID}
            fieldName={filter.name}
            selectedItems={filter.selectedValues}
            onSelectItem={(selectedItems) => handleSelectItem(filter.ID, selectedItems)}
            openDropdown={openDropdown === filter.ID}
            setOpenDropdown={setOpenDropdown}
            onRemoveFilter={handleRemoveFilter}
            setFilterParameters={setFilterParameters}
          />
        ))}
        <AddFilterDropdown
          fields={fields}
          onAddFilter={handleAddFilter}
          selectedFilters={selectedFilters}
        />
      </div>
      <ActionButtons
        isDefaultView={isDefaultView}
        defaultViewDidChange={selectedFilters.length > 0 && !isMutationSuccess}
        customViewDidChange={(isViewChanged && isViewSelected) || dateRangeChanged}
        dateRangeChanged={dateRangeChanged}
        handleResetFilters={handleResetFilters}
        handleSaveNewClick={handleSaveNewClick}
        handleSave={handleSave}
      />
      <LabelViewModal
        open={isModalOpen}
        closeModal={handleModalClose}
        onSave={handleModalSave}
        viewName={newViewName}
        setNewViewName={setNewViewName}
      />
    </div>
  );
};

export default FilterOptions;
