import gql from "graphql-tag";

import { COST_CENTER_FRAGMENT } from "../../services/graphql/fragments";

export const GET_COST_CENTERS = gql`
  query costCenters {
    costCenters(archived: false) {
      ...CostCenterFragment
    }
  }
  ${COST_CENTER_FRAGMENT}
`;
