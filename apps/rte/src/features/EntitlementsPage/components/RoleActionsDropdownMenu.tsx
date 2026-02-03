import type React from "react";
import { useCallback, useState } from "react";

import { Permissions, RoleCode } from "@core/access-checker";
import type { Role } from "@core/entitlements-sdk";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@core/ui";

import EllipsisImage from "../../../assets/imgs/ellipsis_bg_gray.svg?react";
import { useDuplicateRole } from "../../../common/useDuplicateRole";
import { useIsUserEntitledTo } from "../../../utils/entitlements";
import { useDeleteRole } from "../context";
import { useGoToDetailsPage } from "../hooks";

type RoleActionsDropdownMenuProps = {
  role: Role;
};

const RoleActionsDropdownMenu = ({ role }: RoleActionsDropdownMenuProps) => {
  const [open, setOpen] = useState(false);
  const duplicateRole = useDuplicateRole(role);
  const deleteRole = useDeleteRole();
  const goToDetailsPage = useGoToDetailsPage(role);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.entitlements.admin],
  });

  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (hasAdminAccess) {
        setOpen(newOpen);
      }
    },
    [hasAdminAccess],
  );

  const handleDetailsClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();

      goToDetailsPage();
    },
    [goToDetailsPage],
  );

  const handleDuplicateClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();

      duplicateRole();
    },
    [duplicateRole],
  );

  const handleDeleteClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();

      deleteRole(role);
    },
    [deleteRole, role],
  );

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <div className="cursor-pointer text-center" aria-label="More options">
          <EllipsisImage className={hasAdminAccess ? "" : "opacity-30"} />
        </div>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="p-3">
        <DropdownMenuItem className="cursor-pointer p-2 text-base" onClick={handleDetailsClick}>
          {role.ID === (RoleCode.FM as string) ? "View" : "Edit"} role
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer p-2 text-base" onClick={handleDuplicateClick}>
          Duplicate role
        </DropdownMenuItem>
        {role.ID !== (RoleCode.FM as string) && (
          <DropdownMenuItem
            className="cursor-pointer p-2 text-base text-[#AF2712]"
            onClick={handleDeleteClick}
          >
            Delete role
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default RoleActionsDropdownMenu;
