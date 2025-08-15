import { MockedProvider } from "@apollo/react-testing";
import { configure, render, wait } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import ReimbursementsPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import { REIMBURSEMENTS_TRANSFERS } from "../../../utils/routes";
import {
  getDwollaCustomerBalance,
  getDwollaCustomerZeroBalance,
  getDwollaTransfers,
  withOrgDwollaCustomerMock,
} from "../testUtils/mockQueries";

jest.setTimeout(10000);
const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  toggles: [featureFlags.REIMBURSEMENTS],
  roles: [RoleCode.FM],
};

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
      <AuthUserContext.Provider value={authUser}>
        <ReimbursementsPage {...rest} location={{ pathname: REIMBURSEMENTS_TRANSFERS }} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

configure({ testIdAttribute: "id" });

describe("Reimbursements - FM (Admin Transfers Page)", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render without crashing", async () => {
    const mocks = [
      ...getDwollaTransfers,
      ...getDwollaCustomerBalance,
      ...withOrgDwollaCustomerMock,
    ];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();
    expect(getByText("Transfers")).toBeInTheDocument();

    const transfersTable = await findByTestId("transfers-table");
    expect(transfersTable).toBeInTheDocument();
    const dwollaBalanceDisplay = await findByTestId("dwolla-balance");
    expect(dwollaBalanceDisplay).toBeInTheDocument();
  });

  it("should not render dwolla-balance when balance is $0.00", async () => {
    const mocks = [
      ...getDwollaTransfers,
      ...getDwollaCustomerZeroBalance,
      ...withOrgDwollaCustomerMock,
    ];
    const { getByText, findByTestId, queryByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();
    expect(getByText("Transfers")).toBeInTheDocument();

    const transfersTable = await findByTestId("transfers-table");
    expect(transfersTable).toBeInTheDocument();
    const dwollaBalanceDisplay = queryByTestId("dwolla-balance");
    expect(dwollaBalanceDisplay).not.toBeInTheDocument();
  });
});
