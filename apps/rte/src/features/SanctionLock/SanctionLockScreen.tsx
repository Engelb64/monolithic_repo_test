import { useContext } from "react";
import styled from "styled-components";

import { Button, Text } from "@core/ui";

import { AppBrandingContext } from "../../AppBranding";
import LockedScreen from "../../assets/imgs/locked-screen-icon.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import { ABLogo, CenterLogoStyled, LogoWrapper } from "../LoginPage/styles";

export const SanctionLockIconStyled = styled(LockedScreen)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

const SanctionLockScreen = ({
  handleGoBackToLogin,
  isSanctionLocked,
}: {
  handleGoBackToLogin: () => void;
  isSanctionLocked: boolean;
}) => {
  const { appBrandingLogo } = useContext(AppBrandingContext);

  return (
    <CenteredPageTemplate>
      {appBrandingLogo ? (
        <LogoWrapper>
          <ABLogo src={appBrandingLogo} alt="App Branding Logo" />
        </LogoWrapper>
      ) : (
        <CenterLogoStyled role="img" aria-label="Center" />
      )}
      <div className="pb-4 text-center">
        <SanctionLockIconStyled role="img" aria-label="Center" />
        {isSanctionLocked ? (
          <>
            <Text variant="h1" color="text-500" className="pb-1">
              Your Center access cannot be granted at this time.
            </Text>
            <span>Please contact your program administrator if you have any questions.</span>
          </>
        ) : (
          <>
            <Text variant="h1" color="text-500" className="pb-1">
              Sorry, you are unable to log in at this time.
            </Text>
            <span>
              Please contact our{" "}
              <a href="https://getcenter.my.site.com/s/contactsupport">support team</a> for more
              information.
            </span>
          </>
        )}
      </div>
      <Button onClick={handleGoBackToLogin} size="large" text="Back to Login" className="m-4 p-8" />
    </CenteredPageTemplate>
  );
};

export default SanctionLockScreen;
