import gql from "graphql-tag";
import { isEmpty } from "lodash";
import { useMutation } from "react-apollo";

export const RUN_ACTION = gql`
  mutation runAction($actionID: ID!, $input: AWSJSON) {
    runAction(actionID: $actionID, input: $input) {
      actionID
      result
    }
  }
`;

const useRunAction = (params = null) => {
  const [runAction, { loading }] = useMutation(RUN_ACTION, isEmpty(params) ? null : params);
  return {
    runAction,
    loading,
  };
};

export default useRunAction;
