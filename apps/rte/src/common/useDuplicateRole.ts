import { useCallback } from "react";
import { useHistory } from "react-router-dom";

import type { Role } from "@core/entitlements-sdk";

import type { RolePageLocationState } from "../features/EntitlementsRolePage/types";
import * as Routes from "../utils/routes";

export const useDuplicateRole = (role?: Role) => {
  const history = useHistory<RolePageLocationState>();

  return useCallback(() => {
    history.push(
      Routes.ENTITLEMENTS_ROLE_CREATE,
      role
        ? {
            source: "duplication",
            role,
          }
        : undefined,
    );
  }, [history, role]);
};
