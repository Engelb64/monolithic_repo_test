import { useCallback } from "react";

import { Button, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";

import { useDuplicateRole } from "../../../common/useDuplicateRole";
import { useCreateRoleMutation } from "../../../services/rest/entitlements";
import { ROLE_PAGE_MODES } from "../constants";
import { useRolePageContext, useRolePageStore } from "../context";
import {
  useGoBack,
  useIsMutatingRole,
  useIsPageDisabled,
  useIsUpsertingRole,
  usePageHasErrors,
} from "../hooks";
import { buildConstraintsInput, flattenPermissions } from "../utils";

const PageActions = () => {
  const pageMode = useRolePageContext((state) => state.mode);
  const originalRole = useRolePageContext((state) => state.original);
  const duplicateRole = useDuplicateRole(originalRole);
  const deleteRole = useRolePageContext((state) => state.deleteRole);
  const discardChanges = useRolePageContext((state) => state.discardChanges);
  const reviewChanges = useRolePageContext((state) => state.reviewChanges);
  const createRole = useCreateRoleMutation();
  const hasErrors = usePageHasErrors();
  const store = useRolePageStore();
  const goBack = useGoBack();
  const isPageDisabled = useIsPageDisabled();
  const isMutating = useIsMutatingRole();
  const isUpserting = useIsUpsertingRole();

  const handleSaveClick = useCallback(async () => {
    if (hasErrors) {
      return;
    }

    if (pageMode === ROLE_PAGE_MODES.CREATE) {
      const pageState = store.getState();

      await createRole.mutateAsync({
        originalRole,
        data: {
          name: pageState.current.name,
          permissions: flattenPermissions(pageState.current.roleWizard),
          constraints: buildConstraintsInput(pageState.current.roleWizard),
        },
      });

      goBack();

      return;
    }

    if (pageMode === ROLE_PAGE_MODES.EDIT) {
      reviewChanges();
    }
  }, [createRole, goBack, hasErrors, originalRole, pageMode, reviewChanges, store]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="z-10 flex w-auto items-center gap-2 [&>*]:min-w-fit">
        {pageMode === ROLE_PAGE_MODES.EDIT && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                iconPosition="only"
                shape="pill"
                iconName="Trash2"
                variant="destructive"
                size="large"
                onClick={deleteRole}
                disabled={isPageDisabled || isMutating}
              />
            </TooltipTrigger>
            <TooltipContent
              align="start"
              side="bottom"
              sideOffset={10}
              className="bg-neutrals-300 text-md text-text-500 shadow-card"
            >
              Delete
            </TooltipContent>
          </Tooltip>
        )}
        {pageMode !== ROLE_PAGE_MODES.CREATE && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                iconPosition="only"
                shape="pill"
                iconName="Files"
                variant="secondary"
                size="large"
                onClick={duplicateRole}
                disabled={isPageDisabled || isMutating}
              />
            </TooltipTrigger>
            <TooltipContent
              align="start"
              side="bottom"
              sideOffset={10}
              className="bg-neutrals-300 text-md text-text-500 shadow-card"
            >
              Duplicate
            </TooltipContent>
          </Tooltip>
        )}
        {pageMode !== ROLE_PAGE_MODES.VIEW && (
          <Button
            text="Cancel"
            size="large"
            variant="secondary"
            onClick={discardChanges}
            disabled={isPageDisabled || isMutating}
          />
        )}
        {pageMode !== ROLE_PAGE_MODES.VIEW && (
          <Button
            text="Save"
            size="large"
            onClick={handleSaveClick}
            isLoading={isUpserting}
            disabled={isPageDisabled || isMutating}
          />
        )}
      </div>
    </TooltipProvider>
  );
};

export default PageActions;
