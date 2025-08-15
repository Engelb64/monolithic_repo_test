import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading } from "@core/ui-legacy";

import Link from "../../components/Link";

const LinkStyled = styled(Link)`
  display: inline;
  text-align: center;
  margin-top: 1.625rem;
`;

const Wrapper = styled.div`
  padding-top: 6.25rem;
`;

const Title = styled(Heading)`
  text-align: center;
  margin: 0;
  margin-bottom: 1.125rem;
`;

const Subtitle = styled.p`
  text-align: center;
`;

const Email = styled.span`
  font-weight: 700;
`;

const ForgotPasswordConfirmation = (props) => {
  const {
    data: { email },
    previousStep,
  } = props;
  return (
    <Wrapper>
      <Title as="h4">
        <span role="img" aria-label="Envelope">
          ✉️
        </span>
        Reset link sent!
      </Title>
      <Subtitle>
        Check your <Email>{email}</Email> inbox for instructions on how to reset your password.
      </Subtitle>
      <Subtitle>
        Wrong email address? Please{" "}
        <LinkStyled onClick={() => previousStep()}>re-enter email address</LinkStyled>.
      </Subtitle>
    </Wrapper>
  );
};

ForgotPasswordConfirmation.propTypes = {
  data: PropTypes.shape({
    email: PropTypes.string.isRequired,
  }),
  previousStep: PropTypes.func,
};

export default ForgotPasswordConfirmation;
