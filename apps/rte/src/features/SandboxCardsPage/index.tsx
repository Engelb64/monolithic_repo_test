import { useCallback } from "react";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import PageTitle from "../../components/PageTitle";
import { SANDBOX_TOOLS } from "../../utils/routes";
import UsersPage from "../UsersPage";

const Wrapper = styled.div`
  display: flex;
  justify-content: center;

  & > div {
    align-self: center;
    max-width: 1600px;
    width: 100%;
    padding-top: 1.5rem;
  }
`;

const SandboxCardsPage = () => {
  const history = useHistory();

  const handleGoBack = useCallback(() => {
    history.push(SANDBOX_TOOLS);
  }, [history]);

  return (
    <Wrapper>
      <div>
        <PageTitle goBack={handleGoBack} goBackTitle="Sandbox Tools">
          Cards
        </PageTitle>
        <UsersPage isInSandboxTools />
      </div>
    </Wrapper>
  );
};

export default SandboxCardsPage;
