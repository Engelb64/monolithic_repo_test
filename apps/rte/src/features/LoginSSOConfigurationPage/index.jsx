import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";

import { Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import ComponentError from "../../components/ComponentError";
import API from "../../services/rest/api";
import LoginOptions from "./components/LoginOptions";
import { Body, Wrapper } from "./styledComponents";

const LoginSSOConfigurationPage = ({ authUser: { toggles, organization } }) => {
  const [loginSettings, setLoginSettings] = useState(null);
  const [spPublicCert, setSpPublicCert] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditMode, setIsEditMode] = useState(false);
  const [error, setError] = useState(null);

  const fetchSpPublicCert = useCallback(async () => {
    const orgID = organization?.ID;
    const data = await API.getSpPublicCert(orgID);
    setSpPublicCert(data.publicCertificate);
  }, [setSpPublicCert, organization]);

  const fetchLoginSettings = useCallback(async () => {
    const data = await API.getLoginSettings();
    setLoginSettings(data);
  }, [setLoginSettings]);

  useEffect(() => {
    if (loginSettings && spPublicCert) {
      setIsLoading(false);
    }
  }, [loginSettings, spPublicCert]);

  useEffect(() => {
    fetchLoginSettings().catch((err) => setError(err));
    fetchSpPublicCert().catch((err) => setError(err));
  }, [fetchLoginSettings, fetchSpPublicCert]);

  if (error) return <ComponentError size="large" />;

  if (isLoading) {
    return <div>Loading...</div>;
  }

  return (
    <Wrapper>
      <Wrapper.Title>Login/SSO</Wrapper.Title>
      <Spin spinning={isLoading}>
        <Wrapper.Body isLoading={isLoading}>
          <Body.LoginOptions>
            <LoginOptions
              loginSettings={loginSettings}
              spPublicCert={spPublicCert}
              isEditMode={isEditMode}
              setIsEditMode={setIsEditMode}
              fetchLoginSettings={fetchLoginSettings}
            />
          </Body.LoginOptions>
        </Wrapper.Body>
      </Spin>
    </Wrapper>
  );
};

LoginSSOConfigurationPage.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(LoginSSOConfigurationPage);
