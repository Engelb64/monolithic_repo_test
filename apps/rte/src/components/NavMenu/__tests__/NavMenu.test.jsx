import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import NavMenu from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { getMenuDataWithChildren } from "../../../common/menu";
import localResolvers from "../../../services/graphql/resolvers";

const cache = new InMemoryCache();

describe("NavMenu component", () => {
  it("should render without crashing", () => {
    const { getByText } = render(
      <MockedProvider addTypename={false} cache={cache} resolvers={localResolvers.resolvers}>
        <MemoryRouter>
          <AuthUserContext.Provider value={{ roles: [RoleCode.SP] }}>
            <NavMenu menuData={getMenuDataWithChildren()} location={{}} />
          </AuthUserContext.Provider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(getByText("My Card")).toBeInTheDocument();
  });

  it("should render Insights menu item for an Insights Viewer role", () => {
    const { getByText } = render(
      <MockedProvider addTypename={false} cache={cache} resolvers={localResolvers.resolvers}>
        <MemoryRouter>
          <AuthUserContext.Provider value={{ roles: [RoleCode.insightsViewer] }}>
            <NavMenu menuData={getMenuDataWithChildren()} location={{}} />
          </AuthUserContext.Provider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(getByText("Insights")).toBeInTheDocument();
  });

  it("should hide Insights menu item for a not Insights Viewer role", () => {
    const { queryByText } = render(
      <MockedProvider addTypename={false} cache={cache} resolvers={localResolvers.resolvers}>
        <MemoryRouter>
          <AuthUserContext.Provider value={{ roles: [RoleCode.SP] }}>
            <NavMenu menuData={getMenuDataWithChildren()} location={{}} />
          </AuthUserContext.Provider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(queryByText("Insights")).not.toBeInTheDocument();
  });
});
