import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Heading } from "@core/ui-legacy";

import * as Routes from "../../utils/routes";

const Title = styled(Heading)`
  text-align: center;
  margin: 0;
  margin-bottom: 1.125rem;
`;

const Subtitle = styled.p`
  text-align: center;
`;

const SendNewLinkBtn = styled(Button)`
  margin: 0.75rem 0 !important;
  font-weight: 700 !important;
`;

const CreatePasswordLinkExpired = (props) => {
  const handleSendNewLink = () => {
    const { history } = props;
    history.push(Routes.FORGOT_PASSWORD);
  };

  return (
    <>
      <Title as="h4">Create password link invalid</Title>
      <Subtitle>Please check your email and try again or request a new link to be sent.</Subtitle>
      <SendNewLinkBtn
        id="send-new-create-password-btn"
        type="primary"
        size="large"
        block
        onClick={handleSendNewLink}
      >
        Send a new link
      </SendNewLinkBtn>
    </>
  );
};

CreatePasswordLinkExpired.propTypes = {
  history: PropTypes.object,
};

export default CreatePasswordLinkExpired;
