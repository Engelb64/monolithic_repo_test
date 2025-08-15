import { PureComponent } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Heading, Wizard } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import ChangePasswordForm from "./ChangePasswordForm";
import ConfirmCurrentPasswordForm from "./ConfirmCurrentPasswordForm";

const Wrapper = styled.div`
  max-width: 26.25rem;
  width: 100%;
`;

const InnerWrapper = styled.div`
  background-color: ${Colors.white};
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%) !important;
  padding: 1.625rem 2.875rem !important;
  width: 420px;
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

const Title = styled(Heading)`
  text-align: center;
  margin: 0;
  margin-bottom: 1.125rem;
`;

class ChangePasswordPage extends PureComponent {
  render() {
    const { location, history, authUser } = this.props;
    const routerProps = {
      location,
      history,
    };
    return (
      <CenteredPageTemplate>
        <Wrapper>
          <LogoStyled role="img" aria-label="Center" />
          <InnerWrapper>
            <Title as="h4">Change Password</Title>
            <Wizard initialStep={0}>
              {[
                {
                  content: (
                    <ConfirmCurrentPasswordForm {...routerProps} loginID={authUser?.loginID} />
                  ),
                },
                {
                  content: <ChangePasswordForm {...routerProps} userID={authUser?.ID} />,
                },
              ]}
            </Wizard>
          </InnerWrapper>
        </Wrapper>
      </CenteredPageTemplate>
    );
  }
}

ChangePasswordPage.propTypes = {
  authUser: PropTypes.object,
  location: PropTypes.object,
  history: PropTypes.object,
};

export default withAuthUser(ChangePasswordPage);
