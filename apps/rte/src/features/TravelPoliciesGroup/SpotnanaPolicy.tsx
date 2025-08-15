import { useEffect, useMemo, useRef, type FC, type ReactElement } from "react";
import { useAuth } from "@frontegg/react";
import { capitalize } from "lodash";
import { useLazyQuery, useMutation } from "react-apollo";

import { Icon, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { SYNC_TRAVEL_POLICIES } from "../../services/graphql/mutations";
import { GET_POLICY_GROUPS, GET_TOKEN_EXCHANGE } from "../../services/graphql/queries";
import type { TokenExchange } from "../TravelPolicy/types";
import type { IAuthUser } from "../UserInfoPage/types";
import { EventsTypes, MESSAGE, PARTNER, PolicyOperations, TmcNames } from "./constants";
import { ApiErrorMessage, FrameStyled, FrameWrapper } from "./styledComponents";

type SpotnanaPolicyI = {
  authUser: IAuthUser;
  goBack: () => void;
  policyID: string;
};

export const SpotnanaPolicy: FC<SpotnanaPolicyI> = ({
  authUser,
  policyID,
  goBack,
}): ReactElement => {
  const iFrameRef = useRef<HTMLIFrameElement>(null);
  const urlPolicyiFrame = authUser?.organization?.partnerFields?.spotnana?.urlPolicyiFrame;
  const tmcOrgID = authUser?.organization?.partnerFields?.spotnana?.orgID;
  const { isAuthenticated: isAuthenticatedViaFrontegg } = useAuth();

  const authData = useMemo(() => {
    if (isAuthenticatedViaFrontegg) {
      return null;
    }

    const auth = sessionStorage.getItem("auth") || localStorage.getItem("auth");
    return auth ? JSON.parse(auth) : null;
  }, [isAuthenticatedViaFrontegg]);

  const iframeURL = useMemo(
    () =>
      urlPolicyiFrame?.replace(
        `?`,
        `/admin/policies/${policyID}?${encodeURIComponent(
          "organizationId[id]",
        )}=${tmcOrgID}&sn_org_id=${tmcOrgID}&`,
      ) || "",
    [policyID, tmcOrgID, urlPolicyiFrame],
  );

  const [getTokenExchange, { loading, data, error }] = useLazyQuery<{
    tokenExchange: TokenExchange;
  }>(GET_TOKEN_EXCHANGE, {
    variables: {
      tmc: TmcNames.Spotnana,
      refreshToken: authData?.refresh_token,
    },
    fetchPolicy: "network-only",
  });

  const [syncTravelPolicies] = useMutation(SYNC_TRAVEL_POLICIES, {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_POLICY_GROUPS,
      },
    ],
  });

  useEffect(() => {
    const handler = (
      event: MessageEvent<{
        payload?: { policyId?: string };
        type?: string;
      }>,
    ) => {
      if (iframeURL?.includes(event.origin)) {
        const options = {
          tmc: TmcNames.Spotnana,
          policyID,
          operation: PolicyOperations.Update,
        };

        switch (event?.data?.type) {
          case EventsTypes.TokenExchangeRequest:
            getTokenExchange();
            break;
          case EventsTypes.PolicyCreated:
            syncTravelPolicies({
              variables: {
                ...options,
                policyID: event.data.payload?.policyId,
              },
            })
              .then(goBack)
              .catch(console.warn);
            break;
          case EventsTypes.PolicyUpdated:
            syncTravelPolicies({
              variables: {
                ...options,
              },
            })
              .then(goBack)
              .catch(console.warn);
            break;
          case EventsTypes.PolicyDeleted:
            syncTravelPolicies({
              variables: {
                ...options,
                operation: PolicyOperations.Remove,
              },
            })
              .then(goBack)
              .catch(console.warn);
            break;
          case EventsTypes.LoggedIn:
            break;
          default:
            break;
        }
      }
    };

    window.addEventListener(MESSAGE, handler);
    return () => window.removeEventListener(MESSAGE, handler);
  }, [getTokenExchange, goBack, iframeURL, policyID, syncTravelPolicies]);

  useEffect(() => {
    if (data?.tokenExchange?.access_token && iFrameRef?.current?.contentWindow) {
      try {
        iFrameRef.current.contentWindow.postMessage(
          {
            type: EventsTypes.TokenExchangeResponse,
            from: PARTNER,
            payload: {
              accessToken: data.tokenExchange.access_token,
              refreshToken: data.tokenExchange.refresh_token,
            },
          },
          iframeURL,
        );
      } catch (err) {
        console.warn(err);
      }
    }
  }, [data, iframeURL]);

  if (!urlPolicyiFrame || !policyID || !tmcOrgID || error) {
    console.warn(
      `ERROR Spotnana iFrame at urlPolicyiFrame = ${urlPolicyiFrame} with policyID ${policyID} and tmcOrgID ${tmcOrgID}`,
      error,
    );
    return (
      <ApiErrorMessage>
        <Icon
          type="exclamation-circle"
          theme="filled"
          style={{
            color: Colors.danger_red,
            marginRight: "0.375rem",
            fontSize: "1.125rem",
          }}
        />
        An error connecting to {capitalize(TmcNames.Spotnana)} has occurred
      </ApiErrorMessage>
    );
  }

  return (
    <FrameWrapper>
      <Spin spinning={loading} blur>
        <FrameStyled ref={iFrameRef} src={iframeURL} title="Spotnana Frame" />
      </Spin>
    </FrameWrapper>
  );
};
