# Enhanced Security

PRD:
<a href="https://centerid.atlassian.net/wiki/spaces/PM/pages/869105665/Security+Enhancements+Authentication+Authorization+Infrastructure+Upgrades+-+PRD"
data-linked-resource-id="586776708" data-linked-resource-version="55"
data-linked-resource-type="page">Enhanced Security</a>

Project Team:
<a
href="https://centerid.atlassian.net/wiki/people/712020:3f39b9dc-3781-4051-aee9-4b49c2efbfce"
class="confluence-userlink user-mention"
data-account-id="5f9b6e3558f2620072508965" target="_blank"
data-linked-resource-id="98703" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Zach Strike</a>,
<a
href="https://centerid.atlassian.net/wiki/people/62d9f4537654479e0609a995"
class="confluence-userlink user-mention"
data-account-id="620308fc8df9a200718e385e" target="_blank"
data-linked-resource-id="131631" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Dustin Graves</a>,
<a
href="https://centerid.atlassian.net/wiki/people/631a4e063778a7aadf1a8013"
class="confluence-userlink user-mention"
data-account-id="62bccb9e174792b4ae09c3a0" target="_blank"
data-linked-resource-id="91291700" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Mykyta Burkovskyi
</a>,
<a
href="https://centerid.atlassian.net/wiki/people/620308f6f5d29a0068fb5eda"
class="confluence-userlink user-mention"
data-account-id="62bccb9e174792b4ae09c3a0" target="_blank"
data-linked-resource-id="91291700" data-linked-resource-version="1"
data-linked-resource-type="userinfo"
data-base-url="https://centerid.atlassian.net/wiki">Eugene Gordin
</a>

## Goal

Improving our application security is crucial to keeping our users safe. As we continue to grow and target higher market segments, we become a more attractive target for bad actors, necessitating enhanced security measures. By switching to a hosted authentication provider like Frontegg, we can leverage several critical security features currently absent in our system. These features include impossible travel detection, which identifies whether sequential login attempts from different locations are realistically too far apart to travel within the defined time period. Bot detection helps prevent automated attacks, while suspicious IP detection flags and blocks access from known malicious sources. Furthermore, Frontegg offers robust Multi-Factor Authentication (MFA), adding an extra layer of security by requiring multiple forms of verification. These advanced security capabilities will significantly bolster our defenses against increasingly sophisticated threats, ensuring our users' data remains secure as our platform evolves and expands.

## Terminology

- Multi-Factor Authentication (MFA) is a security system that requires users to provide two or more verification factors to gain access to an application, online account, or other digital resource. This approach enhances security by combining something the user knows (such as a password), something the user has (like a mobile device or security token), and something the user is (biometric verification such as fingerprints or facial recognition). By requiring multiple forms of authentication, MFA significantly reduces the likelihood of unauthorized access, even if one of the factors is compromised.

- A One-Time Password (OTP) is a security feature that generates a unique password or code for each login attempt. Unlike traditional static passwords, an OTP can only be used once and is typically valid for a short period of time. OTPs can be delivered through various methods, such as email, SMS, or an authenticator app. This method enhances security by mitigating the risk of password reuse and making it more difficult for attackers to gain unauthorized access, as the OTP becomes invalid after its first use or after the time limit expires.

- A Magic Link is an authentication method that allows users to log in to an application or service without needing to enter a password. Instead, the user requests a login link, which is sent to their registered email address. By clicking on this unique, time-sensitive link, the user is automatically authenticated and granted access to their account. Magic Links enhance security by eliminating the need for passwords, which can be weak or reused, and reduce the risk of password-related attacks such as phishing or credential stuffing. This method also provides a seamless and user-friendly login experience.

## Why

While our current security features adequately serve our users today, they will likely fall short for larger customers as we continue to grow. Proactively enhancing our security measures before they become strictly necessary ensures we stay ahead of potential threats, providing a safer environment for our users. By anticipating and addressing future security needs, we can protect our users' data more effectively, instilling confidence in our platform and supporting our expansion into larger markets.

## Problem

Our initial login system was based solely on usernames and passwords. To enhance security, we later introduced Single Sign-On (SSO) as an optional feature, though it remains opt-in. Recognizing the vulnerabilities of password-based systems, we transitioned to a login flow utilizing One-Time Passwords (OTP) sent via email. While this change improved security, it caused user discomfort and remained susceptible to social engineering attacks and email account compromises.

To further strengthen our security, we implemented a firewall to block access from anonymous IPs, targeting bad actors using VPNs to conceal their activities. Although this measure is effective, it inadvertently affects users who rely on VPNs for legitimate purposes. Consequently, we need a more sophisticated solution that accurately detects and blocks fraudulent login attempts. This will ensure robust protection against malicious actors while minimizing the impact on legitimate users.

## Solution

Migrate our current authentication and authorization from a Cognito based custom built system, to one hosted and managed by Frontegg.

## Technologies

- Auth Provider - Frontegg

- Compute - AWS Lambda

- API - AWS API Gateway

## Design Considerations

## Frontegg Integration

### Current process

When a user loads Center in the browser, they are greeted with a form that prompts them to enter their email.

![Login Landing](./images/login-landing.png)

Center uses that email to evaluate user existence, feature flags and whether SSO is enabled for the user. Based on this information, center decides how to proceed forward (whether to show magic code form or redirect to SSO).

#### SSO

User is redirected to their Identity Provider to complete the login process.

#### Magic Code

User sees a form that prompts them to enter the magic code that was sent to their email

![Login Magic Code](./images/login-magic-code.png)
![Login Magic Code Email](./images/login-magic-code-email.png)

After user enters the code in the form, the login process is completed and user could start using Center web app

### Proposed Process

We need an integration that could be enabled per organization. For that to happen we need a [feature flag](#migration-plan).

Center needs to know whether the user should go through the previous flow or the new flow with Frontegg. To do that, the initial form where the user enters their email needs to stay.

After pressing `Next` and verifying that the feature flag is enabled, Center would redirect the user to Frontegg to complete the login process.
In order to not prompt the user to input the email twice, we can provide a `login_hint` query parameter to the redirect url containing user's encoded email. Related [documentation](https://support.frontegg.com/hc/en-us/articles/11849578254109-How-to-programmatically-pre-fill-user-s-email-on-Frontegg-login).

#### Frontegg login box

Frontegg provides a web builder that we could use to configure styles for the login box and possible ways to sign in.

![Frontegg Builder](./images/frontegg-builder.png)

For the `Sign in types` configuration, we need to:

1. Disable `Social logins` and `Sign up` because those are not applicable to Center
2. Change `Email sign on` to `Magic link` so that users would have an easier logging process compared to `Magic code`
3. Change `Single sign-on` from `OIDC` to `SAML` because that's what Center uses

#### Frontegg emails - Jon follow up

Frontegg sends out emails in a number of cases.

![Emails List](./images/emails-list.png)

The ones Center is interested in are the following:
-- confirm with Product (Robbie)
-- See if we can get text and mocks

1. Magic link
2. Connect new device (?)
3. Brute force protection (?)
4. Suspicious IP (?)
5. Impossible Travel (?)
6. Bot detection (?)

All emails could be customized in Frontegg's portal. Here's an example of magic link email customization screen

![Magic Link Email Customization](./images/magic-link-customization.png)

Here's an example of what magic link email looks like by default:

![Default Magic Link Email](./images/magic-link-email-example.jpeg)

#### Removing Frontegg references in Center

We need to remove any Frontegg references from the UI. There are a couple of places:

1. The `Powered by frontegg` label that is shown on login box is removable by asking frontegg support to do so (already done)
2. Hosted login box means that the users see frontegg reference in the url during login process. Frontegg allows usage of a custom domain to handle that. This should also help us with avoiding cookie issues. Frontegg asks custom domains to be subdomains, maybe `auth.app-center.com` for prod and `auth.center.sh` for dev would work? Relevant [documentation](https://docs.frontegg.com/docs/custom-domains)

-- Stage vs prod?

3. Frontegg emails are sent using `hello@frontegg.com` address by default. Email customization page in Frontegg's portal says "To deliver email from your own domain, please contact support."

- noreply@getcenter.com

#### [[COR-1633](https://linear.app/centerid/issue/COR-1633/integrate-frontegg-with-datadog)] Datadog integration

Frontegg supports streaming logs to Datadog. We need to implement this since Datadog is our go to place for logs. Relevant [documentation](https://docs.frontegg.com/docs/third-party-logged-events#datadog-specifics)

#### [[COR-1632](https://linear.app/centerid/issue/COR-1632/implement-fronteggs-tenant-switching-to-support-multientity-feature), [COR-1634](https://linear.app/centerid/issue/COR-1634/enable-enablesessionpertenant-option-for-a-nicer-multientity), [COR-1631](https://linear.app/centerid/issue/COR-1631/inject-frontegg-checks-in-authorizer)] Multientity support

Frontegg allows a single user to be a part of many tenants which perfectly maps to Center's multientity feature. Frontegg also supports switching the active tenant for a user. Relevant [guide](https://docs.frontegg.com/docs/switch-active-tenant-from-your-application).

[[COR-1632](https://linear.app/centerid/issue/COR-1632/implement-fronteggs-tenant-switching-to-support-multientity-feature)] On Frontend, org switching occurs in 2 components - `OrgSwitcherInterceptor` (`apps/rte/src/common/OrgSwitcherInterceptor.tsx`) and `OrganizationSwitch` (`apps/rte/src/components/OrganizationSwitch/index.tsx`). Both need to implement switching according to Frontegg's guide above if the feature flag is enabled.

[[COR-1634](https://linear.app/centerid/issue/COR-1634/enable-enablesessionpertenant-option-for-a-nicer-multientity)] We should additionally enable the `enableSessionPerTenant` option to allow users with multiple organizations to manage different organizations in different tabs. Related [guide](https://docs.frontegg.com/docs/session-tokens#tab-per-tenant)

[[COR-1631](https://linear.app/centerid/issue/COR-1631/inject-frontegg-checks-in-authorizer)] On Backend, given the org/user migration specifics in [migration plan](#migration-plan), we should easily be able to determine currently authenticated user in dynamodb (auth changes are documented [here](#cor-1631-authorizer-appsauthsrcauthorizerts)).

#### Step-up Authentication

_Future consideraitions_

Frontegg has a feature called step-up authentication that allows an already logged in user to be re-verified when working with sensitive information. Relevant [documentation](https://docs.frontegg.com/docs/step-up-authentication).

Center could use this feature to re-verify the user during such flows as:

1. Creating/Updating/Deleting users
2. Requesting to show virtual card's full number and CVC code

However, a further investigation needs to be performed concerning:

1. We may need to add additional MFA types because there may be issues in case magic code/magic link is the only way for the user to log in to Center
2. The implementation seems to be such that the user is redirected to Frontegg for re-verification. That means Center's page state could be lost when Frontegg redirects back to the application

## SSO support

![SSO flow](./images/sso-diagram.png)

- What will we use from Frontegg

  - SAML
    - We will need to configure SAML routing in Auth
    - Will need to configure SAML in Frontegg
    - Will need to handle SAML response in Center
    - Will need to handle SAML response in Frontegg

- Current auth routing for SSO will need to be updated
  - Will need to handle routing to new frontegg endpoint
  - Will need to handle routing back to Center

[[COR-1754](https://linear.app/centerid/issue/COR-1754/sso-migrate-orgs-move-service-provider-metadata-to-frontegg)] Migrate existing users
Migrating Existing Customers

1. Need existing IDP URL
2. Need NEED Audience URI (Should be universal to center customers)
3. Need certificate from existing IDP config

### Routing auth

Customer hits login -> login checks to see if Cognito or FrontEgg

#### If Frontegg:

pass to front egg --> If config is saml -> front egg defers to IDP (i.e. Okta) --> Okta passes back SAML response to our endpoint --> We decipher if frontegg customer and forward saml response to front egg -> front egg passes authorization back to application/auth.

##### If Cognito:

pass to Auth --> If SAML trigger IDP flow (i.e. Okta) -> Okta passes back SAML response to our endpoint --> We decipher if Cognito customer and forward saml response to Cognito -> Cognito passes authorization back to application/auth.

    - How do we minimally impact SSO?
    - URL associated may be an issue
      - IDP initiated, will go to Center
      - Will have to handle routing to new frontegg endpoint
    - Also call out as part of ## Migration Plan
    - Any magic links, we don't control any of that

## Security

Frontegg provides several security features out of the box. We will be using the following security features:

- Bot Detection - Block and notify via Email
- New Device - Allow and notify via Email
- Brute Force Protection - Lock and notify via Email
- Breached Password - Allow and notify via Email
- Impossible Travel - Block and notify via Email
- Suspicious IP - Block and notify via Email

When we enable MFA, we can change some of the Blocks and Allows to Challenge. This will allow us to increase security, while enabling users to self service. This won't be part of the initial roll out as it requires MFA and valid phone numbers or Authenticator apps.

We will keep our current WAF security rules in-place until all orgs have been migrated to Frontegg

## Custom Roles and permissions

- We are not solving for this today
- There's a separate Dev Cycle 2 feature
- Frontegg can provide this functionality
- For V1, the users should probably all have the standard `Read Only` role in Frontegg while we handle roles/permissions with our custom solution

## Backend design - Zach? (if scheduled approver is kind)

- Services

  - oauth
    - which endpoints are impacted
  - users
    - which endpoints are impacted
  - orgs
    - which endpoints are impacted
  - auth - Lambda authorizer

        Automatic Webhooks used by cognito:
        - pretoken generation
        - create auth challenge lambda
        - verify auth challenge lambda
        - define auth challenge lambda

    ![Cognito Triggers](./images/cognito-triggers.png)

  - Follow pattern of current checks for auth0
    - Might be easiest way to find where all the branching is

### Services

#### OAuth

- Apps/oauth/src/service.ts
  - auth config
  - requestToken()
- apps/oauth/src/api.ts
  Existing documentation https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/162496681/SSO.+Center+is+service+provider
  - `this.on("GET", "/v3.0/saml/sso/spmetadata/{orgid}", this.getSAMLSPMetadata.bind(this));`
    - this is the metadata endpoint for the IDP returns certificate and metadata
    ```javascript
    const spOptions = {
      entity_id: `${Service.getFrontendBaseUrl(ctx)}/sso/metadata/${orgID}`,
      private_key: privateKey,
      certificate: publicKey,
      assert_endpoint: `${Service.getFrontendBaseUrl(ctx)}/sso/signin/${orgID}`,
      allow_unencrypted_assertion: true,
    };
    ```

1. [[COR-1758](https://linear.app/centerid/issue/COR-1758/handle-sso-check-for-frontegg-and-cognito)] Existing IDP metadata requests will need to be routed to Frontegg once switched

- `this.on("GET", "/v3.0/saml/sso/login/{orgid}", this.SAMLSPLogin.bind(this));`
  - Provides the check to see if SSO is enabled for that org in our Auth
  - Get the SAML login URL from Cognito
  - Redirect to Cognito
  - Will need to be updated to handle Frontegg

2. [[COR-1759](https://linear.app/centerid/issue/COR-1759/route-sso-settings-get-or-update)] Route SSO settings to both providers

- `this.on("GET", "/v3.0/saml/sso/settings", this.getSAMLSPSetting.bind(this));`
  - Get login settings SSO/Basic Auth for Org
  - defer to frontegg for enabled orgs
- `this.on("PUT", "/v3.0/saml/sso/settings", this.updateSAMLSPSetting.bind(this));`
  - Update login settings SSO/Basic Auth for Org

3. [[COR-1760](https://linear.app/centerid/issue/COR-1760/handle-get-userinfo-from-cognito-and-frontegg)] Get user info from frontegg and cognito for CTX

- `this.on("GET", "/v3.0/saml/sso/userinfo/{email}", this.getSAMLSPUserInfo.bind(this));`
  - Get basic user name and email info from user CTX

4. [[COR-1792](https://linear.app/centerid/issue/COR-1792/handle-token-requests-to-route-to-cognito-and-frontegg)] Handle Token Requests for both providers

- `this.on("POST", "/v3.0/token", this.getAuthToken.bind(this));`
  - will need to be updated to handle Frontegg tokens and refresh

5. [[COR-1762](https://linear.app/centerid/issue/COR-1762/get-user-lockout-status-from-frontegg)] Get User Lockout Status

- `this.on("GET", "/v3.0/{email}/lockout-status", this.getLockoutStatus.bind(this));`
  - Get lockout status for user from Cognito
  - defer to frontegg for enabled orgs

6. [[COR-1]()]

- `this.on("POST", "/v3.0/reset-attempts", this.resetAttempts.bind(this));`
  - reset magic link attempts
  - defer to frontegg for enabled orgs

7. [[COR-1793](https://linear.app/centerid/issue/COR-1793/ensure-frontegg-orgs-are-not-interacting-with-magic-link-verify)] Ensure frontegg handles flag enabled orgs

- `this.on("POST", "/v3.0/magic-link-verify", this.magicLinkVerify.bind(this));`
  - verify magic link for cognito
  - defer to frontegg for enabled orgs

8. [[COR-1794](https://linear.app/centerid/issue/COR-1794/only-handle-request-for-authchallenge-reponses-from-cognito)] SSO challenge should only handle Cognito

- `this.on("POST", "/v3.0/saml/sso/authchallenge", this.getSAMLSPAuthChallenge.bind(this));`
  - will trigger CreateAuthChallenge lambda
    - managed in `se-aws-infrastructure` repo
  - defer to frontegg for enabled orgs

9. [[COR-1805](https://linear.app/centerid/issue/COR-1805/ensure-magic-link-login-routes-to-proper-service)]

- `this.on("POST", "/v3.0/magic-link-login", this.magicLinkLogin.bind(this));`
  - endpoint to process magic link login
  - defer to frontegg for enabled orgs

10. [[COR-1806](https://linear.app/centerid/issue/COR-1806/saml-assertion-to-idp-routing-and-validation)] SAML Assertion to IDP routing

- `this.on("POST", "/v3.0/saml/sso/assert/{orgid}", this.SAMLSPAssert.bind(this));`
  - triggers a call to IDP to verify SAML assertion
  - will need to handle responses form customer IDP and route to frontegg if flag is enabled to complete SSO

11. [[COR-1807](https://linear.app/centerid/issue/COR-1807/org-switching)] Handle org switching in frontegg and cognito

- `this.on("POST", "/v3.0/switch-org", this.switchOrg.bind(this));`
  - will need to update to handle Frontegg org switching

#### Users

- apps/users/src/api.ts

1. [[COR-1808](https://linear.app/centerid/issue/COR-1808/create-and-manage-users-in-parallel)] Create Users in Parallel

- `this.on("POST", "/v3.0", PostUser.createUser.bind(PostUser));`
  - create user
  - need to create users in cognito and frontegg
- `this.on("GET", "/v3.0/status/{loginID}", GetUser.userStatus.bind(GetUser));`
  - get user status
  - defer to frontegg for enabled orgs
- `this.on("DELETE", "/v3.0/{userID}", DeleteUser.deleteUser.bind(DeleteUser));`
  - delete user
  - will need to delete user in frontegg and cognito
- `this.on("PUT", "/v3.0/{userID}", PutUser.handleRequest.bind(PutUser));` - update user info - probably need to store frontegg UID and cognito
  [[COR-1809](https://linear.app/centerid/issue/COR-1809/handle-bulk-import-users-in-front-egg-and-cognito)] Handle bulk import users in frontegg and cognito
- `this.on("PUT", "/v3.0/import", PutUser.importUsers.bind(PutUser));`
  - bulk import users
  - creates accounts for users in cognito
  - will need to create accounts in frontegg

1. [[COR-1810](https://linear.app/centerid/issue/COR-1810/handle-password-management-in-frontegg)] Password Management

- `this.on("PUT", "/v3.0/{userID}/password", PostUser.setPassword.bind(PostUser));`
  - set user password
  - will need to set password in frontegg and cognito

1. [[COR-1811](https://linear.app/centerid/issue/COR-1811/password-reset-email)] Password Reset

- `this.on("POST", "/v3.0/passwordresetemail", PostUser.sendPasswordResetEmail.bind(PostUser));`

  - send password reset email
  - defer to frontegg for enabled orgs

- apps/user/src/service/snapshotter.ts

  - handleEvent()

  Not sure if this will need to be updated for frontegg as it looks like a cognito specific function

  ```javascript
  //This section left here for backwards compatibility to unblock existing users
  if (event.data?.changes?.includes("loginRestricted")) {
    const loginRestricted = event.data?.loginRestricted;
    if (!loginRestricted) {
      ctx.logger.verbose(
        `loginRestricted property is changed to ${loginRestricted} in ${entityType}.${eventType} event. Unblocking user ${event.data?.loginID} in Cognito...`,
      );
      await Cognito.unblockUser(event.data.loginID, ctx);
    }
  }
  ```

- Apps/user/src/service/lambda.ts
  - dependencies (client) -

#### Orgs

Organizations will need to get user roles. If we are storing roles in Frontegg, we will need to update the orgs service to get roles from Frontegg. All other interactions seem to be with auth and users services.

#### Orgs

Organizations will need to get user roles. If we are storing roles in Frontegg, we will need to update the orgs service to get roles from Frontegg. All other interactions seem to be with auth and users services.

#### Auth

##### [[COR-1631](https://linear.app/centerid/issue/COR-1631/inject-frontegg-checks-in-authorizer)] Authorizer (`apps/auth/src/authorizer.ts`)

Authorizer is currently a Cognito specific lambda that is used for backend APIs protection. The lambda does the following:

1. Verifies `Bearer` token passed in with the request
2. Verifies that Cognito user is enabled
3. Extracts Center user dynamodb record's ID from the token (there's some special logic for Spotnana auth. More info [here](#spotnana-embedded-app))
4. Constructs user object for the lambda execution context
5. Verifies that the user has access to requested API route

With Frontegg, we'll have to check that the token comes from Frontegg and do the following things (the steps are the same as cognito with a few notable changes):

1. Equivalent to Cognito. Related [guide](https://docs.frontegg.com/docs/using-public-key-to-verify-jwt)
2. Equivalent to Cognito
3. Equivalent to Cognito. Given the org/user migration specifics in the [migration plan](#migration-plan), we just need to get the ID from `metadata` object using `tenantId` claim. More info on how special Spotnana logic should be handled [here](#cor-1623-cor-1624-spotnana-embedded-app)
4. Shared logic
5. Shared logic

##### Pre Token Generation (`apps/auth/src/pretokengeneration.ts`)

Pre Token Generation lambda is a Cognito specific custom lambda that is called by Cognito itself. It is used to add additional claims to JWTs.
We add the following claims to JWTs:

1. `custom:orgname` (used only in tests)
2. `custom:roles` (used only in tests)
3. `custom:sandbox` (used only in tests)
4. `custom:orgid` (determines user's active organization, related to multientity feature)
5. `custom:userid` (determines user's active dynamodb user record, related to multientity feature)

The good news is, it appears that **we do not need a matching implementation for Frontegg** given a couple of things:

1. Frontegg already supports tenant (organization) switching. The active tenant could be found via `tenantId` claim in user's JWT
2. If we migrate organizations to Frontegg using Center's organization IDs, `tenantId` should be equal to Center's organization ID. Basically, an equivalent of `custom:orgid` claim in Cognito
3. If we migrate users to Frontegg while populating the `metadata` object with a mapping list `"center-org-id": "center-user-dynamo-id"`, we would be easily able to get Center's dynamodb user record's ID by looking up `tenantId` throughout the `metadata` object. Basically, an equivalent of `custom:userid` claim in Cognito
4. `custom:orgname`, `custom:roles` and `custom:sandbox` aren't actually used anywhere and are not required to be present in Frontegg's user JWT

#### Middleware

- apps/tools/src/middleware
- auth()

#### [[COR-1664](https://linear.app/centerid/issue/COR-1664/manage-frontegg-tenants-in-organizations-service)] Orgs

We will need to modify `organizations` service to manage Frontegg's tenants in the following places:

1. `POST organizations/v3.0` to create a tenant
2. `PUT organizations/v3.0/{organizationID}` to update tenant
3. `DELETE organizations/v3.0/{organizationID}` to delete tenant

Looks like the only tenant fields we might be interested in for V1 are `tenantId` and `name`.

While creating a tenant we should use Center's org ID as `tenantId` and while updating the tenant, we'll update only the `name` field.

## Frontend Integration

### Baseline integration

1. [[COR-1585](https://linear.app/centerid/issue/COR-1585/add-fronteggs-dev-related-env-variables-to-doppler), [COR-1587](https://linear.app/centerid/issue/COR-1587/add-fronteggs-prod-related-env-variables-to-doppler), [COR-1586](https://linear.app/centerid/issue/COR-1586/update-dev-env-variable-frontegg-base-url-in-doppler-to-match-chosen)] Use doppler to provide `baseUrl` and `clientId`. The values could be found in Frontegg's portal
2. [[COR-1597](https://linear.app/centerid/issue/COR-1597/setup-frontegg-react-sdk)] Install Frontegg's React SDK (`@frontegg/react`) to core's RTE app
3. [[COR-1597](https://linear.app/centerid/issue/COR-1597/setup-frontegg-react-sdk)] Wrap root level component with `FronteggProvider` like the integration [guide](https://portal.us.frontegg.com/development/applications/ef735304-0008-4f0a-87d7-ffc2c16ac449/integrations) shows
4. [[COR-1597](https://linear.app/centerid/issue/COR-1597/setup-frontegg-react-sdk)] In `authOptions` prop, enable `keepSessionAlive` option to automatically refresh the token
5. [[COR-1597](https://linear.app/centerid/issue/COR-1597/setup-frontegg-react-sdk)] In `authOptions` prop, enable `hostedLoginOptions.loadUserOnFirstLoad` option to silently authenticate the user on page refresh/new Center tab visit
6. [[COR-1598](https://linear.app/centerid/issue/COR-1598/adjust-places-where-auth-localsession-storage-key-is-being-read)] In all places where we read `auth` from local/session storage, use either `useAuth` hook or `ContextHolder.getAccessToken` if outside of a React's functional component. If we can't find the token using Frontegg's SDK, fallback to the original code
7. [[COR-1599](https://linear.app/centerid/issue/COR-1599/adjust-places-where-auth-localsession-storage-key-is-being-written)] Stop writing to local/session storage using `auth` in case `ContextHolder.getAccessToken` returns an actual token
8. [[COR-1600](https://linear.app/centerid/issue/COR-1600/redirect-to-frontegg-on-login)] In `LoginPage` component, check whether the [feature flag](#migration-plan) is enabled after the user has entered their email and clicked `Next`. If it is enabled, use the `useLoginWithRedirect` hook to proceed to Frontegg's hosted login box. Don't forget to pass `login_hint` to pre-fill email on Frontegg's side
9. [[COR-1601](https://linear.app/centerid/issue/COR-1601/modify-logout-to-account-for-frontegg)] Modify `logout` function (`core/apps/rte/src/services/rest/api.jsx`) to redirect to `oauth/logout` Frontegg's endpoint in case `ContextHolder.getAccessToken` returns an existing token

```javascript
const baseUrl = ContextHolder.getContext().baseUrl;
window.location.href = `${baseUrl}/oauth/logout?post_logout_redirect_uri=${window.location}`;
```

### Multientity integration

- Refer to [this](#cor-1632-cor-1634-cor-1631-multientity-support) section

### Side effects

1. Currently `auth` info is stored in different places for different browsers (e.g., local storage for Safari and session storage for chromium based browsers). By using `hostedLoginOptions.loadUserOnFirstLoad` Frontegg option, the behavior would change for browsers where session storage is used (e.g., each new tab will no longer require a complete re-login from the user)
   -- Will this break iOS reimburesement flow? How do we handle?

## Mobile Integration

### Current process

Similarly to the web app Center mobile application launches with just email field on the Login screen. Once the end user types a valid email it's getting checked for SSO & OTP. From Login screen a user has four possible flows:

- need help - redirects the user to a web browser and opens Center support page.
- SSO flow if enabled
- OTP flow if enabled
- old email/password flow
  - This should be dead, how do we get this working for iOS app review and magic link?

All flows follow the same steps as mentioned above for the web login experience.

Current mobile login flow landing screen is shown below.

![Login Landing Screen](./images/mobile-current-login-screen.png)

### Proposed Process

An entry point to the mobile app will stay unchanged - login screen with email field and ability to go ask for support help.

Once a valid email is entered the app will look at the [feature flag](#migration-plan), to check if new auth process is enabled ( similarly to how we are doing the OTP check today ):

- if disabled we will go through the old/existing flows mentioned above.
- if enabled the mobile app will present a new screen with a web view where Frontegg's login form (with Center customized UI) will be presented.

See embedded login WebView sample below.

![Login Embedded WebView](./images/mobile-embedded-login-sample.png)

In order to use Frontegg's webview mobile SDK have to be integrated with Center app.
Documentation for the SDKs can be found here:

- [iOS](https://docs.frontegg.com/docs/ios-swift)
- [Android](https://docs.frontegg.com/docs/android-kotlin)

In order to initialize Frontegg SDK we will need `baseUrl` and `clientId`.
Both can be obtained in Frontegg's portal and stored on Bitrise, to be injected into the apps at build time (we do the same for Spotnana and LaunchDarkly today).

On successful login `FronteggApp.shared` instance initialized earlier through Frontegg SDK should have access & refresh tokens that mobile clients can store in secure storage the same way it is done today.

To be able to use magic links we will also need to configure associated domains, please look at Frontegg SDK docs, [Configuring an iOS-associated Domain](https://docs.frontegg.com/docs/ios-swift) and [Config Android AssetLinks](https://docs.frontegg.com/docs/android-kotlin) respectively.

## Spotnana

### Current Process

Currently, there are 2 Spotnana related auth flows in our web app - SAML SSO to Spotnana and OAuth 2.0 Token Exchange for an iframe with Embedded Spotnana App to manage Travel Policies.

#### Spotnana SAML SSO

In this flow, Center web app redirects to Spotnana's SSO, while Center's backend acts as an Identity Provider in SAML SSO. A more detailed explanation of the flow could be found [here](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/15073337/SSO+Center+IdP+-+TMCs).

#### Spotnana Embedded App

In this flow, Center web app embeds an iframe with Spotnana's App, while the authentication is handled with OAuth 2.0 Token Exchange. We use refresh token from Cognito to get a new token of type `access` and pass it to Spotnana as a subject token in token exchange. Please note that our web app currently uses the token of type `id`, while tokens of type `access` are restricted to only be able to access `oauth/v3.0/oauth2/userinfo` endpoint that is called by Spotnana with the token we pass during token exchange.

A more detailed explanation of the flow could be found [here](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/428441658/Spotnana+Token+Exchange+2.0).

### Proposed Changes

Both auth flows will need modifications to work with Frontegg.

#### [[COR-1622](https://linear.app/centerid/issue/COR-1622/adjust-spotnana-sso-implementation-to-handle-fronteggs-token)] Spotnana SAML SSO

We will need to modify `oauth/v3.0/saml/sso` endpoint to process Frontegg's access token instead of Cognito/Auth0 token.
The function in question is `verifyAuth0TokenAndFindUserID` at `apps/oauth/src/service.ts`. We'll have to:

1. Determine that the passed in token is a Frontegg token
2. Verify the token
3. Get user ID from the token (assumes that Frontegg's token has an additional claim/metadata field to identify user ID in dynamodb)

#### [[COR-1623](https://linear.app/centerid/issue/COR-1623/do-not-pass-refresh-token-in-spotnana-token-exchange-in-case-release), [COR-1624](https://linear.app/centerid/issue/COR-1624/adjust-spotnana-token-exchange-flow-to-use-fronteggs-token)] Spotnana Embedded App

We'll have to replace the subject token we pass to Spotnana during token exchange with Frontegg's token. However, for security reasons, we can't just pass currently authenticated user's token. We need to implement something similar to the current process where we use a completely separate token that is restricted only to `oauth/v3.0/oauth2/userinfo` endpoint. For that, we'll create a user API token using client credentials type shown in [this guide](https://docs.frontegg.com/docs/machine-to-machine-authentication).

As for more specific changes, in case the [feature flag](#migration-plan) is turned on:

1. [[COR-1623](https://linear.app/centerid/issue/COR-1623/do-not-pass-refresh-token-in-spotnana-token-exchange-in-case-release)] Web app should not pass Cognito's `refresh_token` in `SpotnanaPolicy` component (`apps/rte/src/features/TravelPoliciesGroup/SpotnanaPolicy.tsx`)
2. [[COR-1624](https://linear.app/centerid/issue/COR-1624/adjust-spotnana-token-exchange-flow-to-use-fronteggs-token)] Backend should create a user API token using [this guide](https://docs.frontegg.com/docs/machine-to-machine-authentication) (the guide uses `curl`, but frontegg's nodejs SDK should have the functions for related endpoints) in `getTMCTokenExchange` (`apps/travel/src/api.ts`) and pass it to Spotnana instead of the Cognito's `access` token
3. [[COR-1624](https://linear.app/centerid/issue/COR-1624/adjust-spotnana-token-exchange-flow-to-use-fronteggs-token)] Backend's authorizer (`apps/auth/src/authorizer.ts`) should check that Frontegg's tokens containing `"type": 'userApiToken'` claim should only be able to access `oauth/v3.0/oauth2/userinfo` endpoint
4. [[COR-1624](https://linear.app/centerid/issue/COR-1624/adjust-spotnana-token-exchange-flow-to-use-fronteggs-token)] Modify `oauth/v3.0/oauth2/userinfo` endpoint handler to handle Frontegg's user API tokens in addition to Cognito's `access` tokens (assumes that backend is already able to construct the user object given the token and populate `ctx.user` with it)

## Migration Plan

Migration Plan

- Need a double create/update flag as a pre req to release-frontegg-integration
- Migrate users in Frontegg
- Roles - keep an eye towards the future user roles and permissions work
- Keep rollback plan in mind
  - Keep double create/update for X amount of time so we can safely roll back to cognito if needed
  - Should turn on the dual CRUD flag for all orgs together
  - Should also turn on release-frontegg-integration together
- Identify users active in Auth0, but missing in Cognito and first migrate them to Cognito
  - This will be done first, before beginning the migration to Frontegg to catch any stragglers from the previous migration
- Flag name: `migration-cognito-to-frontegg`
  - Change to `shadow` to begin the migration process for an org
    - When on `shadow` relevant changes to users and orgs will be made in both Cognito and Frontegg
  - Change to `live` when the org has turned on the Frontegg flag below.
    - When on `live` changes will continue to be written in both Cognito and Frontegg for safety
  - Change to `complete` when the org is deemed to be safely migrated
    - When on `complete` changes will be written only to Frontegg
- Flag name: `release-frontegg-integration`
- While migrating organizations, we need to use center's organization ID as the `tenantId` in Frontegg for an easier integration
- While migrating users, we need to populate the `metadata` object with a mapping list `"center-org-id": "center-user-dynamo-id"` to have an easier time determining which dynamodb user record corresponds to currently logged in user (there could be multiple per 1 Frontegg user due to multientity feature)

## Open Questions
