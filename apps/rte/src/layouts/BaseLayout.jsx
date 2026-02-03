import { useMemo } from "react";
import Intercom from "@intercom/messenger-js-sdk";
import gql from "graphql-tag";
import { get } from "lodash";
import LogRocket from "logrocket";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useLazyQuery, useQuery } from "react-apollo";
import { Redirect } from "react-router-dom";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { featureFlagsSet, useLazyFlag } from "@core/feature-flags/clients";
import { Spin } from "@core/ui-legacy";

import AuthUserContext from "../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../common/contexts/ERPConnectorsContext";
import UserOrganizationsContext from "../common/contexts/UserOrganizationsContext";
import ExpenseBulkActionProvider from "../common/ExpenseBulkActionContext";
import ExpenseLockProvider from "../common/ExpenseLockProvider";
import { PusherProvider } from "../common/PusherContext";
import useFronteggTenantSwitchInterceptor from "../common/useFronteggTenantSwitchInterceptor";
import { userHasFeatures } from "../common/userHasFeatures";
import { ErrorPage } from "../components/ErrorBoundary";
import { initiateMetrics } from "../metrics";
import { ORG_TRAVEL_MANAGEMENT_COMPANY_PARTNER } from "../services/graphql/fragments";
import { GET_ERP_CONNECTORS, GET_EXPENSE_FIELDS, GET_USER_ORGS } from "../services/graphql/queries";
import API, { API_URL, retrieveToken } from "../services/rest/api";
import { initDatadogSession } from "../utils/datadog";
import { isEntitled } from "../utils/entitlements";
import FeatureFlags from "../utils/featureFlags";
import * as Routes from "../utils/routes";
import storage from "../utils/storage";
import { HRISOrgConfig } from "./HRISOrgConfig";
import { IdentifyFeatureFlagsProvider } from "./IdentifyFeatureFlagsProvider";

const GET_ME = gql`
  {
    me {
      ID
      fullName
      firstName
      lastName
      roles
      permissions
      constraints
      constraints @client
      loginID
      avatarBackgroundColor
      reimbursementPolicy
      fraudEnrolled
      billingAddress {
        address
        address2
        city
        state
        postalCode
        country
        isVerified
        isChanged
        timestamp
      }
      delegateOf {
        ID
        avatarURI
        avatarBackgroundColor
        firstName
        fullName @client
        lastName
      }
      cardItems {
        ID
        statusCode
        last4
        typeLabel
        reissued {
          reasonCode
        }
        cardInfo {
          ID
          activeState
        }
        cardFormat
      }
      costCenters {
        ID
      }
      defaultCostCenter {
        ID
      }
      toggles
      flags
      phone
      sanctionStatus
      userScreenedTimestamp
      DOB
      homeAddress {
        country
      }
      expenseHubConfiguredFields
      organization {
        ID
        name
        timeZone
        createdOn
        currencyCode
        partnerFields {
          spotnana {
            ...OrgTMCPartnerFragment
          }
          test {
            ...OrgTMCPartnerFragment
          }
        }
        sandbox
        chatbotConfig {
          orgID
          developerName
          siteURL
          scrtURL
        }
        shippingAddress {
          address1
          address2
          city
          state
          postalCode
          country
        }
        cardPrograms {
          ID
          name
          active
          issueCards
          expirationYYMM
        }
      }
      integrationInfo {
        spotnana {
          externalID
          persona
        }
      }
    }
  }
  ${ORG_TRAVEL_MANAGEMENT_COMPANY_PARTNER}
`;

// TODO: validate if loading Cost Centers and Expense Types into Apollo cache is even necessary
// Significant work was done in the past to eliminate the need in doing these specific requests
const GET_CACHE = gql`
  {
    costCenters @connection(key: "costCenterList") {
      ID
      name
    }
    expenseTypes {
      ID
      name
      isDeleted
    }
  }
`;

const SpinStyled = styled(Spin)`
  display: flex !important;
  flex: 1 !important;
  align-items: center !important;
  justify-content: center !important;
  min-height: 100% !important;
`;

const BaseLayout = ({ children, authority, featureFlags, sandboxRoute }) => {
  const [
    getERPConnectors,
    { data: erpConnectorsData = {}, loading: loadingConnectors, refetch: refetchERPConnectors },
  ] = useLazyQuery(GET_ERP_CONNECTORS);
  const hasFlag = useLazyFlag();
  const [
    getUserOrganizations,
    {
      data: userOrganizations = {},
      loading: loadingUserOrganizations,
      refetch: refetchUserOrganizations,
    },
  ] = useLazyQuery(GET_USER_ORGS);

  const [getExpenseFields, { loading: loadingExpenseFields }] = useLazyQuery(GET_EXPENSE_FIELDS);

  const {
    data = {},
    loading,
    error,
  } = useQuery(GET_ME, {
    onCompleted: (res) => {
      const toggles = get(res, "me.toggles", []);
      moment.tz.setDefault(res.me.organization.timeZone);

      if (
        isEntitled(res.me, {
          roles: [RoleCode.FM],
          permissions: [
            Permissions.expensehubreports.action.erpsync,
            Permissions.integrations.admin,
          ],
        })
      ) {
        getERPConnectors();
        getExpenseFields();
      }

      if (userHasFeatures(toggles, [FeatureFlags.MULTI_ENTITY])) {
        getUserOrganizations();
      }
      initiateMetrics(res.me);

      if (sessionStorage.getItem("tmc-redirect")) {
        const { partnerFields } = res.me.organization;
        let ssoLink;
        // we really should be looking this up somehow
        if (partnerFields?.spotnana) {
          const token = retrieveToken();
          const samlRequest = sessionStorage.getItem("SAMLRequest");
          const relayState = sessionStorage.getItem("relayState");
          if (!token) {
            API.logout();
            return Promise.reject(new Error("Authentication failed. Please log in and try again."));
          }
          ssoLink = `${API_URL}/oauth/v3.0/saml/sso?SAMLRequest=${samlRequest}&RelayState=${relayState}&token=${token?.access_token}`;
        }

        // clean up after ourselves not matter what
        sessionStorage.removeItem("tmc-redirect");
        sessionStorage.removeItem("SAMLRequest");
        sessionStorage.removeItem("relayState");

        // redirect if we know enough too
        if (ssoLink) {
          setTimeout(() => window.open(ssoLink, "_self"));
        }
      }

      LogRocket.identify(res.me.ID, {
        name: res.me.fullName,
        email: res.me.loginID,
      });

      Intercom({
        app_id: "zwe5loet",
        user_id: res.me.ID,
        name: res.me.fullName,
        email: res.me.loginID,
      });

      initDatadogSession(res.me);
    },
  });

  const { data: dataCache = {}, loading: loadingCache } = useQuery(GET_CACHE);

  // Handle org switch when user is authenticated via Frontegg.
  // We need to reload the page here versus places where the switch function is called because FronteggProvider does not
  // render anything when switching tenants, this results in state loss and possible visual bugs.
  // Using the interceptor here allows us to capture the moment where Frontegg updated its user and Center did not.
  const { tenantSwitchInProgress } = useFronteggTenantSwitchInterceptor(data?.me?.organization?.ID);

  const erpContext = useMemo(
    () => ({
      erpConnectors: erpConnectorsData?.erpConnectors,
      refetchERPConnectors,
    }),
    [erpConnectorsData?.erpConnectors, refetchERPConnectors],
  );

  const userOrganizationsContext = useMemo(
    () => ({
      userOrganizations: userOrganizations?.userOrgs ?? [],
      currentOrg: data?.me?.organization,
      refetchUserOrganizations,
    }),
    [data?.me?.organization, refetchUserOrganizations, userOrganizations],
  );

  const isUserAuthorized = useMemo(
    () => (data?.me ? isEntitled(data.me, authority) : false),
    [authority, data?.me],
  );

  if (error) {
    window.console.error(error);
    try {
      // In some scenarios, a user's auth state will be both
      // authenticated and not authenticated (schrodinger's auth)
      // This seems to happen when apollo cache shows the user is authenticated
      // but the auth value in storage has the following
      // {"Message": "User is not authorized to access this resource with an explicit deny","expires_on":"2024-01-18T13:48:41Z"}
      // To work around this issue until a proper fix is found, we check for this condition
      // and remove the auth value in storage
      const sessionAuth = JSON.parse(storage.getItem("auth"));
      if (sessionAuth && typeof sessionAuth === "object" && !sessionAuth.access_token) {
        storage.removeItem("auth");
        window.location.reload();
      }
      return null;
    } catch (e) {
      window.console.error("Failed to parse auth", e);
    }
    return <ErrorPage />;
  }

  if (
    loading ||
    loadingCache ||
    loadingConnectors ||
    loadingExpenseFields ||
    loadingUserOrganizations ||
    tenantSwitchInProgress
  ) {
    return <SpinStyled spinning size="large" />;
  }

  const hasFeatures =
    featureFlags?.reduce((acc, flag) => {
      if (featureFlagsSet.has(flag)) {
        return acc && hasFlag(flag);
      }
      return acc && userHasFeatures(data.me.toggles, [flag]);
    }, true) ?? true;

  const hasAccess =
    isUserAuthorized &&
    hasFeatures &&
    ((sandboxRoute && data.me.organization.sandbox) || !sandboxRoute);

  if (hasAccess) {
    return (
      <AuthUserContext.Provider value={data.me}>
        <IdentifyFeatureFlagsProvider me={data.me} />
        <PusherProvider>
          <ExpenseLockProvider>
            <ExpenseBulkActionProvider>
              <HRISOrgConfig orgId={data.me?.organization?.ID} />
              <ERPConnectorsContext.Provider value={erpContext}>
                <UserOrganizationsContext.Provider value={userOrganizationsContext}>
                  {children({ ...data, ...dataCache })}
                </UserOrganizationsContext.Provider>
              </ERPConnectorsContext.Provider>
            </ExpenseBulkActionProvider>
          </ExpenseLockProvider>
        </PusherProvider>
      </AuthUserContext.Provider>
    );
  }
  return <Redirect exact to={Routes.HOME} />;
};

BaseLayout.propTypes = {
  children: PropTypes.func,
  authority: PropTypes.object,
  featureFlags: PropTypes.array,
  sandboxRoute: PropTypes.bool,
};

export default BaseLayout;
