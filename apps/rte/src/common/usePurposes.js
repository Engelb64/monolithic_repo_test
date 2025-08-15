import gql from "graphql-tag";
import { useApolloClient, useMutation } from "react-apollo";

import { GET_PURPOSES } from "../services/graphql/queries";

export const REMOVE_PURPOSE = gql`
  mutation removePurpose($listItemID: ID!, $userID: ID!, $fieldID: ID!) {
    removePurpose(listItemID: $listItemID, userID: $userID, fieldID: $fieldID) {
      ID
    }
  }
`;

const usePurposes = () => {
  const client = useApolloClient();

  const [removePurposeInESMutation, { loading: removingPurpose }] = useMutation(REMOVE_PURPOSE);

  const removePurposeInES = async (expenseFieldID, listItemID, userID) => {
    const cachedPurposes = client.readQuery({
      query: GET_PURPOSES,
      variables: {
        userID,
        returnObjects: true,
      },
    });

    if (cachedPurposes.expensePurposes.recentFields)
      cachedPurposes.expensePurposes.recentFields =
        cachedPurposes.expensePurposes.recentFields.filter((purpose) => purpose.ID !== listItemID);

    if (cachedPurposes.expensePurposes.suggestedFields)
      cachedPurposes.expensePurposes.suggestedFields =
        cachedPurposes.expensePurposes.suggestedFields.filter(
          (purpose) => purpose.ID !== listItemID,
        );

    client.writeQuery({
      query: GET_PURPOSES,
      variables: {
        userID,
        returnObjects: true,
      },
      data: {
        expensePurposes: cachedPurposes.expensePurposes,
      },
    });

    try {
      await removePurposeInESMutation({
        variables: {
          fieldID: expenseFieldID,
          listItemID,
          userID,
        },
      });
    } catch (error) {
      const gqlError = error?.graphQLErrors?.[0];
      // 404 response is received for attempt to remove purpose
      // user tried to remove purpose which doesn't already exist
      // not needed to track this kind of error
      if (gqlError && gqlError.errorType === "404") return;
      throw error;
    }
  };

  return {
    loading: removingPurpose,
    removePurpose: removePurposeInES,
  };
};

export default usePurposes;
