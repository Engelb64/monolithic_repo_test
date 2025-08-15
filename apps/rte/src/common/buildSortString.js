export function buildSortString(sortField, sortDirection) {
  return !sortField || !sortDirection ? null : `${sortField}|${sortDirection}`;
}
