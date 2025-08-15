import { useQuery } from "react-apollo";

import {
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USER_DWOLLA_CUSTOMER_INFO,
} from "../services/graphql/queries";

const useDwollaInfo = (orgID, userID, isEnabled = true) => {
  const { data: orgDwollaData, loading: orgDwollaLoading } = useQuery(
    GET_ORG_DWOLLA_CUSTOMER_INFO,
    {
      variables: {
        orgID,
      },
      fetchPolicy: "network-only",
      skip: !isEnabled,
    },
  );
  const { data: userDwollaData, loading: userDwollaLoading } = useQuery(
    GET_USER_DWOLLA_CUSTOMER_INFO,
    {
      variables: {
        userID,
      },
      fetchPolicy: "network-only",
      skip: !isEnabled,
    },
  );

  if (!isEnabled) {
    return {
      dwollaInfoLoading: undefined,
      userHasNoVerifiedBankAccount: undefined,
    };
  }

  const { userDwollaCustomerInfo } = userDwollaData || {};
  const { orgDwollaCustomerInfo } = orgDwollaData || {};

  return {
    dwollaInfoLoading: orgDwollaLoading || userDwollaLoading,
    orgDwollaCustomerInfo,
    userDwollaCustomerInfo,
    userHasNoVerifiedBankAccount:
      orgDwollaCustomerInfo?.isDirectReimbursable &&
      (userDwollaCustomerInfo?.fundingSources == null ||
        userDwollaCustomerInfo?.fundingSources?.length === 0),
  };
};

export default useDwollaInfo;
