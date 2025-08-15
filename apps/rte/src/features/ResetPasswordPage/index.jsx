import { PureComponent } from "react";
import moment from "moment";
import PropTypes from "prop-types";
import queryString from "query-string";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import media from "styled-media-query";

import Colors from "@core/ui-legacy/themes/colors";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import ResetPasswordForm from "./ResetPasswordForm";
import ResetPasswordLinkExpired from "./ResetPasswordLinkExpired";
import ResetPasswordLinkInvalid from "./ResetPasswordLinkInvalid";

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

class ResetPasswordPage extends PureComponent {
  renderCardContent = () => {
    const { location, history } = this.props;
    const routerProps = { history };
    const { code, expiry = null } = queryString.parse(location.search);
    const expiryMoment = moment(expiry);
    const isExpiryValid = expiryMoment.isValid();
    // API requires ?code query param and valid expiry time to be able to reset password
    if (!(code && isExpiryValid)) {
      return <ResetPasswordLinkInvalid {...routerProps} />;
    }
    // Add 1-minute buffer for user to submit form from expiry time
    const expiryDatetime = expiryMoment.add(-1, "m");
    const isLinkExpired = moment.utc().isAfter(expiryDatetime);
    if (isLinkExpired) {
      return <ResetPasswordLinkExpired {...routerProps} />;
    }
    return <ResetPasswordForm {...routerProps} code={code} />;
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

ResetPasswordPage.propTypes = {
  location: PropTypes.object,
  history: PropTypes.object,
};

export default withRouter(ResetPasswordPage);
