import { MockedProvider } from "@apollo/react-testing";
import { FronteggStoreProvider } from "@frontegg/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import OrganizationSwitch from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import UserOrganizationsContext from "../../../common/contexts/UserOrganizationsContext";
import { SWITCH_ORG } from "../../../services/graphql/mutations";
import localResolvers from "../../../services/graphql/resolvers";
import type { IUserOrganizationsContext } from "../types";

const apolloMocks = [
  {
    request: {
      query: SWITCH_ORG,
      variables: {
        orgID: "2",
      },
    },
    result: {
      data: {
        switchOrg: {
          access_token: "access_token",
          expires_in: 3600,
          refresh_token: "refresh_token",
          token_type: "Bearer",
        },
      },
    },
  },
];

const authUserMock = { roles: [RoleCode.FM] };

const userOrgsMock: IUserOrganizationsContext = {
  userOrganizations: [
    {
      userID: "1",
      orgID: "1",
      orgName: "Test Org One",
    },
    {
      userID: "2",
      orgID: "2",
      orgName: "Test Org Two",
    },
  ],
  currentOrg: {
    ID: "1",
    name: "Test Org One",
  },
  refetchUserOrganizations: jest.fn(),
};

type IAuthUser = {
  roles: string[];
};

type IProps = {
  authUser?: IAuthUser;
  userOrgs?: IUserOrganizationsContext;
};

const TestComponent = ({ authUser = authUserMock, userOrgs = userOrgsMock }: IProps) => (
  <MemoryRouter>
    <FronteggStoreProvider
      contextOptions={{
        baseUrl: "mock-base-url",
      }}
    >
      <AuthUserContext.Provider value={authUser}>
        <UserOrganizationsContext.Provider value={userOrgs}>
          <MockedProvider
            addTypename={false}
            mocks={apolloMocks}
            resolvers={localResolvers.resolvers}
          >
            <OrganizationSwitch />
          </MockedProvider>
        </UserOrganizationsContext.Provider>
      </AuthUserContext.Provider>
    </FronteggStoreProvider>
  </MemoryRouter>
);

describe("OrganizationSwitch component", () => {
  it("should render organization name if user exist in a single org", () => {
    render(<TestComponent />);
    expect(screen.getByText("Test Org One")).toBeInTheDocument();
  });

  it("should switch org and reload page if user exist in a multiple orgs", async () => {
    render(<TestComponent />);

    const location = {
      reload: jest.fn(),
      pathname: "/admin",
    };

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    //   @ts-ignore
    delete window.location;
    window.location = location as unknown as Location;

    const dropdown = screen.getByText("Test Org One");
    expect(dropdown).toBeInTheDocument();
    fireEvent.mouseEnter(dropdown);
    const nextOrgOption = await screen.findByText("Test Org Two");
    expect(nextOrgOption).toBeInTheDocument();
    fireEvent.click(nextOrgOption);
    await waitFor(() => {
      expect(window.location.reload).toHaveBeenCalled();
    });
  });

  it("should redirect to the homepage after switching org if the user was on a route belonging to the prev org.", async () => {
    render(<TestComponent />);

    const location = {
      replace: jest.fn(),
      pathname: "/spend/expenses/137e6cfd-ae9e-4189-9435-fa55ab6a9489",
    };

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    //   @ts-ignore
    delete window.location;
    window.location = location as unknown as Location;

    const dropdown = screen.getByText("Test Org One");
    expect(dropdown).toBeInTheDocument();
    fireEvent.mouseEnter(dropdown);
    const nextOrgOption = await screen.findByText("Test Org Two");
    expect(nextOrgOption).toBeInTheDocument();
    fireEvent.click(nextOrgOption);
    await waitFor(() => {
      expect(window.location.replace).toHaveBeenCalledWith("/");
    });
  });
});
