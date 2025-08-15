import { PureComponent } from "react";
import PropTypes from "prop-types";
import queryString from "query-string";
import styled from "styled-components";

import { Alert, Button, Form, InputPassword } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import API from "../../services/rest/api";
import * as Routes from "../../utils/routes";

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

const CancelBtn = styled(Button)`
  span {
    color: ${Colors.monumental} !important;
  }
`;

class ConfirmCurrentPasswordForm extends PureComponent {
  state = { loading: false, error: null };

  handleSubmit = (e) => {
    const { form } = this.props;
    e.preventDefault();
    form.validateFields((err, { password }) => {
      if (!err) {
        this.confirmPassword(password);
      }
    });
  };

  confirmPassword = (password) => {
    const { loginID, nextStep } = this.props;
    this.setState({ loading: true });
    API.login(loginID, password)
      .then((auth) => {
        nextStep({ token: auth.access_token });
      })
      .catch(() => {
        this.setState({
          error: "Could not confirm your current password. Please verify and try again.",
          loading: false,
        });
      });
  };

  handleCancelChangePassword = () => {
    const { location, history } = this.props;
    const { origin } = queryString.parse(location.search);
    history.push(origin || Routes.HOME);
  };

  render() {
    const { loading, error } = this.state;
    const { form } = this.props;
    return (
      <>
        <Subtitle>Enter your current password.</Subtitle>
        {error && <AlertStyled message={error} type="error" showIcon />}
        <Form onSubmit={this.handleSubmit} hideRequiredMark>
          <Form.Field
            as={InputPassword}
            options={{
              id: "password",
              rules: [
                {
                  required: true,
                  message: "Please enter your current password",
                },
              ],
            }}
            item={{
              label: "Current Password",
              autoFocus: true,
              form,
            }}
            element={{
              name: "password",
              size: "large",
              autoComplete: "current-password",
            }}
          />
          <NextBtn
            id="next-change-password-btn"
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loading}
          >
            Next
          </NextBtn>
          <CancelBtn
            id="cancel-change-password-btn"
            type="secondary"
            onClick={this.handleCancelChangePassword}
            size="large"
            block
          >
            Cancel
          </CancelBtn>
        </Form>
      </>
    );
  }
}

ConfirmCurrentPasswordForm.propTypes = {
  form: PropTypes.object,
  location: PropTypes.object,
  history: PropTypes.object,
  loginID: PropTypes.string.isRequired,
  nextStep: PropTypes.func,
};

export default Form.create()(ConfirmCurrentPasswordForm);
