import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react";
import { Context as ResponsiveContext } from "react-responsive";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import DrawerMenu from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_SHOW_APP_NOTIFICATIONS_PANEL } from "../../../services/graphql/hoc";
import { GET_APP_NOTIFICATIONS_COUNT } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import {
  fakeTravelerUserWithTravelMenuToggle,
  fakeUser,
  fakeUserWithoutSpotnana,
  fakeUserWithTravelMenuToggle,
} from "../../../utils/__tests__/mocks";

const apolloMocks = [
  {
    request: {
      query: GET_SHOW_APP_NOTIFICATIONS_PANEL,
    },
    result: {
      data: {
        showAppNotificationsPanel: {
          visible: true,
        },
      },
    },
  },
  {
    request: {
      query: GET_APP_NOTIFICATIONS_COUNT,
    },
    result: {
      data: {
        alerts: {
          alertsCount: 1,
          actionsCount: 12,
        },
      },
    },
  },
];

const TestComponent = ({ authUser }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient()}>
      <ResponsiveContext.Provider value={{ width: 500 }}>
        <AuthUserContext.Provider value={authUser}>
          <MockedProvider
            addTypename={false}
            mocks={apolloMocks}
            resolvers={localResolvers.resolvers}
          >
            <DrawerMenu visible location={{ pathname: "" }} userFullname="Test User" />
          </MockedProvider>
        </AuthUserContext.Provider>
      </ResponsiveContext.Provider>
    </QueryClientProvider>
  </MemoryRouter>
);

describe("DrawerMenu component", () => {
  it("should render without crashing", () => {
    const authUser = {
      roles: [RoleCode.FM, RoleCode.EA],
      organization: { ID: "123" },
    };
    const { getByText } = render(<TestComponent authUser={authUser} />);
    expect(getByText("My Approvals")).toBeInTheDocument();
  });

  it("should render Insights menu item for an Insights Viewer role", () => {
    const authUser = { roles: [RoleCode.insightsViewer], organization: { ID: "123" } };
    const { getByText } = render(<TestComponent authUser={authUser} />);
    expect(getByText("Insights")).toBeInTheDocument();
  });

  it("should hide Insights menu item for a not Insights Viewer role", () => {
    const authUser = { roles: [RoleCode.SP], organization: { ID: "123" } };
    const { queryByText } = render(<TestComponent authUser={authUser} />);
    expect(queryByText("Insights")).not.toBeInTheDocument();
  });

  it("should render the Travel menu item if the feature toggle is enabled and org has spotnana integration", () => {
    const { queryByText } = render(<TestComponent authUser={fakeUserWithTravelMenuToggle} />);
    expect(queryByText("Travel")).toBeInTheDocument();
  });

  it("shouldn`t render the Travel menu item if the feature toggle is disabled and org has spotnana integration", () => {
    const { queryByText } = render(<TestComponent authUser={fakeUser} />);
    expect(queryByText("Travel")).not.toBeInTheDocument();
  });

  it("shouldn`t render the Travel menu item if the feature toggle is enabled and org doesn`t have spotnana integration", () => {
    const { queryByText } = render(<TestComponent authUser={fakeUserWithoutSpotnana} />);
    expect(queryByText("Travel")).not.toBeInTheDocument();
  });

  it("should render the Travel menu item if the feature toggle is enabled and org has spotnana integration for travelManager/TA/Traveler role", () => {
    const { queryByText } = render(
      <TestComponent authUser={fakeTravelerUserWithTravelMenuToggle} />,
    );
    expect(queryByText("Travel")).toBeInTheDocument();
  });

  it("should render the Settings menu with badge", async () => {
    //  if the card is active and fraud is false
    const authUser = {
      fullName: "Test User",
      roles: [RoleCode.FM],
      fraudEnrolled: false,
      cardItems: [{ statusCode: "Open" }],
      organization: { ID: "123" },
      toggles: [],
    };

    const { getByText, findByText, getByTestId } = render(<TestComponent authUser={authUser} />);
    const userMenu = getByText("Test User");
    expect(userMenu).toBeInTheDocument();
    fireEvent.click(userMenu);
    const settingsMenu = await findByText("Settings");
    expect(settingsMenu).toBeInTheDocument();
    const badge = getByTestId("fraud-badge-menu");
    expect(badge.innerHTML).toContain("sup");
  });

  it("should render the Settings menu without badge", async () => {
    //  if the card is active and fraud is true
    const authUser = {
      fullName: "Test User",
      roles: [RoleCode.FM],
      fraudEnrolled: true,
      organization: { ID: "123" },
      cardItems: [{ statusCode: "Open" }],
      toggles: [],
    };

    const { getByText, findByText, getByTestId } = render(<TestComponent authUser={authUser} />);
    const userMenu = getByText("Test User");
    expect(userMenu).toBeInTheDocument();
    fireEvent.click(userMenu);
    const settingsMenu = await findByText("Settings");
    expect(settingsMenu).toBeInTheDocument();
    const badge = getByTestId("fraud-badge-menu");
    expect(badge.innerHTML).not.toContain("sup");
  });
});
