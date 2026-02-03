import { useCallback, useContext, useEffect, useState } from "react";
import { useLoginWithRedirect } from "@frontegg/react";
import decode from "jwt-decode";
import _ from "lodash";
import PropTypes from "prop-types";
import queryString from "query-string";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { userAccessBlackoutText } from "@core/common/src/constants";
import { Form, Input, InputPassword, Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { AppBrandingContext } from "../../AppBranding";
import asyncProgressSpin from "../../assets/imgs/async-progress-spin.svg?react";
import PenLineIcon from "../../assets/imgs/pen-line.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import { SET_AUTH } from "../../services/graphql/mutations";
import API, { API_URL, MAX_LOGIN_ATTEMPTS_MESSAGE } from "../../services/rest/api";
import { getSubdomainFromUrl, isValidEmail } from "../../utils";
import * as Routes from "../../utils/routes";
import Storage from "../../utils/storage";
import SanctionLockScreen from "../SanctionLock/SanctionLockScreen";
import OTPInput from "./OTPInput";
import {
  ABLogo,
  AlertStyled,
  CenterLogoStyled,
  EmailText,
  InnerWrapper,
  LinkStyled,
  LoginBtn,
  LogoWrapper,
  PenLineButton,
  StyledForm,
  Title,
  Version,
  VisuallyHidden,
  Wrapper,
} from "./styles";

const LinkA11y = styled.a`
  display: inline-block;
  color: #1d4ed8;
  font-size: 0.875rem;
  font-weight: 400;
  text-decoration: underline;
  border-radius: 4px;
  padding: 0.25em 0.75em;
  margin-top: 0.8rem;
  transition: all 0.2s;
  outline: none;

  &:hover {
    text-decoration: underline;
  }

  &:focus {
    outline: 2px solid #2563eb;
    outline-offset: 2px;
    background: #e0e7ff;
    font-weight: bold;
    text-decoration: underline;
    box-shadow: 0 0 0 2px #2563eb;
  }

  &:focus span {
    border-bottom: 4px solid #2563eb;
    font-weight: bold;
    text-decoration: underline;
  }

  span {
    transition:
      border-bottom 0.2s,
      font-weight 0.2s;
    border-bottom: 2px solid #1d4ed8;
  }
`;

const LinkStyled2 = styled.a`
  color: #005a9c;
  text-decoration: underline;
  cursor: pointer;
  font-size: inherit;
  transition: opacity 0.2s;

  &:hover {
    opacity: 0.8;
    text-decoration: underline;
  }

  &:focus {
    outline: 2px solid #2563eb;
    outline-offset: 2px;
    border-radius: 2px;
    text-decoration: underline;
  }

  &[disabled] {
    cursor: not-allowed;
    opacity: 0.5;
    pointer-events: none;
  }
`;

const DARK_NEUTRAL_BORDER = Colors.medium_gray; // #838789
const PLACEHOLDER_COLOR = Colors.dark_gray; // #6C7580

const StyledFormOverride = styled(StyledForm)`
  input,
  [type="password"] {
    border-radius: 0.25rem;
    border: 1px solid ${DARK_NEUTRAL_BORDER} !important;
    background: ${Colors.white};
    color: ${Colors.text};
    box-shadow: none;
  }

  input::placeholder,
  [type="password"]::placeholder {
    color: ${PLACEHOLDER_COLOR} !important;
    opacity: 1 !important;
  }

  input:focus,
  [type="password"]:focus {
    border-color: ${Colors.primary} !important;
    outline: 2px solid ${Colors.primary};
    outline-offset: 2px;
  }

  input:disabled,
  [type="password"]:disabled {
    background: ${Colors.fog_gray};
    color: ${Colors.monumental};
    border-color: ${Colors.fog_gray};
    opacity: 1;
  }

  input[aria-invalid="true"],
  [type="password"][aria-invalid="true"] {
    border-color: ${Colors.danger_red} !important;
  }
`;

const THIRTY_SECONDS = 30;
const ONE_SECOND_IN_MS = 1_000;
const MFA_FLAG = "release-mfa";
const FRONTEGG_FLAG = "release-frontegg-integration";
const USERNAME_FIELD_ID = "username";
const PASSWORD_FIELD_ID = "password";
const MFA_CODE = "code";
const INVALID_CODE_MESSAGE = "Code is expired or incorrect.";
const CHARACTER_AMOUNT = 6;

const FORM_TYPE = {
  PRELUDE: "prelude",
  CREDENTIALS: "credentials",
  MFA: "mfa",
  SSO: "sso",
};

const SpinStyled = styled(Spin)`
  background-color: transparent !important;
  margin: 0 auto;
  width: 100%;
  height: 33px;
  text-align: center;

  svg {
    width: 33px;
    height: 33px;
  }
`;

const LinkStyledEmailChange = styled(LinkStyled)`
  margin-top: 0;
  text-align: left;
`;

const StyledDiv = styled.div`
  display: grid;
  grid-template-rows: 1fr auto;
  align-items: center;
`;

const SubTitle = styled.h4`
  color: #404040;
  font-size: 0.9rem;
  font-weight: 400;
  margin-bottom: 0.5rem;
  text-align: center;
`;

const StyledHelpText = styled.div`
  color: #404040;
  font-size: 0.875rem;
  text-align: center;
  margin-top: 1rem;
`;

const LoginPage = ({ form, location, history }) => {
  const { appBrandingLogo, brandingOrgId } = useContext(AppBrandingContext);
  const [loading, setLoading] = useState(false);
  const [showSanctionLockScreen, setShowSanctionLockScreen] = useState(null);
  const [error, setError] = useState(null);
  const [lastUsedEmail, setLastUsedEmail] = useState(null);
  const [orgid, setOrgid] = useState(null);
  const [formType, setFormType] = useState(FORM_TYPE.PRELUDE);
  const redirectToFronteggLogin = useLoginWithRedirect();
  const [countDown, setCountDown] = useState(0);
  const [session, setSession] = useState(null);
  const [username, setUsername] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const { state, search } = location;
  const parsed = queryString.parse(search);
  const { email } = parsed;

  useEffect(() => {
    const { orgid: orgIdParam, ...rest } = queryString.parse(search);
    if (orgIdParam) {
      setOrgid(orgIdParam);
      history.replace({ search: queryString.stringify(rest) });
    }
  }, [history, search]);

  useEffect(() => {
    if (state?.from?.pathname?.includes("ssoredirect")) {
      // set some state so app can detect redirect after auth
      // assume we got redirected here because not logged in
      const relayState = state?.from?.pathname.split("/")[3];
      const SAMLRequest = state?.from?.pathname.split("/")[5];

      if (relayState && SAMLRequest) {
        sessionStorage.setItem("tmc-redirect", true);
        sessionStorage.setItem("relayState", relayState);
        sessionStorage.setItem("SAMLRequest", SAMLRequest);
      }
    }
  }, [state]);

  const onUsernameChangeHandler = async (inputValue) => {
    if (!inputValue) {
      Storage.setItem("lastUsedEmail", "");
      return;
    }

    if (!isValidEmail(inputValue)) {
      return;
    }
    Storage.setItem("lastUsedEmail", inputValue);
    setLastUsedEmail(inputValue);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const onUsernameChange = useCallback(
    _.debounce((e) => onUsernameChangeHandler(e.target.value), 500),
    [],
  );

  useEffect(() => {
    const lastUsedEmailInStorage = Storage.getItem("lastUsedEmail");

    if (email) {
      setLastUsedEmail(email);
      onUsernameChangeHandler(email);
    } else if (lastUsedEmailInStorage) {
      setLastUsedEmail(lastUsedEmailInStorage);
      onUsernameChangeHandler(lastUsedEmailInStorage);
    }
  }, [email, search]);

  const handleMagicLinkLogin = async ({ username: usrName }, orgID, isResend = false) => {
    try {
      if (isResend) {
        setResendLoading(true);
        setStatusMessage("Loading...");
      } else {
        setLoading(true);
      }
      setFormType(FORM_TYPE.MFA);

      const data = await API.magicLinkLogin(usrName, orgID);

      if (data.ChallengeParameters?.email) {
        setLastUsedEmail(data.ChallengeParameters.email);
        onUsernameChangeHandler(data.ChallengeParameters.email);
      }

      setSession(data.Session);
      setCountDown(THIRTY_SECONDS);
      const timer = setInterval(
        () =>
          setCountDown((current) => {
            if (current) {
              return current - 1;
            }
            clearInterval(timer);
            return 0;
          }),
        ONE_SECOND_IN_MS,
      );

      if (isResend) {
        setStatusMessage("Code sent successfully");
        setTimeout(() => setStatusMessage(""), 3000);
      }
    } catch (err) {
      setError(err.message);
      if (isResend) {
        setStatusMessage(`Error sending code: ${err.message}`);
        setTimeout(() => setStatusMessage(""), 5000);
      }
    } finally {
      if (isResend) {
        setResendLoading(false);
      } else {
        setLoading(false);
      }
    }
  };

  const handleSSOLogin = (orgID) => {
    setLoading(true);
    window.open(`${API_URL}/oauth/v3.0/saml/sso/login/${orgID}`, "_self");
  };

  const handleGoBackToLogin = () => {
    setShowSanctionLockScreen(null);
    setFormType(FORM_TYPE.PRELUDE);
  };

  const handleMagicLinkVerify = async (setAuth, code) => {
    try {
      setLoading(true);

      const token = await API.magicLinkVerify(lastUsedEmail, session, code);
      if (!token) return;
      if (token.errorCode === "InvalidCode") {
        setSession(token.session);
        throw new Error(INVALID_CODE_MESSAGE);
      }

      if (brandingOrgId) {
        const orgId = decode(token.access_token)["custom:orgid"];
        const subdomain = getSubdomainFromUrl();
        const isLocal = subdomain === "localhost";
        if (!isLocal && brandingOrgId !== orgId) {
          API.logout();
          throw new Error("Unable to log in");
        }
      }

      Storage.setItem("wasUserSignedInWithSSO", "false");
      setAuth({ variables: { isAuthenticated: true } });
    } catch (err) {
      window.console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchUserData = async (userEmail, orgID) => {
    try {
      setLoading(true);

      const [userInfo, featureFlags] = await Promise.all([
        API.getUserInfoByEmail(userEmail),
        API.getUserFeatureFlags(userEmail, orgID),
      ]);

      return { userInfo, featureFlags };
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialsLogin = async ({ username: usrName, password }, setAuth) => {
    try {
      setLoading(true);

      const token = await API.login(usrName, password, true, orgid);
      if (!token) return;
      if (brandingOrgId) {
        const orgId = decode(token.access_token)["custom:orgid"];
        const subdomain = getSubdomainFromUrl();
        const isLocal = subdomain === "localhost";
        if (!isLocal && brandingOrgId !== orgId) {
          await API.logout();
          throw new Error("Unable to log in");
        }
      }

      Storage.setItem("wasUserSignedInWithSSO", "false");
      setAuth({ variables: { isAuthenticated: true } });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e, setAuth) => {
    e.preventDefault();
    setError(null);

    form.validateFields(async (err, values) => {
      if (err) {
        return;
      }

      const emailSubmitted = form.getFieldValue(USERNAME_FIELD_ID);
      setUsername(emailSubmitted);

      if (formType === FORM_TYPE.PRELUDE) {
        const { userInfo, featureFlags } = await fetchUserData(emailSubmitted, orgid);

        const shouldApplyAccessBlackout = featureFlags["kill-switch-user-access-blackout"];
        if (shouldApplyAccessBlackout) {
          Notifier.notification({
            type: "info",
            description: userAccessBlackoutText,
            duration: 20,
          });

          return;
        }

        const shouldSanctionLock =
          featureFlags["kill-switch-user-sanction-lock"] ||
          (featureFlags["kill-switch-user-sanction-pending-verification"] &&
            !featureFlags["release-user-sanction-info-request"]);
        if (shouldSanctionLock) {
          setShowSanctionLockScreen({
            isSanctionLocked: featureFlags["kill-switch-user-sanction-lock"],
          });

          return;
        }

        const isDecommissionedOrg = featureFlags["kill-switch-decommissioned-org"];
        if (isDecommissionedOrg && isDecommissionedOrg.enabled && isDecommissionedOrg.message) {
          Notifier.notification({
            type: "info",
            description: isDecommissionedOrg.message,
            duration: 20,
          });

          return;
        }

        if (featureFlags[FRONTEGG_FLAG]) {
          redirectToFronteggLogin({
            login_hint: emailSubmitted,
          });

          return;
        }

        if (userInfo.isSSOEnabled) {
          handleSSOLogin(userInfo.orgID);
          return;
        }

        if (featureFlags[MFA_FLAG]) {
          await handleMagicLinkLogin({ username: emailSubmitted }, orgid);
          return;
        }

        if (featureFlags?.status === 403 && featureFlags?.err) {
          setError(featureFlags.err);
          return;
        }

        setFormType(FORM_TYPE.CREDENTIALS);
        return;
      }

      if (formType === FORM_TYPE.CREDENTIALS) {
        await handleCredentialsLogin(values, setAuth);
      }
    });
  };

  const handleSubmitCode = (setAuth, code) => {
    form.validateFields(async (err) => {
      if (err) {
        return;
      }

      await handleMagicLinkVerify(setAuth, code);
    });
  };

  // Vitest only supports import.meta.env variables starting with VITE_
  // https://vite.dev/guide/env-and-mode.html#env-variables
  // https://github.com/vitest-dev/vitest/issues/1148
  const version = import.meta.env.REACT_APP_VERSION?.slice(0, 5) || "";

  const renderPasswordInput = () => (
    <>
      <Form.Field
        as={InputPassword}
        options={{
          id: PASSWORD_FIELD_ID,
          rules: [
            {
              required: true,
              message: "Please enter your password",
            },
          ],
        }}
        item={{
          label: "Password",
          form,
        }}
        element={{
          name: PASSWORD_FIELD_ID,
          size: "large",
          autoComplete: "current-password",
        }}
      />
      <LinkStyledEmailChange id="forgot-password" to={Routes.FORGOT_PASSWORD}>
        Forgot Password?
      </LinkStyledEmailChange>
    </>
  );

  const renderUsernameInput = () => (
    <StyledDiv>
      <Form.Field
        as={Input}
        options={{
          id: USERNAME_FIELD_ID,
          initialValue: lastUsedEmail,
          rules: [
            {
              required: true,
              message: "Please enter your email address",
            },
          ],
        }}
        item={{
          label: "Email",
          form,
        }}
        element={{
          name: USERNAME_FIELD_ID,
          type: "email",
          size: "large",
          autoFocus: true,
          disabled: formType === FORM_TYPE.CREDENTIALS,
          autoComplete: "username email",
          onChange: (e) => {
            e.persist();
            onUsernameChange(e);
          },
        }}
      />
      {formType === FORM_TYPE.CREDENTIALS && (
        <LinkStyledEmailChange
          id="change-email"
          onClick={() => {
            window.open(window.location.href, "_self");
          }}
        >
          Change Email?
        </LinkStyledEmailChange>
      )}
    </StyledDiv>
  );

  const renderActionButton = () => {
    return (
      <LoginBtn
        id="login-btn"
        type="primary"
        size="large"
        block
        loading={loading}
        htmlType="submit"
      >
        {formType === FORM_TYPE.CREDENTIALS ? "Log in" : "Next"}
      </LoginBtn>
    );
  };

  const renderLoginForm = (setAuth) => {
    return (
      <>
        <Title as="h4">Welcome</Title>
        {error && <AlertStyled message={error} type="error" showIcon />}

        <StyledFormOverride onSubmit={(e) => handleSubmit(e, setAuth)} hideRequiredMark>
          {renderUsernameInput()}
          {formType === FORM_TYPE.CREDENTIALS && renderPasswordInput()}
          {renderActionButton()}
        </StyledFormOverride>
        <div style={{ textAlign: "center" }}>
          <LinkA11y id="forgot-password-link" tabIndex={0} href={Routes.CX_SUPPORT}>
            <span>Need help signing in?</span>
          </LinkA11y>
        </div>
      </>
    );
  };

  const renderCodeValidationForm = (setAuth) => (
    <>
      <Title as="h4">We emailed you a code</Title>
      <SubTitle as="h4">Please enter the verification code sent to:</SubTitle>
      <EmailText>
        {username}
        <PenLineButton
          aria-label="Change email"
          onClick={() => {
            setFormType(FORM_TYPE.PRELUDE);
            setError(null);
          }}
        >
          <PenLineIcon className="text-neutrals-600" aria-hidden="true" />
        </PenLineButton>
      </EmailText>
      {error === MAX_LOGIN_ATTEMPTS_MESSAGE ? (
        <AlertStyled message={error} type="error" showIcon />
      ) : (
        <>
          <div aria-busy={loading || resendLoading} aria-live="polite" role="status">
            <VisuallyHidden>{statusMessage}</VisuallyHidden>
          </div>
          {loading ? (
            <div role="status" aria-label="Loading verification code form">
              <SpinStyled {...{ loadingOutlined: asyncProgressSpin }} aria-hidden="true" />
              <VisuallyHidden>Loading...</VisuallyHidden>
            </div>
          ) : (
            <StyledFormOverride onSubmit={(e) => e.preventDefault()} hideRequiredMark>
              <Form.Field
                as={OTPInput}
                options={{
                  id: MFA_CODE,
                }}
                item={{
                  form,
                }}
                element={{
                  characterAmount: CHARACTER_AMOUNT,
                  error,
                  loading,
                  onChange: (value) => {
                    setError(null);

                    const valueWithoutSpaces = value.replace(/\s/g, "");
                    if (valueWithoutSpaces.length === CHARACTER_AMOUNT) {
                      handleSubmitCode(setAuth, valueWithoutSpaces);
                    }
                  },
                }}
              />
            </StyledFormOverride>
          )}
          <StyledHelpText>
            <LinkStyled2
              id="resend-mfa-code"
              disabled={resendLoading || !!countDown}
              aria-disabled={resendLoading || !!countDown}
              onClick={() =>
                !resendLoading && !countDown && handleMagicLinkLogin({ username }, orgid, true)
              }
            >
              {resendLoading ? "Sending..." : "Resend code"}&nbsp;
              {countDown ? `in ${countDown} second${countDown > 1 ? "s" : ""}` : ""}
            </LinkStyled2>
            &nbsp;|&nbsp;Need help?&nbsp;
            <LinkStyled2 href={Routes.CX_SUPPORT}>Contact support</LinkStyled2>
          </StyledHelpText>
        </>
      )}
    </>
  );

  if (showSanctionLockScreen) {
    return (
      <SanctionLockScreen
        isSanctionLocked={showSanctionLockScreen.isSanctionLocked}
        handleGoBackToLogin={handleGoBackToLogin}
      />
    );
  }

  return (
    <CenteredPageTemplate>
      <Wrapper>
        {appBrandingLogo ? (
          <LogoWrapper>
            <ABLogo src={appBrandingLogo} alt="App Branding Logo" />
          </LogoWrapper>
        ) : (
          <CenterLogoStyled role="img" aria-label="Center" />
        )}
        <InnerWrapper>
          <Mutation mutation={SET_AUTH} ignoreResults>
            {(setAuth) => (
              <>
                {formType === FORM_TYPE.MFA
                  ? renderCodeValidationForm(setAuth)
                  : renderLoginForm(setAuth)}
              </>
            )}
          </Mutation>
        </InnerWrapper>
        <Version>Center ID v. ({version})</Version>
      </Wrapper>
    </CenteredPageTemplate>
  );
};

LoginPage.propTypes = {
  form: PropTypes.object,
  location: PropTypes.object,
  history: PropTypes.object,
};

export default Form.create()(LoginPage);
