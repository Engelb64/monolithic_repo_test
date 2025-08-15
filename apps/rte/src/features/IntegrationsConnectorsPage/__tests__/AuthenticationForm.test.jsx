import { fireEvent, render } from "@testing-library/react";
import { cloneDeep } from "lodash";

import { Form } from "@core/ui-legacy";

import AuthenticationForm from "../AuthenticationForm";

const formDataMock = {
  fields: [
    {
      label: "Username",
      maxLength: 15,
      minLength: 3,
      propertyName: "username",
      required: true,
      type: "textbox",
      __typename: "ERPAuthenticationField",
    },
    {
      label: "Password",
      maxLength: 15,
      minLength: 3,
      propertyName: "password",
      required: true,
      type: "password",
      __typename: "ERPAuthenticationField",
    },
    {
      label: "API Key",
      maxLength: 15,
      minLength: 3,
      passwordMustBeVerified: false,
      propertyName: "apiKey",
      required: true,
      type: "password",
      __typename: "ERPAuthenticationField",
    },
  ],
  __typename: "ERPAuthenticationForm",
};

const TestComponent = Form.create()(AuthenticationForm);

describe("AuthenticationForm component", () => {
  it("should render given fields", () => {
    const { getByLabelText } = render(<TestComponent data={formDataMock} onSubmit={() => {}} />);

    expect(getByLabelText("Username")).toBeInTheDocument();
    expect(getByLabelText("Password")).toBeInTheDocument();
    expect(getByLabelText("Verify Password")).toBeInTheDocument();
    expect(getByLabelText("API Key")).toBeInTheDocument();
  });

  it("should not render verification when passwordMustBeVerified is false", () => {
    const withoutVerification = cloneDeep(formDataMock);
    const passwordField = withoutVerification.fields.find(({ label }) => label === "Password");

    passwordField.passwordMustBeVerified = false;

    const { getByLabelText, queryByLabelText } = render(
      <TestComponent data={withoutVerification} onSubmit={() => {}} />,
    );

    expect(getByLabelText("Username")).toBeInTheDocument();
    expect(getByLabelText("Password")).toBeInTheDocument();
    expect(queryByLabelText("Verify Password")).not.toBeInTheDocument();
    expect(getByLabelText("API Key")).toBeInTheDocument();
  });

  it("should validate fields", () => {
    const { getByLabelText, getByText } = render(
      <TestComponent data={formDataMock} onSubmit={() => {}} />,
    );

    const userName = getByLabelText("Username");
    const password = getByLabelText("Password");
    const verifyPassword = getByLabelText("Verify Password");
    const apiKey = getByLabelText("API Key");

    fireEvent.change(userName, { target: { value: "no" } });
    fireEvent.blur(userName);

    fireEvent.change(apiKey, {
      target: {
        value: "this is text that is longer than a mere 15 characters",
      },
    });
    fireEvent.blur(apiKey);

    const fakePassword = "Fak3P@ssw0rd!";

    fireEvent.change(password, { target: { value: fakePassword } });
    fireEvent.blur(password);

    fireEvent.change(verifyPassword, { target: { value: fakePassword.slice(0, -1) } });
    fireEvent.blur(verifyPassword);

    expect(getByText("Must be at least 3 characters.")).toBeInTheDocument();
    expect(getByText("Must must be no more than 15 characters.")).toBeInTheDocument();
    expect(getByText("The fields don't match")).toBeInTheDocument();

    fireEvent.change(userName, { target: { value: "" } });
    fireEvent.blur(userName);

    expect(getByText("Username is required.")).toBeInTheDocument();
  });
});
