import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useInView } from "react-intersection-observer";

import { Spin } from "@core/ui-legacy";

import usePersistentStorage from "../../common/usePersistentStorage";
import { ErrorContainer } from "../../components/ComponentError";
import { getRoles, getRolesQueryKey } from "../../services/rest/entitlements";
import PageControls from "./components/PageControls";
import PageHeader from "./components/PageHeader";
import RoleGrid from "./components/RoleGrid";
import RoleList from "./components/RoleList";
import { EntitlementsPageProvider } from "./context";
import type { ViewMode } from "./types";

const VIEW_MODE_STORAGE_KEY = "entitlements-view-mode";

const EntitlementsPage = () => {
  const [viewMode, setViewMode] = usePersistentStorage<ViewMode>(VIEW_MODE_STORAGE_KEY, "list");
  const [search, setSearch] = useState("");
  const { ref, inView } = useInView();

  const { isFetchingNextPage, hasNextPage, fetchNextPage, data, isInitialLoading, error, refetch } =
    useInfiniteQuery({
      queryKey: getRolesQueryKey(search),
      queryFn: ({ pageParam: offset }) =>
        getRoles({
          search,
          offset,
        }),
      getNextPageParam: (lastPage) => lastPage.pagination.offset,
    });

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && inView) {
      void fetchNextPage();
    }
  }, [fetchNextPage, hasNextPage, inView, isFetchingNextPage]);

  const roles = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data?.pages]);

  if (error) {
    return <ErrorContainer error={error} onRefresh={refetch} />;
  }

  return (
    <EntitlementsPageProvider>
      <div>
        <PageHeader />
        <PageControls
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onSearchQueryChange={setSearch}
        />
        <Spin spinning={isInitialLoading}>
          {viewMode === "list" ? <RoleList roles={roles} /> : <RoleGrid roles={roles} />}
          <div ref={ref} />
          {isFetchingNextPage && (
            <div className="flex justify-center py-4">
              <Spin spinning />
            </div>
          )}
        </Spin>
      </div>
    </EntitlementsPageProvider>
  );
};

export default EntitlementsPage;
