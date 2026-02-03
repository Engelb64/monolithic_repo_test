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
import API from "../../../services/rest/api";

// Mock document.body before any imports to prevent "document is not defined" errors
// This needs to be done before importing components that access document at module level
if (typeof document !== "undefined" && !document.body) {
  document.body = document.createElement("body");
}
if (typeof document !== "undefined" && !document.body.style) {
  document.body.style = {};
}

jest.mock("@frontegg/react", () => ({
  // eslint-disable-next-line unicorn/consistent-function-scoping
  useLoginWithRedirect: () => () => {},
  ContextHolder: { getUser: () => {} },
}));

jest.mock("../../../services/rest/api", () => {
  // eslint-disable-next-line unicorn/consistent-function-scoping
  const getUserFeatureFlagsImpl = (email) => {
    const prefix = email.split("-")[0];
    const flagsMap = {
      blackout: { "kill-switch-user-access-blackout": true },
      pending: { "kill-switch-user-sanction-pending-verification": true },
      request: {
        "kill-switch-user-sanction-pending-verification": true,
        "release-user-sanction-info-request": true,
      },
      sanction: { "kill-switch-user-sanction-lock": true },
    };
    return Promise.resolve(flagsMap[prefix] ?? {});
  };

  return {
    __esModule: true,
    default: {
      getUserFeatureFlags: jest.fn((email) => getUserFeatureFlagsImpl(email)),
      magicLinkLogin: jest.fn(),
      getUserInfoByEmail: jest.fn(() => Promise.resolve({})),
      setGraphqlClient: () => {},
    },
    API_URL: "http://localhost:3000",
    MAX_LOGIN_ATTEMPTS_MESSAGE: "Maximum login attempts exceeded",
    getUserInfoByEmail: () => Promise.resolve({}),
    getUserFeatureFlags: getUserFeatureFlagsImpl,
    setGraphqlClient: () => {},
  };
});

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
      {/* eslint-disable-next-line react/jsx-props-no-spreading */}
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

  it("should have accessible live region for resend code announcements", async () => {
    // Mock the MFA flag to trigger the OTP flow
    const mockGetUserFeatureFlags = jest.fn(() =>
      Promise.resolve({
        "release-mfa": true,
      }),
    );

    jest.spyOn(API, "getUserFeatureFlags").mockImplementation(mockGetUserFeatureFlags);

    jest.spyOn(API, "magicLinkLogin").mockResolvedValue({
      Session: "mock-session",
      ChallengeParameters: { email: "test@example.com" },
    });

    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    // Wait for the OTP screen to appear
    await screen.findByText("We emailed you a code");

    // Check that live region exists with proper ARIA attributes
    // Note: There are multiple status regions - one for the OTP form and one for notifications
    // We need to find the one specifically for the OTP form
    const liveRegions = screen.getAllByRole("status");
    const otpLiveRegion = liveRegions.find(
      (region) => region.hasAttribute("aria-busy") && region.getAttribute("aria-live") === "polite",
    );
    expect(otpLiveRegion).toBeDefined();
    expect(otpLiveRegion).toHaveAttribute("aria-live", "polite");
    expect(otpLiveRegion).toHaveAttribute("aria-busy", "false");
  });

  it("should announce status messages when resending code", async () => {
    // Mock the MFA flag and API calls
    jest.spyOn(API, "getUserFeatureFlags").mockResolvedValue({
      "release-mfa": true,
    });

    const mockMagicLinkLogin = jest.fn(() =>
      Promise.resolve({
        Session: "mock-session",
        ChallengeParameters: { email: "test@example.com" },
      }),
    );

    jest.spyOn(API, "magicLinkLogin").mockImplementation(mockMagicLinkLogin);

    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    // Wait for the OTP screen
    await screen.findByText("We emailed you a code");

    // Find the resend button (initially disabled due to countdown)
    const resendButton = screen.getByText(/Resend code/);

    // Verify button has proper accessibility attributes
    // Initially it should be disabled due to countdown timer (30 seconds)
    expect(resendButton).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(/in \d+ seconds/)).toBeInTheDocument();
  });

  it("should have visually hidden text for screen readers on loading spinner", async () => {
    jest.spyOn(API, "getUserFeatureFlags").mockResolvedValue({
      "release-mfa": true,
    });

    const mockMagicLinkLogin = jest.fn(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                Session: "mock-session",
                ChallengeParameters: { email: "test@example.com" },
              }),
            100,
          );
        }),
    );

    jest.spyOn(API, "magicLinkLogin").mockImplementation(mockMagicLinkLogin);

    render(<TestComponent />);
    const loginInput = await screen.findByLabelText("Email");

    await userEvent.click(loginInput);
    await userEvent.clear(loginInput);
    await userEvent.type(loginInput, "test@example.com");
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));

    // During initial loading, the spinner should have aria-hidden and visually hidden text
    const loadingStatus = await screen.findByRole("status", {
      name: "Loading verification code form",
    });
    expect(loadingStatus).toBeInTheDocument();
  });
});
