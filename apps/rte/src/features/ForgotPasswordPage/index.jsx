import PropTypes from "prop-types";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import media from "styled-media-query";

import { Wizard } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import ForgotPasswordConfirmation from "./ForgotPasswordConfirmation";
import ForgotPasswordForm from "./ForgotPasswordForm";

const Wrapper = styled.div`
  max-width: 28.5rem;
  width: 100%;
`;

const InnerWrapper = styled.div`
  background-color: ${Colors.white};
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%) !important;
  padding: 1.625rem 2.875rem !important;
  width: 456px;
  min-height: 300px;
  ${media.lessThan("medium")`
    width: inherit;
    margin: 0 0.5rem !important;
    padding: 1.625rem 0 !important;
  `};
`;

const LogoStyled = styled(Logo)`
  width: 100%;
  height: 2.5rem;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

const ForgotPasswordPage = (props) => {
  const { history } = props;
  const routerProps = {
    history,
  };
  return (
    <CenteredPageTemplate>
      <Wrapper>
        <LogoStyled role="img" aria-label="Center" />
        <InnerWrapper>
          <Wizard initialStep={0}>
            {[
              {
                content: <ForgotPasswordForm {...routerProps} />,
              },
              {
                content: <ForgotPasswordConfirmation />,
              },
            ]}
          </Wizard>
        </InnerWrapper>
      </Wrapper>
    </CenteredPageTemplate>
  );
};

ForgotPasswordPage.propTypes = {
  history: PropTypes.object,
};

export default withRouter(ForgotPasswordPage);
