import { MockedProvider } from "@apollo/react-testing";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryHistory } from "history";
import { BrowserRouter as Router } from "react-router-dom";

import { userAccessBlackoutText } from "@core/common";
import { Notifier } from "@core/ui-legacy";

import LoginPage from "..";
import { cache as mockCache } from "../../../App";
import localResolvers from "../../../services/graphql/resolvers";

jest.mock("@frontegg/react", () => ({
  // eslint-disable-next-line unicorn/consistent-function-scoping
  useLoginWithRedirect: () => () => {},
  ContextHolder: { getUser: () => {} },
}));

jest.mock("../../../services/rest/api", () => ({
  getUserInfoByEmail: () => Promise.resolve({}),
  getUserFeatureFlags: (email) =>
    Promise.resolve(
      {
        blackout: { "kill-switch-user-access-blackout": true },
        pending: { "kill-switch-user-sanction-pending-verification": true },
        request: {
          "kill-switch-user-sanction-pending-verification": true,
          "release-user-sanction-info-request": true,
        },
        sanction: { "kill-switch-user-sanction-lock": true },
      }[email.split("-")[0]] ?? {},
    ),
  setGraphqlClient: () => {},
}));

const location = {
  reload: jest.fn(),
  pathname: "/login",
};

const TestComponent = ({ mocks, history = createMemoryHistory(), ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
      cache={mockCache}
    >
      <LoginPage history={history} location={location} {...rest} />
    </MockedProvider>
    <Notifier />
  </Router>
);

beforeAll(() => {
  document.getSelection ??= () => ({
    removeAllRanges: jest.fn(),
    addRange: jest.fn(),
    anchorNode: null,
    anchorOffset: 0,
    focusNode: null,
    focusOffset: 0,
    isCollapsed: true,
    type: "None",
    getRangeAt: jest.fn(),
    rangeCount: 0,
  });

  document.createRange ??= jest.fn(() => ({
    setStart: jest.fn(),
    setEnd: jest.fn(),
    collapse: jest.fn(),
    cloneRange: jest.fn(),
    commonAncestorContainer: document.body,
  }));
});

describe("LoginPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", async () => {
    render(<TestComponent />);
    expect(await screen.findByText("Welcome")).toBeInTheDocument();
    expect(await screen.findByText("Email")).toBeInTheDocument();
    expect(await screen.findByText("Next")).toBeInTheDocument();
    expect(await screen.findByText("Need help signing in?")).toBeInTheDocument();
    expect(await screen.findByText(/Center ID v./)).toBeInTheDocument();
  });

  it("user can see password box after entering email and pressing next", async () => {
    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "unit-test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    expect(await screen.findByText("Password")).toBeInTheDocument();
    expect(await screen.findByText("Log in")).toBeInTheDocument();
    expect(await screen.findByText("Change Email?")).toBeInTheDocument();
  });

  it("user should be blocked during access blackout after entering email and pressing next", async () => {
    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "blackout-test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    expect(await screen.findByText(userAccessBlackoutText)).toBeInTheDocument();
    expect(screen.queryByText("Log in")).not.toBeInTheDocument();
    expect(screen.queryByText("Change Email?")).not.toBeInTheDocument();
  });

  it("sanction pending verification user should be blocked after entering email and pressing next", async () => {
    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    // https://github.com/testing-library/user-event/discussions/970
    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "pending-test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Sorry, you are unable to log in at this time."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        (content) =>
          content.startsWith("Please contact our") && content.endsWith("for more information."),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Back to Login")).toBeInTheDocument();
  });

  it("sanction pending verification user should be allowed to enter additional info", async () => {
    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    // https://github.com/testing-library/user-event/discussions/970
    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "request-test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    expect(await screen.findByText("Password")).toBeInTheDocument();
    expect(await screen.findByText("Log in")).toBeInTheDocument();
    expect(await screen.findByText("Change Email?")).toBeInTheDocument();
  });

  it("sanction locked user should be blocked after entering email and pressing next", async () => {
    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    // https://github.com/testing-library/user-event/discussions/970
    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "sanction-test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Your Center access cannot be granted at this time."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Please contact your program administrator if you have any questions.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Back to Login")).toBeInTheDocument();
  });
});
