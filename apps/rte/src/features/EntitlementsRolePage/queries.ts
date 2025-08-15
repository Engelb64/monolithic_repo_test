import gql from "graphql-tag";

export const SEARCH_COST_CENTERS = gql`
  query searchCostCenters($search: String, $offset: String) {
    searchCostCenters(
      archived: true
      pagination: true
      searchString: $search
      offset: $offset
      limit: 25
    ) {
      items {
        ID
        name
        archived
      }
      pagination {
        next
        previousOffset
        offset
        pages
        totalItems
      }
    }
  }
`;
