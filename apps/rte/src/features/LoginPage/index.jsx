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
  LinkStyled2,
  LoginBtn,
  LogoWrapper,
  PenLineButton,
  StyledForm,
  StyledHelpText,
  SubTitle,
  Title,
  Version,
  Wrapper,
} from "./styles";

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

  const onUsernameChange = useCallback(
    _.debounce((e) => {
      onUsernameChangeHandler(e.target.value);
    }, 500),
    [orgid],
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

  const handleMagicLinkLogin = async ({ username: usrName }, orgID) => {
    try {
      setLoading(true);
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
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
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
        const shouldSanctionLock =
          featureFlags["kill-switch-user-sanction-lock"] ||
          (featureFlags["kill-switch-user-sanction-pending-verification"] &&
            !featureFlags["release-user-sanction-info-request"]);
        if (shouldApplyAccessBlackout) {
          Notifier.notification({
            type: "info",
            description: userAccessBlackoutText,
            duration: 20,
          });

          return;
        }
        if (shouldSanctionLock) {
          setShowSanctionLockScreen({
            isSanctionLocked: featureFlags["kill-switch-user-sanction-lock"],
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

        <StyledForm onSubmit={(e) => handleSubmit(e, setAuth)} hideRequiredMark>
          {renderUsernameInput()}
          {formType === FORM_TYPE.CREDENTIALS && renderPasswordInput()}
          {renderActionButton()}
        </StyledForm>
        <LinkStyled id="forgot-password-link" href={Routes.CX_SUPPORT}>
          Need help signing in?
        </LinkStyled>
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
          onClick={() => {
            setFormType(FORM_TYPE.PRELUDE);
            setError(null);
          }}
        >
          <PenLineIcon className="text-neutrals-600" />
        </PenLineButton>
      </EmailText>
      {error === MAX_LOGIN_ATTEMPTS_MESSAGE ? (
        <AlertStyled message={error} type="error" showIcon />
      ) : (
        <>
          {loading ? (
            <SpinStyled {...{ loadingOutlined: asyncProgressSpin }} />
          ) : (
            <StyledForm onSubmit={(e) => e.preventDefault()} hideRequiredMark>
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
            </StyledForm>
          )}
          <StyledHelpText>
            <LinkStyled2
              id="resend-mfa-code"
              disabled={loading || !!countDown}
              onClick={() => handleMagicLinkLogin({ username }, orgid)}
            >
              Resend code&nbsp;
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
