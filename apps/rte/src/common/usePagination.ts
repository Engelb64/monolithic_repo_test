import { useCallback } from "react";

import type { GraphQLPagination, PageChangedParams } from "../components/Table";
import usePersistentCache from "./usePersistentCache";

type Pagination = {
  currentOffset: string | undefined;
  page: number;
  pageSize: number;
};

type UsePaginationProps = {
  cacheName: string;
  pageSize: number;
  pageSizeOptions?: string[];
  setSelectedItems?: (items: []) => void;
};

const usePagination = ({
  pageSize,
  pageSizeOptions,
  cacheName,
  setSelectedItems,
}: UsePaginationProps) => {
  const [pagination, setPagination] = usePersistentCache<Pagination>(cacheName, {
    page: 1,
    pageSize,
    currentOffset: undefined,
  });

  const navigateForward = useCallback(
    ({ offset: nextOffset, pages: maxPage = 1 }: GraphQLPagination) => {
      setPagination((prevPagination) => {
        const nextPage = prevPagination.page + 1;

        return {
          ...prevPagination,
          currentOffset: nextOffset,
          page: nextPage > maxPage ? maxPage : nextPage,
        };
      });
    },
    [setPagination],
  );

  const navigateBackward = useCallback(
    ({ previousOffset }: GraphQLPagination) => {
      setPagination((prevPagination) => {
        const previousPage = prevPagination.page - 1;

        return {
          ...prevPagination,
          currentOffset: previousOffset,
          page: previousPage < 1 ? 1 : previousPage,
        };
      });
    },
    [setPagination],
  );

  const handlePageChange = useCallback(
    (graphQLPagination?: GraphQLPagination) =>
      ({ currentPageNumber: newPage }: PageChangedParams) => {
        const safePagination = graphQLPagination ?? ({ pages: 1 } as GraphQLPagination);

        if (newPage > pagination.page) {
          navigateForward(safePagination);
        } else {
          navigateBackward(safePagination);
        }
      },
    [navigateBackward, navigateForward, pagination.page],
  );

  const resetPage = useCallback(() => {
    setPagination((prevPagination) => ({
      ...prevPagination,
      page: 1,
      currentOffset: undefined,
    }));
  }, [setPagination]);

  const handlePageSizeChange = useCallback(
    (_, size: number) => {
      setPagination({
        page: 1,
        currentOffset: undefined,
        pageSize: pageSizeOptions?.includes(`${size}`) ? size : pageSize,
      });
      if (setSelectedItems) setSelectedItems([]);
    },
    [pageSizeOptions, setPagination, pageSize, setSelectedItems],
  );

  return {
    page: pagination.page,
    pageSize: pagination.pageSize,
    currentOffset: pagination.currentOffset,
    handlePageChange,
    handlePageSizeChange,
    resetPage,
  };
};

export default usePagination;
