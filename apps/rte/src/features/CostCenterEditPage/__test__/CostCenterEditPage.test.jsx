import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";

import { Notifier } from "@core/ui-legacy";

import CostCenterEditPage, { GET_PAGE_CONTEXT } from "..";
import { DEACTIVATE_COST_CENTER } from "../../../services/graphql/mutations";
import {
  GET_COST_CENTERS_LIST,
  GET_USER_FULLNAMES_WITH_SEARCH,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";

const costCentersMock = [
  {
    ID: "1",
    name: "Sales",
    parentID: "2",
    __typename: "CostCenter",
    archived: false,
  },
  {
    ID: "2",
    parentID: null,
    name: "Root",
    __typename: "CostCenter",
    archived: false,
  },
  {
    ID: "3",
    parentID: "2",
    name: "Engineering",
    __typename: "CostCenter",
    archived: false,
  },
  {
    ID: "4",
    parentID: "1",
    name: "Web",
    __typename: "CostCenter",
    archived: false,
  },
  {
    ID: "5",
    parentID: "3",
    name: "Web disabled",
    __typename: "CostCenter",
    archived: true,
  },
];

const costCentersListMock = costCentersMock.map((cc) => ({
  ...cc,
  spenders: [],
}));

const costCenterMock = {
  ID: "1",
  name: "Sales",
  parentID: "2",
  spenders: [],
  spendersWithNames: [],
  archived: false,
  __typename: "CostCenter",
};

const rootMock = {
  ID: "1",
  externalID: null,
  name: "Root",
  parentID: null,
  spenders: [],
  spendersWithNames: [],
  archived: false,
  __typename: "CostCenter",
};

const centerWithSpenders = {
  ...costCenterMock,
  spenders: ["13asd123"],
  spendersWithNames: [
    {
      ID: "13asd123",
      fullName: "test spender",
      __typename: "SpenderWithName",
    },
  ],
};

const getCostCentersListMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
    },
    result: {
      data: {
        costCenters: costCentersListMock,
      },
    },
  },
];

const getCostCenterWithSpendersMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: { costCenterId: centerWithSpenders.ID },
    },
    result: {
      data: {
        costCenter: centerWithSpenders,
      },
    },
  },
];

const pageContextOfChildMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: { costCenterId: costCenterMock.ID },
    },
    result: {
      data: {
        costCenter: costCenterMock,
      },
    },
  },
];

const userItems = [
  {
    ID: "13asd123",
    fullName: "test spender",
    __typename: "User",
  },
];

const getUsersMock = [
  {
    request: {
      query: GET_USER_FULLNAMES_WITH_SEARCH,
    },
    result: {
      data: {
        users: userItems,
        pagination: {
          next: null,
          previousOffset: null,
          offset: null,
          pages: 1,
          totalItems: 1,
          __typename: "Pagination",
        },
        __typename: "Users",
      },
    },
  },
];

const pageContextOfRootMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: { costCenterId: costCenterMock.ID },
      fetchPolicy: "network-only",
    },
    result: {
      data: {
        costCenter: rootMock,
      },
    },
  },
];

const refetchCostCentersMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
      variables: {},
    },
    result: {
      data: {
        costCenters: costCentersListMock,
      },
    },
  },
];

const getDeactivateCostCenterSuccessMock = [
  {
    request: {
      query: DEACTIVATE_COST_CENTER,
      variables: { id: costCenterMock.ID },
    },
    result: {
      data: {
        deactivateCostCenter: {
          ID: costCenterMock.ID,
          archived: true,
          __typename: "CostCenter",
        },
      },
    },
  },
];

const match = {
  params: { id: costCenterMock.ID },
};

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers}>
    <>
      <CostCenterEditPage {...rest} />
      <Notifier />
    </>
  </MockedProvider>
);

describe("CostCenterEditPage component", () => {
  it("should display the page without crashing", async () => {
    const { getByText } = render(
      <TestComponent
        mocks={[...pageContextOfChildMock, ...getCostCentersListMock]}
        match={match}
      />,
    );
    await waitFor(() => {
      expect(getByText("Edit cost center")).toBeInTheDocument();
    });
  });

  it("should display all fields on child cost centers", async () => {
    const { getByLabelText } = render(
      <TestComponent
        mocks={[...pageContextOfChildMock, ...getCostCentersListMock]}
        match={match}
      />,
    );
    await waitFor(() => {
      expect(getByLabelText("Name")).toBeInTheDocument();
      expect(getByLabelText("Parent cost center")).toBeInTheDocument();
      expect(getByLabelText("Spender(s)")).toBeInTheDocument();
    });
  });

  it("should not display the parent cost center selector for the root", async () => {
    const { queryByText } = render(
      <TestComponent mocks={[...pageContextOfRootMock, ...getCostCentersListMock]} match={match} />,
    );

    await wait();
    expect(queryByText("Parent cost center")).not.toBeInTheDocument();
  });

  it("should not list invalid cost centers in parentID dropdown", async () => {
    const { getByLabelText } = render(
      <TestComponent
        mocks={[...pageContextOfChildMock, ...getCostCentersListMock]}
        match={match}
      />,
    );
    await wait();
    const select = getByLabelText("Parent cost center");
    fireEvent.click(select);
    const { getByText, queryByText } = within(select);
    expect(getByText("Root")).toBeInTheDocument();
    expect(queryByText("Web")).not.toBeInTheDocument();
  });

  it("should deactivate cost center successfully", async () => {
    const { findByText, queryByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...pageContextOfChildMock,
          ...getCostCentersListMock,
          ...getDeactivateCostCenterSuccessMock,
          ...refetchCostCentersMock,
        ]}
      />,
    );
    const targetCostCenterName = costCenterMock.name;
    const modalHeading = "Deactivate cost center?";
    const modalBody =
      "The cost center will no longer be available on expenses. Cost center data will still be attached to expenses in the past. If this cost center has child cost centers, the child cost centers will move up to the parent level.";

    const deactivateBtn = await findByText("Deactivate Cost Center");
    expect(deactivateBtn).toBeInTheDocument();

    // Check closed modal
    expect(queryByText(modalHeading)).not.toBeInTheDocument();
    expect(queryByText(modalBody)).not.toBeInTheDocument();

    // Open Modal
    fireEvent.click(deactivateBtn);

    expect(await findByText(modalHeading)).toBeInTheDocument();
    expect(await findByText(modalBody)).toBeInTheDocument();

    fireEvent.click(await findByText("Deactivate"));

    expect(await findByText("Cost center deactivated")).toBeInTheDocument();
    expect(
      await findByText(`The cost center "${targetCostCenterName}" has been deactivated.`),
    ).toBeInTheDocument();
  });

  it("should not deactivate cost center with spenders", async () => {
    const { getByText, queryByText } = render(
      <TestComponent
        match={match}
        mocks={[...getCostCenterWithSpendersMock, ...getCostCentersListMock]}
      />,
    );
    await wait();
    const modalHeading = "This cost center can not be deactivated";

    // Check closed modal
    expect(queryByText(modalHeading)).not.toBeInTheDocument();

    // Open Modal
    const deactivateBtn = getByText("Deactivate Cost Center");
    expect(deactivateBtn).toBeInTheDocument();
    fireEvent.click(deactivateBtn);

    expect(getByText(modalHeading)).toBeInTheDocument();
  });

  it("should notify the user on cost center deactivate failure", async () => {
    const deactivateCostCenterFailureMock = {
      request: {
        query: DEACTIVATE_COST_CENTER,
        variables: { id: costCenterMock.ID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...pageContextOfChildMock,
          ...getCostCentersListMock,
          deactivateCostCenterFailureMock,
        ]}
      />,
    );

    await wait();

    const modalHeading = "Deactivate cost center?";
    const modalBody =
      "The cost center will no longer be available on expenses. Cost center data will still be attached to expenses in the past. If this cost center has child cost centers, the child cost centers will move up to the parent level.";

    // Open Modal
    const deactivateBtn = getByText("Deactivate Cost Center");
    expect(deactivateBtn).toBeInTheDocument();
    fireEvent.click(deactivateBtn);

    expect(getByText(modalHeading)).toBeInTheDocument();
    expect(getByText(modalBody)).toBeInTheDocument();

    fireEvent.click(getByText("Deactivate"));

    await wait();

    expect(getByText("Error")).toBeInTheDocument();
    expect(
      getByText(
        "We have encountered an issue deactivating this Cost Center, please contact Center Support at support@getcenter.com",
      ),
    ).toBeInTheDocument();
  });

  it("should not list archived cost centers in parentID dropdown", async () => {
    const { getByLabelText, getByRole } = render(
      <TestComponent
        mocks={[...pageContextOfChildMock, ...getCostCentersListMock]}
        match={match}
      />,
    );
    await wait();
    const select = getByLabelText("Parent cost center");
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText, queryByText } = within(dropdown);
    expect(getByText("Root")).toBeInTheDocument();
    expect(getByText("Engineering")).toBeInTheDocument();
    expect(queryByText("Web disabled")).not.toBeInTheDocument();
  });
});
