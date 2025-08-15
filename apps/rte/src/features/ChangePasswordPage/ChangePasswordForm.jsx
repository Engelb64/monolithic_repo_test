import { PureComponent } from "react";
import PropTypes from "prop-types";
import queryString from "query-string";
import styled from "styled-components";

import { Alert, Button, Form, InputPassword } from "@core/ui-legacy";

import API from "../../services/rest/api";
import * as Routes from "../../utils/routes";

const Subtitle = styled.p`
  text-align: center;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const ChangePasswordBtn = styled(Button)`
  margin: 0.75rem 0 !important;
  font-weight: 700 !important;
`;

class ChangePasswordForm extends PureComponent {
  state = { loading: false, error: null };

  handleSubmit = (e) => {
    const { form } = this.props;
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err) {
        const { password, confirmPassword } = values;
        if (password === confirmPassword) {
          this.changePassword(values);
        } else {
          this.setState({
            error: "Passwords do not match.",
          });
        }
      }
    });
  };

  changePassword = ({ password }) => {
    const {
      location,
      history,
      userID,
      data: { token },
    } = this.props;
    this.setState({ loading: true });
    API.changePassword(userID, password, token)
      .then(() => {
        const { origin } = queryString.parse(location.search);
        history.push(origin || Routes.HOME);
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
        <Subtitle>Create your new password.</Subtitle>
        {error && <AlertStyled message={error} type="error" showIcon />}
        <Form onSubmit={this.handleSubmit} hideRequiredMark>
          <Form.Field
            as={InputPassword}
            options={{
              id: "password",
              rules: [
                {
                  required: true,
                  message: "Please enter a new password",
                },
              ],
            }}
            item={{
              label: "Create A New Password",
              autoFocus: true,
              form,
            }}
            element={{
              name: "password",
              size: "large",
              autoComplete: "new-password",
            }}
          />
          <Form.Field
            as={InputPassword}
            options={{
              id: "confirmPassword",
              rules: [
                {
                  required: true,
                  message: "Please confirm your new password",
                },
              ],
            }}
            item={{
              label: "Confirm New Password",
              form,
            }}
            element={{
              name: "confirmPassword",
              size: "large",
              autoComplete: "new-password",
            }}
          />
          <ChangePasswordBtn
            id="change-password-btn"
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loading}
          >
            Change My Password
          </ChangePasswordBtn>
        </Form>
      </>
    );
  }
}

ChangePasswordForm.propTypes = {
  form: PropTypes.object,
  location: PropTypes.object,
  history: PropTypes.object,
  data: PropTypes.object,
  userID: PropTypes.string.isRequired,
};

export default Form.create()(ChangePasswordForm);
