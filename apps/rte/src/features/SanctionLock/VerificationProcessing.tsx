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
      {!isMobile && <CenterLogoStyled role="img" aria-label="Center application logo" />}
      <Card size="large" className={`${isMobile ? "" : "w-[544px]"}`}>
        {isMobile && <CenterLogoStyled role="img" aria-label="Center application logo" />}
        <div className="pb-4 text-center">
          <Text variant="h1" weight="bold">
            Thank you for verifying!
          </Text>
          <SanctionLockIconStyled role="img" aria-label="Verification processing illustration" />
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
          Need help?{" "}
          <a
            href="https://getcenter.my.site.com/s/contactsupport"
            className="inline-flex items-center border-none bg-transparent font-bold underline outline-none transition focus:rounded focus:bg-gray-100 focus:no-underline focus:shadow focus:ring-2 focus:ring-blue-600"
          >
            <span className="font-bold underline focus:underline">Contact support</span>
            <span aria-hidden="true" className="ml-1 flex items-center align-middle">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="inline-block align-middle"
              >
                <path
                  d="M12 3C7.03 3 3 7.03 3 12v5a2 2 0 002 2h3v-7H5v-1c0-3.86 3.14-7 7-7s7 3.14 7 7v1h-3v7h3a2 2 0 002-2v-5c0-4.97-4.03-9-9-9z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <span
              className="absolute inset-x-0 -bottom-1 h-1 bg-blue-600 opacity-0 focus:opacity-100"
              aria-hidden="true"
            />
          </a>
        </p>
        {isMobile && <Version>Center ID v. ({version})</Version>}{" "}
      </Card>
      {!isMobile && <Version>Center ID v. ({version})</Version>}{" "}
    </CenteredPageTemplate>
  );
};

export default VerificationProcessing;
