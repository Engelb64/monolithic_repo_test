import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { Role } from "@core/entitlements-sdk";

import { showErrorToast, showSuccessToast } from "../../../components/Toast";
import { createRole, deleteRole, updateRole } from "./api";
import {
  getCreateRoleMutationKey,
  getDeleteRoleMutationKey,
  getRolesBaseQueryKey,
  getUpdateRoleMutationKey,
} from "./keys";
import type { CreateRoleRequest, UpdateRoleRequest } from "./types";

export const useCreateRoleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateRoleRequest) => createRole(request),
    onSuccess: async () => {
      showSuccessToast("New role created");

      await queryClient.resetQueries({ queryKey: getRolesBaseQueryKey() });
    },
    onError: (error?: { message?: string }) => {
      showErrorToast("An error occurred while creating the role", error?.message);
    },
    mutationKey: getCreateRoleMutationKey(),
  });
};

export const useUpdateRoleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: UpdateRoleRequest) => updateRole(request),
    onSuccess: async () => {
      showSuccessToast("Role has been saved");

      await queryClient.resetQueries({ queryKey: getRolesBaseQueryKey() });
    },
    onError: (error?: { message?: string }) => {
      showErrorToast("An error occurred while saving the role", error?.message);
    },
    mutationKey: getUpdateRoleMutationKey(),
  });
};

export const useDeleteRoleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (role: Role) => {
      await deleteRole(role.ID);

      return role;
    },
    onSuccess: async (role) => {
      let message = "Role deleted";
      if (role.userCount > 0) {
        message += ` and ${role.userCount} users updated`;
      }

      showSuccessToast(message);

      await queryClient.resetQueries({ queryKey: getRolesBaseQueryKey() });
    },
    onError: (error?: { message?: string }) => {
      showErrorToast("An error occurred while deleting the role", error?.message);
    },
    mutationKey: getDeleteRoleMutationKey(),
  });
};
