import { useContext } from "react";
import styled from "styled-components";

import { Button, Text } from "@core/ui";

import { AppBrandingContext } from "../../AppBranding";
import LockedScreen from "../../assets/imgs/locked-screen-icon.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import API from "../../services/rest/api";
import { ABLogo, CenterLogoStyled, LogoWrapper } from "../LoginPage/styles";

export const SanctionLockIconStyled = styled(LockedScreen)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

export type SanctionLockScreenCustomProps = {
  type: "region-blocked" | "sanction-rejected" | "incremental-info-collected" | "validation-error";
};

const handleGoBackToLogin = async () => {
  await API.logout();
};

const handleContactSupport = () => {
  window.open("https://getcenter.my.site.com/s/contactsupport", "_blank");
};

const SanctionLockScreenCustom: React.FC<SanctionLockScreenCustomProps> = ({ type }) => {
  const { appBrandingLogo } = useContext(AppBrandingContext);

  const getTitle = () => {
    switch (type) {
      case "region-blocked":
        return "Your Center access cannot be granted at this time.";
      case "sanction-rejected":
        return "Your Center access cannot be granted at this time.";
      case "incremental-info-collected":
        return "Sorry, you are unable to log in at this time.";
      case "validation-error":
        return "Sorry, you are unable to log in at this time.";
      default:
        return "";
    }
  };

  const getDescription = () => {
    switch (type) {
      case "region-blocked":
        return "Please contact your program administrator if you have any questions.";
      case "sanction-rejected":
        return "Please contact your program administrator if you have any questions.";
      case "incremental-info-collected":
        return (
          <>
            Please contact{" "}
            <button
              onClick={handleContactSupport}
              className="cursor-pointer border-none bg-transparent text-blue-600 underline"
            >
              our support team
            </button>{" "}
            for more information.
          </>
        );
      case "validation-error":
        return (
          <>
            Please contact{" "}
            <button
              onClick={handleContactSupport}
              className="cursor-pointer border-none bg-transparent text-blue-600 underline"
            >
              our support team
            </button>{" "}
            for more information.
          </>
        );
      default:
        return "";
    }
  };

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
        <Text variant="h1" color="text-500" className="pb-1">
          {getTitle()}
        </Text>
        <span>{getDescription()}</span>
      </div>
      <Button onClick={handleGoBackToLogin} size="large" text="Back to Login" className="m-4 p-8" />
    </CenteredPageTemplate>
  );
};

export default SanctionLockScreenCustom;
