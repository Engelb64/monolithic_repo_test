import gql from "graphql-tag";

import { PAGINATION_FRAGMENT } from "../../services/graphql/fragments";

export const SEARCH_USERS = gql`
  query searchUsers($prefix: String, $offset: String) {
    users(prefix: $prefix, archived: false, limit: 25, offset: $offset) {
      items {
        ID
        fullName
      }
      pagination {
        ...PaginationFragment
      }
    }
  }
  ${PAGINATION_FRAGMENT}
`;
