import { useQuery } from "@tanstack/react-query";

import { useFlag } from "@core/feature-flags/clients";

import type { UserType } from "../../../common/types";
import { searchRoles } from "./api";
import { getSearchRolesQueryKey } from "./keys";

export const useUserRolesQuery = (user?: UserType) => {
  const useEntitlements = useFlag("release-entitlements") ?? false;

  return useQuery({
    queryKey: user ? getSearchRolesQueryKey(user.roles) : undefined,
    queryFn: () => (user ? searchRoles({ roleIDs: user.roles }) : undefined),
    enabled: useEntitlements && Boolean(user),
    refetchOnWindowFocus: false,
  });
};
