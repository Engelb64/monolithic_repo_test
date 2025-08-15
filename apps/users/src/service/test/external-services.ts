import { Utils } from "@core/common";

class ManagementClient {
  users = {
    create: (params) => {
      if (params.email.toLowerCase() === "duplicate@domain.domain") {
        throw {
          statusCode: 400,
          code: "user_exists",
        };
      }
      return { user_id: `auth0|${Utils.newID()}` };
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  updateUser = () => {};
}

export const Auth0Mock = {
  ManagementClient,
};
