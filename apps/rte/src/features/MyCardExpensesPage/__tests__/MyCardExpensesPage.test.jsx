import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { MemoryRouter } from "react-router-dom";

import MyExpensesPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { COMPONENT_STATE_FRAGMENT } from "../../../services/graphql/fragments";
import localResolvers from "../../../services/graphql/resolvers";
import FeatureFlags from "../../../utils/featureFlags";
import {
  authUserMock,
  authUserWithReimbursementsMock,
  delegateOfMock,
  getDeniedExpensesMock,
  getExpensesSuccessMock,
  getReimbursableExpensesErrorMock,
  getReimbursableExpensesPaidMock,
  getReimbursableExpensesPendingMock,
  orgDirectReimbursmentDwollaCustomerMock,
  orgNoDirectReimbursmentDwollaCustomerMock,
} from "./mocks";

const TestComponent = ({ mocks = [], authUser, cache, ...rest }) => (
  <MemoryRouter>
    <MockedProvider cache={cache} mocks={mocks} addTypename resolvers={localResolvers.resolvers}>
      <AuthUserContext.Provider value={authUser}>
        <MyExpensesPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

describe("MyExpensesPage component", () => {
  it("should render without crashing", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("Expenses")).toBeInTheDocument();
  });

  it("should render list of delegates, viewing as element", async () => {
    const { getByText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    await wait();
    expect(getByText(/switch users/i)).toBeInTheDocument();
    expect(getByText(`Viewing as ${authUserMock.fullName} (Me)`)).toBeInTheDocument();
  });

  it("should NOT render list of delegates, viewing as element", async () => {
    const { queryByText } = render(
      <TestComponent mocks={getExpensesSuccessMock} authUser={authUserMock} />,
    );
    await wait();
    expect(queryByText(/switch users/i)).not.toBeInTheDocument();
    expect(queryByText(/viewing as/i)).not.toBeInTheDocument();
  });

  it("should render auth user expenses", async () => {
    const { getAllByTestId } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    await wait();
    expect(getAllByTestId("merchant-testid").length).toBe(1);
  });

  it("should render delegate user expenses", async () => {
    const { getByTestId, getAllByTestId } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    await wait();
    const delegatee = getByTestId("46-user-selection");
    fireEvent.click(delegatee);
    await wait();
    expect(getAllByTestId("merchant-testid").length).toBe(2);
  });

  it("should display distance instead of mechant name for mileage expenses", async () => {
    const { getByText } = render(
      <TestComponent mocks={getExpensesSuccessMock} authUser={{ ...authUserMock }} />,
    );

    await wait();

    expect(getByText("2,000.00 mi")).toBeInTheDocument();
  });
});

describe("MyExpensesPage Reimbursement features", () => {
  it("if org has direct reimbursement policy enabled, and a user has an unsubmitted expense, then the Unpaid flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...getExpensesSuccessMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Unpaid/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has an unsubmitted expense, then the Unpaid flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[...getExpensesSuccessMock, ...orgNoDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    const flag = queryByText(/Unpaid/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a denied expense, then the Denied Payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...getDeniedExpensesMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Denied Payment/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has a denied expense, then the Denied Payment flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[...getDeniedExpensesMock, ...orgNoDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Denied Payment/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a paid reimbursable expense, then the Paid - Direct Payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getReimbursableExpensesPaidMock,
          // ...getDeniedExpensesMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Paid - Direct/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has a paid reimbursable expense, then the Paid - Direct Payment flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[...getReimbursableExpensesPaidMock, ...orgNoDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Paid - Direct/i);
    expect(flag).not.toBeInTheDocument();
  });

  it.skip("if org has direct reimbursement policy enabled, and a user has a pending reimbursable expense, then the Pending payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...getReimbursableExpensesPendingMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Pending Payment/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has a pending reimbursable expense, then the Pending payment flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[
          ...getReimbursableExpensesPendingMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Pending Payment/i);
    expect(flag).not.toBeInTheDocument();
  });

  it.skip("if org has direct reimbursement policy enabled, and a user has an error with a reimbursable expense, then the Error payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...getReimbursableExpensesErrorMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Payment Error/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has an error with a reimbursable expense, then the Error payment flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[...getReimbursableExpensesErrorMock, ...orgNoDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Payment Error/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("search input with filter should persist", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(queryByText(/Search\/filter/)).toBeInTheDocument();
  });

  it("search input with flags should persist", async () => {
    const { queryByPlaceholderText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(queryByPlaceholderText(/Flags/)).toBeInTheDocument();
  });

  it("search input by status should not persist", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(queryByText("Status")).not.toBeInTheDocument();
  });

  it("search input by status should persist", async () => {
    const mockCache = new InMemoryCache();
    mockCache.writeFragment({
      id: `ComponentState:myExpenseActiveTab`,
      fragment: COMPONENT_STATE_FRAGMENT,
      data: {
        ID: "myExpenseActiveTab",
        state: JSON.stringify("submitted"),
      },
    });

    const withToggleUser = {
      ...authUserMock,
      toggles: [FeatureFlags.VIRTUAL_MULTI_CARD],
    };
    const { queryByPlaceholderText } = render(
      <TestComponent
        mocks={getExpensesSuccessMock}
        authUser={{ ...withToggleUser, delegateOf: delegateOfMock }}
        cache={mockCache}
      />,
    );
    await wait();
    expect(queryByPlaceholderText(/Status/i)).toBeInTheDocument();
  });
});
