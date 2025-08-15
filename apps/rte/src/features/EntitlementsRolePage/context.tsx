import { createContext, useContext, useRef, type PropsWithChildren } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useParams } from "react-router-dom";
import { useStoreWithEqualityFn } from "zustand/traditional";

import { Spin } from "@core/ui-legacy";

import { ErrorContainer } from "../../components/ComponentError";
import { getRole, getRoleQueryKey } from "../../services/rest/entitlements";
import { createRolePageStore, type RolePageStore } from "./store";
import type { RolePageLocationState, RolePageState, RouteParams } from "./types";

const RolePageContext = createContext<RolePageStore | null>(null);

export const RolePageProvider = ({ children }: PropsWithChildren<unknown>) => {
  const location = useLocation<RolePageLocationState | undefined>();
  const params = useParams<RouteParams>();

  const storeRef = useRef<RolePageStore>();
  if (!storeRef.current) {
    storeRef.current = createRolePageStore({ location, params });
  }

  const { isInitialLoading, error, refetch } = useQuery({
    queryKey: params.id ? getRoleQueryKey(params.id) : undefined,
    queryFn: async () => {
      if (!params.id) {
        return undefined;
      }

      const role = await getRole(params.id);

      storeRef.current?.getState().setOriginalRole(role);

      return role;
    },
    enabled: Boolean(storeRef.current) && Boolean(params.id) && !location.state,
  });

  if (error) {
    return <ErrorContainer error={error} onRefresh={refetch} />;
  }

  if (isInitialLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spin spinning />
      </div>
    );
  }

  return <RolePageContext.Provider value={storeRef.current}>{children}</RolePageContext.Provider>;
};

export const useRolePageStore = () => {
  const store = useContext(RolePageContext);
  if (!store) {
    throw new Error("Missing RolePageContext.Provider in component tree");
  }

  return store;
};

export function useRolePageContext<T>(
  selector: (state: RolePageState) => T,
  equalityFn?: (left: T, right: T) => boolean,
): T {
  const store = useRolePageStore();

  return useStoreWithEqualityFn(store, selector, equalityFn);
}
