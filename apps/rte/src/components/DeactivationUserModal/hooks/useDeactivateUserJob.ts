import { useMutation } from "react-apollo";

import { DEACTIVATE_USER } from "../../../services/graphql/mutations";
import { GET_USER_FULLNAMES } from "../../../services/graphql/queries";
import API from "../../../services/rest/api";

const useDeactivateUserJob = (userID: string) => {
  const [deactivateUser] = useMutation(DEACTIVATE_USER, {
    variables: { id: userID },
    update: (proxy, { data }) => {
      let cache;
      try {
        cache = proxy.readQuery({
          query: GET_USER_FULLNAMES,
          variables: { limit: -1, archived: false },
        });

        cache.users.items = cache.users.items.filter(({ ID }) => ID !== data.deactivateUser.ID);
      } catch {
        // this just means above GET_USER_FULLNAME query was never populated.
        // there is no need to update the cache
        return;
      }

      try {
        // updating cache, so deactivated users don't show in active user list
        proxy.writeQuery({
          query: GET_USER_FULLNAMES,
          variables: { limit: -1, archived: false },
          data: { ...cache },
        });
      } catch (err) {
        API.logError(API.LogLevel.error, {
          message: "Failed to update Apollo cache on user update.",
          details: {
            error: err,
            update: data.deactivateUser,
          },
        });
      }
    },
  });

  return deactivateUser;
};

export default useDeactivateUserJob;
