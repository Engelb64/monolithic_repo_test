import { fireEvent, render, wait } from "@testing-library/react";
import { createMemoryHistory } from "history";

import { RoleCode } from "@core/access-checker";

import {
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USER_DWOLLA_CUSTOMER_INFO,
} from "../../../services/graphql/queries";
import FeatureFlags from "../../../utils/featureFlags";
import {
  constructRoute,
  MYCARD_EXPENSE_DETAILS,
  REIMBURSEMENTS_SETTINGS,
} from "../../../utils/routes";
import {
  afterEach,
  beforeEach,
  delegateOfMock,
  getDeniedExpenseMock,
  getErrorReimbursableExpenseMock,
  getExpenseSuccessMock,
  getNonReimbursableExpenseMock,
  getPaidReimbursableExpenseMock,
  getPendingReimbursableExpenseMock,
  getReimbursableExpenseMock,
  initialRoute,
  nonReimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
  orgDirectReimbursmentDwollaCustomerMock,
  reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
  TestComponent,
} from "./mocks";

const orgNoDirectReimbursmentDwollaCustomerMock = [
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: { orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12" },
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: "77b490e1-1a0d-47e7-a8ca-0e38df320361",
          isDirectReimbursable: false,
          fundingSources: [],
          maxExpenseAmount: 1000000,
          wasDirectPolicyEverSelected: false,
          __typename: "DwollaCustomerOrgInfo",
        },
      },
    },
  },
];

const userDwollaCustomerMock = [
  {
    request: {
      query: GET_USER_DWOLLA_CUSTOMER_INFO,
      variables: { userID: "5e1faf99ffa32f0ea474ed89" },
    },
    result: {
      data: {
        userDwollaCustomerInfo: {
          customerID: "1f0f73ac-df10-47b7-b200-347088becea9",
          fundingSources: [],
          __typename: "DwollaCustomerUserInfo",
        },
      },
    },
  },
];

const delegateUserDwollaCustomerMock = [
  {
    request: {
      query: GET_USER_DWOLLA_CUSTOMER_INFO,
      variables: { userID: "5e1faf99ffa32f0ea474ed90" },
    },
    result: {
      data: {
        userDwollaCustomerInfo: {
          customerID: "3f0f73ac-df10-47b7-b200-347088becea9",
          fundingSources: [],
          __typename: "DwollaCustomerUserInfo",
        },
      },
    },
  },
];

const userWithFundingDwollaCustomerMock = [
  {
    request: {
      query: GET_USER_DWOLLA_CUSTOMER_INFO,
      variables: { userID: "5e1faf99ffa32f0ea474ed89" },
    },
    result: {
      data: {
        userDwollaCustomerInfo: {
          customerID: "1f0f73ac-df10-47b7-b200-347088becea9",
          fundingSources: [
            {
              id: "2ff5e871-e8ee-4dce-a15b-8b1b8f31ee2b",
              __typename: "DwollaFundingSource",
            },
          ],
          __typename: "DwollaCustomerUserInfo",
        },
      },
    },
  },
];

const authUserWithReimbursementsMock = {
  fullName: "Israel Kaʻanoʻi Kamakawiwoʻole",
  delegateOf: [],
  roles: [RoleCode.FM, RoleCode.SP],
  toggles: [FeatureFlags.REIMBURSEMENTS],
  ID: "5e1faf99ffa32f0ea474ed89",
  organization: {
    ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  },
  __typename: "User",
};

const delegateMock = {
  fullName: "Ironman",
  delegateOf: [delegateOfMock[0].ID],
  roles: ["ED"],
  toggles: [FeatureFlags.REIMBURSEMENTS],
  ID: "5e1faf99ffa32f0ea474ed90",
  organization: {
    ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  },
  __typename: "Delegate",
};

// Note: To avoid test console warnings,
// please make sure to add userDwollaCustomerMock to every test
// since the Expense details page calls that on the top level

describe("Reimbursement on ExpenseDetailsPage component", () => {
  beforeEach(beforeEach);

  afterEach(afterEach);

  it('if org has direct reimbursement policy and user has no funding sources and Non-reimbursable checkbox is unchecked, clicking on Submit expense button should open up reimbursements bank account verification modal. Clicking on "Go To Settings" should redirect to Reimbursement Settings page', async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole, getByText, getByLabelText } = render(
      <TestComponent
        history={history}
        mocks={[
          ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          delegateOf: delegateOfMock,
        }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const nonReimbursableCheckbox = getByLabelText(/Mark as a non-reimbursable expense/i);
    expect(nonReimbursableCheckbox).not.toBeChecked();
    const submitButton = await findByRole("button", {
      name: /Submit expense/i,
    });
    expect(submitButton).toBeInTheDocument();
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);
    await wait();

    const modalTitle = getByText(/No verified bank account/i);
    const modalText = getByText(
      /A bank account must be verified on your Reimbursement settings page before you can submit a reimbursable expense./i,
    );

    expect(modalTitle).toBeInTheDocument();
    expect(modalText).toBeInTheDocument();

    const goToSettingsButton = getByText(/Go to settings/i);
    fireEvent.click(goToSettingsButton);
    expect(history.push).toHaveBeenCalledWith(constructRoute(REIMBURSEMENTS_SETTINGS, {}));
  });

  it("if org has direct reimbursement policy and user has no funding sources but Non-reimbursable checkbox is checked, clicking on Submit expense button should NOT open up reimbursements bank account verification modal but result in normal behavior (redirect to next expense)", async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole, queryByText, getByLabelText } = render(
      <TestComponent
        history={history}
        mocks={[
          ...nonReimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          delegateOf: delegateOfMock,
        }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const nonReimbursableCheckbox = getByLabelText(/Mark as a non-reimbursable expense/i);
    expect(nonReimbursableCheckbox).toBeChecked();
    const submitButton = await findByRole("button", {
      name: /Submit expense/i,
    });
    expect(submitButton).toBeInTheDocument();
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);
    await wait();

    const modalTitle = queryByText(/No verified bank account/i);
    const modalText = queryByText(
      /A bank account must be verified on your Reimbursement settings page before you can submit a reimbursable expense./i,
    );

    expect(modalTitle).not.toBeInTheDocument();
    expect(modalText).not.toBeInTheDocument();

    expect(history.push).toHaveBeenCalledWith(constructRoute(MYCARD_EXPENSE_DETAILS, { id: 2 }));
  });

  it("if org has direct reimbursement policy and user has verified funding source, clicking on button should NOT open reimbursements bank account verification modal but result in normal behavior (redirect to next expense)", async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole, queryByText } = render(
      <TestComponent
        history={history}
        mocks={[
          ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userWithFundingDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          delegateOf: delegateOfMock,
        }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const nonReimbursableCheckbox = queryByText(/Mark as a non-reimbursable expense/i);
    expect(nonReimbursableCheckbox).toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Submit/i });
    expect(submitButton).toBeInTheDocument();
    fireEvent.click(submitButton);
    await wait();

    const modalTitle = queryByText(/No verified bank account/i);
    const modalText = queryByText(
      /A bank account must be verified on your Reimbursement settings page before you can submit a reimbursable expense./i,
    );

    expect(modalTitle).not.toBeInTheDocument();
    expect(modalText).not.toBeInTheDocument();

    expect(history.push).toHaveBeenCalledWith(constructRoute(MYCARD_EXPENSE_DETAILS, { id: 2 }));
  });

  it("if org does not have direct reimbursement policy, clicking on button should not open reimbursements bank account verification modal but result in normal behavior (redirect to next expense)", async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole, queryByText } = render(
      <TestComponent
        history={history}
        mocks={[
          ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          delegateOf: delegateOfMock,
        }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const nonReimbursableCheckbox = queryByText(/Mark as a non-reimbursable expense/i);
    expect(nonReimbursableCheckbox).not.toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Submit/i });
    expect(submitButton).toBeInTheDocument();
    fireEvent.click(submitButton);
    await wait();

    const modalTitle = queryByText(/No verified bank account/i);
    const modalText = queryByText(
      /A bank account must be verified on your Reimbursement settings page before you can submit a reimbursable expense./i,
    );

    expect(modalTitle).not.toBeInTheDocument();
    expect(modalText).not.toBeInTheDocument();

    expect(history.push).toHaveBeenCalledWith(constructRoute(MYCARD_EXPENSE_DETAILS, { id: 2 }));
  });

  it("if org has direct reimbursement policy, and a user has no funding sources and Non-reimbursable checkbox is unchecked, and a delegate user submitting an expense on behalf of the user should be blocked by guardrail modal instructing the delegate to tell the user to verify a bank account", async () => {
    const { findByText, findByRole, getByText, getByLabelText } = render(
      <TestComponent
        mocks={[
          ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
          ...delegateUserDwollaCustomerMock,
        ]}
        authUser={{
          ...delegateMock,
          delegateOf: delegateOfMock,
        }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const nonReimbursableCheckbox = getByLabelText(/Mark as a non-reimbursable expense/i);
    expect(nonReimbursableCheckbox).not.toBeChecked();
    const submitButton = await findByRole("button", {
      name: /Submit expense/i,
    });
    expect(submitButton).toBeInTheDocument();
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);
    await wait();

    const modalTitle = getByText(/No verified bank account/i);
    const modalText = getByText(
      /bank account has not been verified. Please have them verify their bank account in their Reimbursement settings page before you submit a reimbursable expense./i,
    );

    expect(modalTitle).toBeInTheDocument();
    expect(modalText).toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has an unsubmitted expense, then the Unpaid flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getExpenseSuccessMock(),
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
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
        mocks={[
          ...getExpenseSuccessMock(),
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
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
        mocks={[
          ...getDeniedExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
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
        mocks={[
          ...getDeniedExpenseMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Denied Payment/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a paid expense, then the Paid - Direct Payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getPaidReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Paid - Direct/i)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, and a user has a paid expense, then the Paid - Direct Payment flag should not display", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[
          ...getPaidReimbursableExpenseMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Paid - Direct/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a pending reimbursable expense, then the Pending payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getPendingReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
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
          ...getPendingReimbursableExpenseMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Pending Payment/i);
    expect(flag).not.toBeInTheDocument();
  });

  // TODO: Flaky test
  it.skip("if org has direct reimbursement policy enabled, and a user has an error with a reimbursable expense, then the Error payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getErrorReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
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
        mocks={[
          ...getErrorReimbursableExpenseMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    const flag = queryByText(/Payment Error/i);
    expect(flag).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has marked an expense as non-reimbursable, then the Non-Reimbursable flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getNonReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Non-Reimbursable/)).toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has marked an expense as reimbursable, then the Reimbursable flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Reimbursable/)).toBeInTheDocument();
  });

  it("if org has indirect reimbursement policy enabled, the `Mark as non-Reimbursable checkbox` does NOT be visible", async () => {
    const { queryByText } = render(
      <TestComponent
        mocks={[
          ...getReimbursableExpenseMock,
          ...orgNoDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    await wait();

    expect(queryByText(/Mark as a non-reimbursable expense/i)).not.toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, the `Mark as non-Reimbursable checkbox` should be visible", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getReimbursableExpenseMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Mark as a non-reimbursable expense/i)).toBeInTheDocument();
  });
});
