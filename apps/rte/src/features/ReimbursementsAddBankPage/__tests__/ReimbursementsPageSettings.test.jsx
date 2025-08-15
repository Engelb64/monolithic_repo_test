import { MockedProvider } from "@apollo/react-testing";
import { configure, fireEvent, render, wait, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import ReimbursementsPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { UPDATE_DWOLLA_FUNDING_SOURCE } from "../../../services/graphql/mutations";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import { REIMBURSEMENTS_SETTINGS } from "../../../utils/routes";
import {
  deleteFundingSourceMock,
  initiateMicroDepositMock,
  withBlockedFundingSourceMock,
  withDwollaIAVTokenErrorMock,
  withIncompleteFundingSourceMock,
  withInFlightFundingSourceMock,
  withoutFundingSourcesMock,
  withoutUserDwollaCustomerMock,
  withPendingFundingSourceMock,
  withUserDwollaCustomerMock,
  withVerifiedFundingSourceMock,
} from "../testUtils/mockQueries";

configure({ testIdAttribute: "id" });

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
  roles: [RoleCode.SP],
};

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers} mocks={mocks}>
      <AuthUserContext.Provider value={authUser}>
        <ReimbursementsPage {...rest} location={{ pathname: REIMBURSEMENTS_SETTINGS }} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

describe("Reimbursements - Spender (Settings Page)", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render correctly", async () => {
    const { getByText, findByTestId, queryByTestId, queryByText } = render(
      <TestComponent mocks={withoutUserDwollaCustomerMock} />,
    );
    await wait();
    expect(getByText("Reimbursements")).toBeInTheDocument();
    expect(await findByTestId("add-bank-account-btn")).toBeInTheDocument();
    expect(await findByTestId("bank-accounts-table")).toBeInTheDocument();

    expect(queryByText("Policies")).not.toBeInTheDocument();
    expect(queryByTestId("policy-form")).not.toBeInTheDocument();
    expect(queryByTestId("verify-business-btn")).not.toBeInTheDocument();
  });

  it.skip("should open up modal when add bank account button is clicked", async () => {
    const { findByTestId, getByLabelText } = render(
      <TestComponent mocks={withUserDwollaCustomerMock} />,
    );

    await waitFor(async () => {
      const addBankAccountButton = await findByTestId("add-bank-account-btn");
      expect(addBankAccountButton).toBeInTheDocument();
      fireEvent.click(addBankAccountButton);

      const addBankModal = await findByTestId("add-bank-account-modal-wrapper");
      expect(addBankModal).toBeInTheDocument();

      const routingNumber = getByLabelText("Routing Number");
      const accountNumber = getByLabelText("Account Number");

      expect(routingNumber).toBeInTheDocument();
      expect(accountNumber).toBeInTheDocument();
    });
  });

  it("when Spender user has no bank funding sources, table should be empty", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withoutFundingSourcesMock];
    const { queryByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    expect(
      // queryByText('No verified bank accounts have been added.'), // this is for new policy page
      queryByText("You have no verified bank accounts."),
    ).toBeInTheDocument();
  });

  it.skip('when Spender user has funding source in incomplete state, initiate micro-deposits button and "incomplete" should be visible', async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withIncompleteFundingSourceMock];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const initiateMicroDepositsButton = await findByTestId("initiate-micro-deposits-btn");

    expect(getByText("Initiate Deposits")).toBeInTheDocument();
    expect(getByText("Incomplete")).toBeInTheDocument();
    expect(initiateMicroDepositsButton).toBeInTheDocument();
  });

  it.skip("when Spender user initiates a micro-deposit and encounters an error, an error notification should appear", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withIncompleteFundingSourceMock];
    const { findByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const initiateMicroDepositsButton = await findByTestId("initiate-micro-deposits-btn");
    fireEvent.click(initiateMicroDepositsButton);

    const initiateMicroDepositsNotificationTitle = await findByText(
      `Initiate Dwolla Micro-deposits`,
    );
    const initiateMicroDepositsNotificationText = await findByText(
      `Failed to initiate Dwolla micro-deposits. Please try again.`,
    );
    expect(initiateMicroDepositsNotificationTitle).toBeInTheDocument();
    expect(initiateMicroDepositsNotificationText).toBeInTheDocument();
  });

  it.skip("when Spender user initiates a micro-deposit on an incomplete funding source state, the initiate micro-deposits modal should open", async () => {
    const mocks = [
      ...withUserDwollaCustomerMock,
      ...withIncompleteFundingSourceMock,
      ...initiateMicroDepositMock,
      ...withPendingFundingSourceMock,
    ];
    const { findByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const initiateMicroDepositsButton = await findByTestId("initiate-micro-deposits-btn");
    fireEvent.click(initiateMicroDepositsButton);

    await wait();

    const initiateMicroDepositsModalTitle = await findByText(
      `Your SANDBOX TEST BANK account has successfully attached!`,
    );
    const initiateMicroDepositsModalText = await findByText(
      `In 1-3 business days, we’ll make two small deposits into the account you provided. Please note the amounts and return in order to finish verifying your account.`,
    );
    expect(initiateMicroDepositsModalTitle).toBeInTheDocument();
    expect(initiateMicroDepositsModalText).toBeInTheDocument();
  });

  it("when Spender user has a pending funding source with micro-deposits in flight, verify micro deposits button should be visible and disabled", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withInFlightFundingSourceMock];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const verifyMicroDepositsButton = await findByTestId("verify-micro-deposits-btn");

    expect(getByText("Pending")).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeDisabled();
  });

  it("when Spender user has a pending funding source with micro-deposits completed, verify micro deposits button should be visible", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withPendingFundingSourceMock];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const verifyMicroDepositsButton = await findByTestId("verify-micro-deposits-btn");

    expect(getByText("Pending")).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeEnabled();
  });

  it("for a funding source in pending state, clicking on verify button should open up verify micro-deposits modal", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withPendingFundingSourceMock];
    const { getByText, findByTestId, findByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    const verifyMicroDepositsButton = await findByTestId("verify-micro-deposits-btn");

    expect(getByText("Pending")).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeInTheDocument();
    fireEvent.click(verifyMicroDepositsButton);

    const verifyMicroDepositsModal = await findByText("Verify micro-deposits");
    const verifyMicroDepositsModalText = await findByText(
      'Please enter the two micro-deposit amounts made in your "Sandbox test bank" account. Do not guess the amounts.',
    );
    expect(verifyMicroDepositsModal).toBeInTheDocument();
    expect(verifyMicroDepositsModalText).toBeInTheDocument();
  });

  it("when Spender user has blocked funding source, blocked message tooltip should show", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withBlockedFundingSourceMock];

    const { findByTestId, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    const blockedFundingSourceIcon = await findByTestId("blocked-funding-source-icon");

    expect(queryByText("Blocked")).toBeInTheDocument();

    fireEvent.mouseOver(blockedFundingSourceIcon);

    expect(
      await findByText(
        "You’ve reached the max attempts allowed. This account has been blocked. In order to retry, delete the bank account, and re-add for verification after 48 hours.",
      ),
    ).toBeInTheDocument();
  });

  it.skip("when Spender user encounters error in the bankAccountModal, error screen with emoji and error message should show", async () => {
    const mocks = [...withUserDwollaCustomerMock, ...withDwollaIAVTokenErrorMock];

    const { getByAltText, findByTestId, findByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    const addBankAccountButton = await findByTestId("add-bank-account-btn");
    fireEvent.click(addBankAccountButton);

    // wait for establishing connection message to finish
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
    expect(await findByText("An error occurred. Please try again.")).toBeInTheDocument();
  });

  it("should be able to rename account name of the funding source", async () => {
    // updateMock created for verifying the success of the mutation
    let isUpdateFundingSourceMutationCalled = false;
    const updateMock = [
      {
        request: {
          query: UPDATE_DWOLLA_FUNDING_SOURCE,
          variables: {
            fundingSourceID: "37424f78-2478-4aba-8155-a8fc60a3265c",
            name: "My Checking Account",
          },
        },
        result: () => {
          isUpdateFundingSourceMutationCalled = true;
          return {
            data: {
              updateDwollaFundingSource: {
                response: "200",
                __typename: "DwollaFundingSourceResponse",
              },
            },
          };
        },
      },
    ];
    const mocks = [
      ...withUserDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withVerifiedFundingSourceMock,
      ...updateMock,
    ];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const accountNameFieldButton = await findByTestId("account-name-field-button");

    expect(getByText("My Checking Account")).toBeInTheDocument();
    fireEvent.click(accountNameFieldButton);

    const accountNameFieldInput = await findByTestId("account-name-field-input");

    fireEvent.keyDown(accountNameFieldInput, {
      keyCode: 13,
      code: "Enter",
      key: "Enter",
    });

    await wait();
    expect(isUpdateFundingSourceMutationCalled).toEqual(true);
  });

  it("clicking on delete account button should open up delete bank account modal", async () => {
    const mocks = [
      ...withUserDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...deleteFundingSourceMock,
    ];
    const { findByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const deleteBankButton = await findByTestId("bank-actions-btn-delete");
    fireEvent.click(deleteBankButton);
    const deleteModal = await findByText("Are you sure that you want to delete this account?");
    const deleteModalText = await findByText('"Sandbox test bank" will be deleted from CenterCard');
    expect(deleteModal).toBeInTheDocument();
    expect(deleteModalText).toBeInTheDocument();
  });

  it("should show the Dwolla Terms of Service acceptance form when no customerID can be found", async () => {
    const { findByTestId } = render(<TestComponent mocks={withoutUserDwollaCustomerMock} />);

    await wait();

    const addBankAccountButton = await findByTestId("add-bank-account-btn");
    expect(addBankAccountButton).toBeInTheDocument();
    fireEvent.click(addBankAccountButton);

    const TOSForm = await findByTestId("terms-of-service-checkbox");
    expect(TOSForm).toBeInTheDocument();
  });

  it("should not allow customer to proceed until they accept Dwolla TOS by checking box", async () => {
    const { findByTestId } = render(<TestComponent mocks={withoutUserDwollaCustomerMock} />);

    await wait();

    const addBankAccountButton = await findByTestId("add-bank-account-btn");
    expect(addBankAccountButton).toBeInTheDocument();
    fireEvent.click(addBankAccountButton);

    const TOSAgreeButton = await findByTestId("terms-of-service-agree-button");
    expect(TOSAgreeButton).toBeDisabled();
  });
});
