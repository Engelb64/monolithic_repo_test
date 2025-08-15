import { debounce } from "lodash";
import { useApolloClient } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import { environment } from "../metrics";
import { GET_DWOLLA_CLIENT_TOKEN } from "../services/graphql/queries";
import useScript from "./useScripts";

export const useDwollaDropin = ({ styles, success, error }) => {
  const status = useScript("https://cdn.dwolla.com/v2.2.0/dwolla-web.js");
  const client = useApolloClient();

  const env = environment() === "prod" ? "production" : "sandbox";
  function getDwollaClientToken(req) {
    return client
      .query({
        query: GET_DWOLLA_CLIENT_TOKEN,
        variables: {
          action: req.action,
          links: req.links,
        },
        fetchPolicy: "no-cache",
      })
      .then((resp) => resp.data.dwollaClientToken);
  }

  const notifyError = debounce((err) => {
    Notifier.notification({
      type: "error",
      message: "Failed to add bank account",
      description: `${err} Please refresh page and try again.`,
    });
  }, 1000);

  if (status === "ready") {
    window.dwolla.configure({
      environment: env,
      styles,
      token: (req) => Promise.resolve(getDwollaClientToken(req)),
      success: (res) => {
        if (!res.response.code) {
          success(res);
        }
      },
      error: (err) => {
        notifyError(err);
        error(err);
      },
    });
  }

  return [status, env];
};
