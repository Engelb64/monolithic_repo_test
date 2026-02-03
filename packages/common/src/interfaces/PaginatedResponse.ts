import type { IPaginatedResponseMeta } from "./PaginatedResponseMeta";

export type IPaginatedResponse<Type> = {
  items: Type[];
  pagination: IPaginatedResponseMeta;
};
