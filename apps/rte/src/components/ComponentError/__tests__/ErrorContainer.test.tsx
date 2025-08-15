import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";

import { ErrorContainer, type ErrorContainerProps } from "../ErrorContainer";

const renderErrorContainer = ({ error, variant, onRefresh, wrapper }: ErrorContainerProps) => {
  return render(
    <ErrorContainer error={error} variant={variant} onRefresh={onRefresh} wrapper={wrapper} />,
  );
};

describe("ErrorContainer component", () => {
  const testError = new Error("Test error");
  const originalLocation = window.location;
  // We're storing the original getSelection function so we can restore it after the test
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const originalGetSelection = document.getSelection;
  let mockConsoleError: jest.SpyInstance;
  let reloadMock: jest.Mock;

  beforeEach(() => {
    mockConsoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    reloadMock = jest.fn();
    Object.defineProperty(window, "location", {
      writable: true,
      value: {
        ...originalLocation,
        reload: reloadMock,
      },
    });

    // Mock getSelection for userEvent
    document.getSelection = jest.fn(() => ({
      removeAllRanges: jest.fn(),
      addRange: jest.fn(),
      getRangeAt: jest.fn(),
      toString: jest.fn(),
      type: "None",
      anchorNode: null,
      anchorOffset: 0,
      focusNode: null,
      focusOffset: 0,
      isCollapsed: true,
      rangeCount: 0,
      extend: jest.fn(),
      collapse: jest.fn(),
      setPosition: jest.fn(),
      setBaseAndExtent: jest.fn(),
      selectAllChildren: jest.fn(),
      deleteFromDocument: jest.fn(),
      containsNode: jest.fn(() => false),
    })) as unknown as typeof document.getSelection;
  });

  afterEach(() => {
    window.location = originalLocation;
    mockConsoleError.mockRestore();
    document.getSelection = originalGetSelection;
    cleanup();
  });

  it("should render error 'page' variant with correct content", () => {
    renderErrorContainer({
      error: testError,
      variant: "page",
    });

    expect(screen.queryByTestId("child")).toBeNull();
    expect(screen.getByText("Sorry, the page couldn't load.")).toBeInTheDocument();
    expect(
      screen.getByText("Please try again. If the issue persists, please contact"),
    ).toBeInTheDocument();
    expect(screen.getByText("our support team")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh page" })).toBeInTheDocument();
  });

  it("should render error 'section' variant with correct content", () => {
    renderErrorContainer({
      error: testError,
      variant: "section",
    });

    expect(
      screen.getByText(
        "Could not load section, please try again. If the issue persists, please contact",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("our support team")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh page" })).toBeInTheDocument();
  });

  it("should log error to console", () => {
    renderErrorContainer({
      error: testError,
    });

    expect(mockConsoleError).toHaveBeenCalledWith(testError);
  });

  it("should call custom onRefresh handler when refresh button is clicked", async () => {
    const user: UserEvent = userEvent.setup();
    const onRefresh = jest.fn().mockResolvedValue(undefined);

    renderErrorContainer({
      error: testError,
      onRefresh,
    });

    await user.click(screen.getByRole("button", { name: "Refresh page" }));

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it("should reload page when no onRefresh handler is provided", async () => {
    const user: UserEvent = userEvent.setup();

    renderErrorContainer({
      error: testError,
    });

    await user.click(screen.getByRole("button", { name: "Refresh page" }));

    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalledTimes(1);
    });
  });

  it("should apply wrapper function when provided", () => {
    const applyWrapper = (content: React.ReactNode) => <div data-testid="wrapper">{content}</div>;

    renderErrorContainer({
      error: testError,
      wrapper: applyWrapper,
    });

    expect(screen.getByTestId("wrapper")).toBeInTheDocument();
  });
});
