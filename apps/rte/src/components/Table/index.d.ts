import type { FC } from "react";
import type {
  ColumnProps as AntdColumnProps,
  PaginationConfig as AntdPaginationConfig,
  TableProps as AntdTableProps,
} from "antd/lib/table/interface";

export type SortOption = {
  direction: "asc" | "desc";
  fieldId: string;
  name: string;
};

export type ColumnProps<T> = Omit<AntdColumnProps<T>, "sortOrder"> & {
  sortOrder?: AntdColumnProps<T>["sortOrder"] | SortOption[] | boolean;
};

export type GraphQLPagination = {
  limit: number;
  pages: number;
  totalItems: number;
  first?: string;
  last?: string;
  next?: string;
  offset?: string;
  previous?: string;
  previousOffset?: string;
};

export type Pagination = Partial<GraphQLPagination> &
  Partial<
    Pick<
      AntdPaginationConfig,
      | "current"
      | "position"
      | "pageSize"
      | "pageSizeOptions"
      | "showSizeChanger"
      | "onShowSizeChange"
      | "hideOnSinglePage"
    >
  >;

export type PageChangedParams = {
  currentOffset: string;
  currentPageNumber: number;
};

export type PaginationParams = {
  limit?: AntdPaginationConfig["defaultPageSize"];
  onPageChanged?: (params: PageChangedParams) => void;
  pagination?: Pagination;
  position?: AntdPaginationConfig["position"];
  showTotal?: AntdPaginationConfig["showTotal"];
  totalItems?: AntdPaginationConfig["total"];
};

export type EmptyStateParams = {
  description: string;
};

export type TableProps<T> = Omit<
  AntdTableProps<T>,
  "columns" | "pagination" | "emptyStateParams"
> & {
  columns: ColumnProps<T>[];
  id: string;
  emptyStateParams?: EmptyStateParams;
  paginationParams?: PaginationParams;
};

declare const Table: FC<TableProps<T>>;

export default Table;
