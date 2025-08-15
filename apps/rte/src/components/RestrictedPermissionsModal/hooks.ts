import { useCallback, useContext } from "react";
import { shallowEqual } from "fast-equals";

import { ConstrainablePermissionGroups } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import { useStore } from "./store";
import type { BaseEntity, CheckRestrictionsArgs } from "./types";

export const useCheckRestrictions = <T extends BaseEntity>() => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const checkRestrictions = useStore(
    (state) => state.checkRestrictions as unknown as (args: CheckRestrictionsArgs<T>) => void,
  );

  const useEntitlements = useFlag("release-entitlements") ?? false;

  return useCallback(
    (args: Omit<CheckRestrictionsArgs<T>, "authUser">) => {
      checkRestrictions({
        ...args,
        bypass: args.bypass || !useEntitlements,
        authUser,
      });
    },
    [authUser, checkRestrictions, useEntitlements],
  );
};

export const useEntityTypeText = () =>
  useStore((state) => {
    const { permissionGroup } = state;

    switch (permissionGroup) {
      case ConstrainablePermissionGroups.expenses:
        return {
          plural: "expenses",
          singular: "expense",
        };
      case ConstrainablePermissionGroups.cards:
        return {
          plural: "cards",
          singular: "card",
        };
      case ConstrainablePermissionGroups.users:
        return {
          plural: "users",
          singular: "user",
        };
      default:
        return {
          plural: "entities",
          singular: "entity",
        };
    }
  }, shallowEqual);
