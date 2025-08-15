import { z } from "zod";

import {
  PaginatedRolesResponseSchema,
  ROLE_CREATED_FROM_ID_HEADER,
  RoleSchema,
  type PaginatedRolesResponse,
  type Role,
  type SearchRolesRequest,
  type UpsertRoleRequest,
} from "@core/entitlements-sdk";

import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, getJson, handleError, handleZodError } from "../utils";
import { ErrorSchema } from "./schemas";
import type { CreateRoleRequest, UpdateRoleRequest } from "./types";

const getEntitlementsUrl = (resource?: string) =>
  getUriWithCorsProxy(`${API_URL}/entitlements/v3.0/${resource ?? ""}`);

const handleNotOk = async (response: Response) => {
  if (response.ok) {
    return;
  }

  const errorJson: unknown = await response.json();
  const result = ErrorSchema.safeParse(errorJson);
  if (!result.success) {
    handleZodError(result.error);

    return;
  }

  throw new Error(
    Array.isArray(result.data.message) ? result.data.message.join(", ") : result.data.message,
  );
};

export const searchRoles = async (request: SearchRolesRequest): Promise<Role[]> => {
  try {
    const response = await fetchWithToken(
      getEntitlementsUrl(`roles/search`),
      defaultRequest("POST", request),
    );

    const body = await getJson(response);

    return z.array(RoleSchema).parse(body);
  } catch (error) {
    return handleError(error);
  }
};

export const getRole = async (roleID: string): Promise<Role> => {
  try {
    const response = await fetchWithToken(
      getEntitlementsUrl(`roles/${roleID}`),
      defaultRequest("GET"),
    );

    const body = await getJson(response);

    return RoleSchema.parse(body);
  } catch (error) {
    return handleError(error);
  }
};

export const getRoles = async ({
  offset,
  search,
}: {
  offset?: string;
  search?: string;
}): Promise<PaginatedRolesResponse> => {
  try {
    const response = await fetchWithToken(
      getEntitlementsUrl(`roles?offset=${offset ?? ""}&query=${search ?? ""}`),
      defaultRequest("GET"),
    );

    const body = await getJson(response);

    return PaginatedRolesResponseSchema.parse(body);
  } catch (error) {
    return handleError(error);
  }
};

export const createRole = async (request: CreateRoleRequest): Promise<void> => {
  const response = await fetchWithToken(
    getEntitlementsUrl("roles"),
    defaultRequest("POST", request.data, {
      [ROLE_CREATED_FROM_ID_HEADER]: request.originalRole?.ID,
    }),
  );

  await handleNotOk(response);
};

export const updateRole = async (request: UpdateRoleRequest): Promise<void> => {
  const response = await fetchWithToken(
    getEntitlementsUrl(`roles/${request.ID}`),
    defaultRequest("PUT", request.data),
  );

  await handleNotOk(response);
};

export const deleteRole = async (roleID: string): Promise<void> => {
  const response = await fetchWithToken(
    getEntitlementsUrl(`roles/${roleID}`),
    defaultRequest("DELETE"),
  );

  await handleNotOk(response);
};
