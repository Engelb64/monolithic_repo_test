import { PureComponent } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Alert, Button, Form, Heading, InputPassword } from "@core/ui-legacy";

import API from "../../services/rest/api";
import * as Routes from "../../utils/routes";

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

const ResetPasswordBtn = styled(Button)`
  margin: 0.75rem 0 !important;
  font-weight: 700 !important;
`;

class CreatePasswordForm extends PureComponent {
  state = { loading: false, error: null };

  handleSubmit = (e) => {
    const { form } = this.props;
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err) {
        const { password, confirmPassword } = values;
        if (password === confirmPassword) {
          this.createPassword(values);
        } else {
          this.setState({
            error: "Passwords do not match.",
          });
        }
      }
    });
  };

  createPassword = ({ password }) => {
    const { history, code } = this.props;
    this.setState({ loading: true });
    API.resetPassword(password, code)
      .then(() => {
        history.push(Routes.LOGIN);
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
        <Title as="h4">Create Password</Title>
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
          <ResetPasswordBtn
            id="create-password-btn"
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loading}
          >
            Create My Password
          </ResetPasswordBtn>
        </Form>
      </>
    );
  }
}

CreatePasswordForm.propTypes = {
  form: PropTypes.object,
  history: PropTypes.object,
  code: PropTypes.string.isRequired,
};

export default Form.create()(CreatePasswordForm);
