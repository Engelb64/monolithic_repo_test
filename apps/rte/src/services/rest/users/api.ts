import { ConstrainablePermissionGroups } from "@core/access-checker";

import { API_URL, fetchWithToken, getUriWithCorsProxy, queryConstructor } from "../api";
import { defaultRequest, getJson, handleError } from "../utils";
import { usersPaginatedResponseSchema, type User } from "./users";

const getUsersServiceUrl = (resource?: string) =>
  getUriWithCorsProxy(`${API_URL}/users/v3.0/${resource}`);

export const getUsers = async (): Promise<User[]> => {
  try {
    const queryParams = queryConstructor({
      limit: -1,
      archived: false,
      applyconstraints: ConstrainablePermissionGroups.cards,
    });

    const response: Response = await fetchWithToken(
      getUsersServiceUrl(`simplelist${queryParams}`),
      defaultRequest("GET"),
    );

    const res = await getJson(response);
    const parsed = usersPaginatedResponseSchema.parse(res);

    return parsed.items;
  } catch (error) {
    return handleError(error);
  }
};

export const getUsersQueryKey = ({ orgId, userId }: { orgId?: string; userId?: string }) => {
  return ["users", orgId, userId];
};
