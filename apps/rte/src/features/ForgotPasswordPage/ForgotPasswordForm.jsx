import { PureComponent } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Alert, Button, Form, Heading, Input } from "@core/ui-legacy";

import Link from "../../components/Link";
import API, { API_URL } from "../../services/rest/api";
import * as Routes from "../../utils/routes";

const LinkStyled = styled(Link)`
  display: block;
  text-align: center;
  margin-top: 1.625rem;
`;

const Title = styled(Heading)`
  text-align: center;
  margin: 0;
  margin-bottom: 1.125rem;
`;

const Subtitle = styled.p`
  text-align: center;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const NextBtn = styled(Button)`
  margin: 0.75rem 0 !important;
  font-weight: 700 !important;
`;

class ForgotPasswordForm extends PureComponent {
  state = { loading: false, error: null };

  handleSubmit = (e) => {
    const { form } = this.props;
    e.preventDefault();
    form.validateFields(async (err, { email }) => {
      if (err) return;

      this.setState({ loading: true });
      const userInfo = await API.getUserInfoByEmail(email);
      if (userInfo.isSSOEnabled) {
        setTimeout(() =>
          window.open(`${API_URL}/oauth/v3.0/saml/sso/login/${userInfo.orgID}`, "_self"),
        );
      } else {
        this.forgotPassword(email);
      }
    });
  };

  forgotPassword = (email) => {
    const { nextStep } = this.props;
    API.forgotPassword(email)
      .then(() => {
        nextStep({ email });
      })
      .catch((err) => {
        this.setState({
          error: err.message,
          loading: false,
        });
      });
  };

  render() {
    const { loading, error } = this.state;
    const { form } = this.props;
    return (
      <>
        <Title as="h4">Let us help you</Title>
        <Subtitle>
          We&apos;ll check what method your organization uses to sign into Center.
        </Subtitle>
        {error && <AlertStyled message={error} type="error" showIcon />}
        <Form onSubmit={this.handleSubmit} hideRequiredMark>
          <Form.Field
            as={Input}
            options={{
              id: "email",
              rules: [
                {
                  required: true,
                  message: "Please enter a valid email address",
                },
              ],
            }}
            item={{
              label: "Email",
              autoFocus: true,
              form,
            }}
            element={{
              name: "email",
              type: "email",
              size: "large",
              placeholder: "email@example.com",
              autoComplete: "username email",
            }}
          />
          <NextBtn
            id="send-reset-password-link-btn"
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loading}
          >
            Continue
          </NextBtn>
          <LinkStyled id="back-to-login-btn" to={Routes.LOGIN}>
            Back
          </LinkStyled>
        </Form>
      </>
    );
  }
}

ForgotPasswordForm.propTypes = {
  form: PropTypes.object,
  nextStep: PropTypes.func,
};

export default Form.create()(ForgotPasswordForm);
