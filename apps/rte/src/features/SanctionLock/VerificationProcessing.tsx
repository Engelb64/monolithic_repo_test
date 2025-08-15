import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { Button, Card, Text } from "@core/ui";

import LockedScreenIcon from "../../assets/imgs/pending-verification.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import API from "../../services/rest/api";
import { CenterLogoStyled, Version } from "../LoginPage/styles";

const { MOBILE } = MQBreakPoints;

export const SanctionLockIconStyled = styled(LockedScreenIcon)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

const handleGoBackToLogin = async () => {
  window.location.reload();
  await API.logout();
};

const VerificationProcessing = () => {
  const isMobile = useMediaQuery({
    query: MOBILE.query,
  });

  const version = import.meta.env.REACT_APP_VERSION?.slice(0, 5) || "";
  return (
    <CenteredPageTemplate>
      {!isMobile && <CenterLogoStyled role="img" aria-label="Center" />}
      <Card size="large" className={`${isMobile ? "" : "w-[544px]"}`}>
        {isMobile && <CenterLogoStyled role="img" aria-label="Center" />}
        <div className="pb-4 text-center">
          <Text variant="h1" weight="bold">
            Thank you for verifying!
          </Text>
          <SanctionLockIconStyled role="img" aria-label="Center" />
          <Text variant="medium" color="text-500" className="pb-1 text-justify">
            Your request for access to Center is being processed. You will receive an e-mail
            notification once the verification process has been completed.
          </Text>
          <Button
            onClick={handleGoBackToLogin}
            size="large"
            text="Back to Login"
            className="mt-8 w-full p-8"
          />
        </div>
        <p className="text-center text-md">
          Need help? <a href="https://getcenter.my.site.com/s/contactsupport">Contact support</a>
        </p>
        {isMobile && <Version>Center ID v. ({version})</Version>}{" "}
      </Card>
      {!isMobile && <Version>Center ID v. ({version})</Version>}{" "}
    </CenteredPageTemplate>
  );
};

export default VerificationProcessing;
