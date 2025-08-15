import { PureComponent } from "react";
import PropTypes from "prop-types";
import queryString from "query-string";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import media from "styled-media-query";

import Colors from "@core/ui-legacy/themes/colors";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import CreatePasswordForm from "./CreatePasswordForm";
import CreatePasswordLinkInvalid from "./CreatePasswordLinkInvalid";

// TODO: Much of the code in this feature is shared with ResetPassword flow and could be refactored to make reusable

const Wrapper = styled.div`
  max-width: 28.5rem;
  width: 100%;
`;

const InnerWrapper = styled.div`
  background-color: ${Colors.white};
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%) !important;
  padding: 1.625rem 2.875rem !important;
  width: 456px;
  min-height: 456px;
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

class CreatePasswordPage extends PureComponent {
  renderCardContent = () => {
    const { location, history } = this.props;
    const routerProps = { history };
    const { code, loginid } = queryString.parse(location.search);
    // API requires ?code to be able to reset password
    if (!code) {
      return <CreatePasswordLinkInvalid {...routerProps} />;
    }
    return <CreatePasswordForm {...routerProps} code={code} loginID={loginid} />;
  };

  render() {
    return (
      <CenteredPageTemplate>
        <Wrapper>
          <LogoStyled role="img" aria-label="Center" />
          <InnerWrapper>{this.renderCardContent()}</InnerWrapper>
        </Wrapper>
      </CenteredPageTemplate>
    );
  }
}

CreatePasswordPage.propTypes = {
  location: PropTypes.object,
  history: PropTypes.object,
};

export default withRouter(CreatePasswordPage);
