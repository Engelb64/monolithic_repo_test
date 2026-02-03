export type IPaginatedResponseMeta = {
  first: string | null;
  limit: number;
  next: string | null;
  offset: string | null;
  pages: number;
  previous: string | null;
  previousOffset: string | null;
  totalItems: number;
  // TODO: deprecate when Expense Hub is moved to elastic
  last?: string;
};
