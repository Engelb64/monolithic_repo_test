import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button, Popover, PopoverContent, PopoverTrigger } from "@core/ui";

import threeDotsIcon from "../../../assets/imgs/threeDotsIcon.svg";
import { deleteView } from "../../../services/rest/views/api";
import { DeleteViewModal } from "../modals/DeleteViewModal";
import { LabelViewModal } from "../modals/LabelViewModal";
import { handleSuccess, mapSelectedFilters, useUpdateViewMutation } from "../utils";
import type { ViewData } from "./ViewsDropdown";

type PopoverMenuProps = {
  viewData: ViewData;
  viewId: string;
  viewName: string;
};

const PopoverMenu = ({ viewName, viewId, viewData }: PopoverMenuProps) => {
  const { startDate, endDate, selectedFilters, orgId, userId } = viewData;

  const [isRenameModalOpen, setRenameModalOpen] = useState(false);
  const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
  const [newViewName, setNewViewName] = useState(viewName);

  const queryClient = useQueryClient();

  const deleteViewMutation = useMutation({
    mutationFn: deleteView,
    onSuccess: async () =>
      handleSuccess({
        queryClient,
        successMessage: `"${viewName}" has been deleted.`,
        errorMessage: "Failed to delete view",
        orgId,
        userId,
      }),
  });

  const updateViewMutation = useUpdateViewMutation({
    queryClient,
    successMessage: `View renamed to "${newViewName}" successfully.`,
    errorMessage: "Failed to rename view",
    orgId,
    userId,
  });

  const handleRename = () => setRenameModalOpen(true);
  const handleDelete = () => setDeleteModalOpen(true);
  const closeRenameModal = () => setRenameModalOpen(false);
  const closeDeleteModal = () => setDeleteModalOpen(false);

  const onSave = useCallback(async () => {
    const updatedView = {
      ID: viewId,
      name: newViewName,
      startDate,
      endDate,
      filters: mapSelectedFilters(selectedFilters),
    };
    try {
      await updateViewMutation.mutateAsync({ idView: viewId, view: updatedView });
      closeRenameModal();
    } catch {
      toast.error("Failed to rename view");
    }
  }, [viewId, newViewName, startDate, endDate, selectedFilters, updateViewMutation]);

  const onDelete = useCallback(() => {
    deleteViewMutation.mutate(viewId);
    closeDeleteModal();
  }, [deleteViewMutation, viewId]);

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button
            className="flex size-6 cursor-pointer items-center justify-center border-none bg-transparent"
            aria-label="More options"
          >
            <img src={threeDotsIcon} alt="More options" width="16" height="4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="absolute bottom-full mb-8 w-44 rounded-md border border-slate-200 bg-white p-4 shadow-md ">
          <div className="flex flex-col">
            <Button
              variant="ghost"
              text="Rename view"
              iconName="Pencil"
              iconPosition="left"
              onClick={handleRename}
              className="inline-flex  items-center gap-2 border-none bg-transparent p-2 text-text-500"
            />
            <Button
              variant="destructive"
              text="Delete view"
              iconName="Trash2"
              iconPosition="left"
              onClick={handleDelete}
              className="inline-flex  items-center gap-2 border-none bg-transparent p-2 text-danger-600"
            />
          </div>
        </PopoverContent>
      </Popover>
      <LabelViewModal
        open={isRenameModalOpen}
        closeModal={closeRenameModal}
        onSave={onSave}
        viewName={viewName}
        setNewViewName={setNewViewName}
      />
      <DeleteViewModal
        open={isDeleteModalOpen}
        closeModal={closeDeleteModal}
        onDelete={onDelete}
        viewName={viewName}
      />
    </>
  );
};

export default PopoverMenu;
