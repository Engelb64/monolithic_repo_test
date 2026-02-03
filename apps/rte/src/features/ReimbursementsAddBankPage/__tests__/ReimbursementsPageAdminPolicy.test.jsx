import { MockedProvider } from "@apollo/react-testing";
import {
  configure,
  fireEvent,
  render,
  screen,
  wait,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ReimbursementsPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG,
  UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
  UPDATE_DWOLLA_FUNDING_SOURCE,
} from "../../../services/graphql/mutations";
import { GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import { REIMBURSEMENTS_POLICY } from "../../../utils/routes";
import { CADENCE_WEEKLY, DAY_TUE } from "../components/ReimbursementPolicyForm";
import {
  deleteFundingSourceMock,
  MOCK_DWOLLA_CUSTOMER_ID,
  MOCK_DWOLLA_FUNDING_SOURCE_ID,
  MOCK_ORG_ID,
  updateNotificationsEmailsMock,
  withBlockedFundingSourceMock,
  withDocumentStatusCustomerMock,
  withGetNotificationsEmails,
  withGetUsersForDropdownMock,
  withIncompleteFundingSourceMock,
  withOrgDwollaCustomerDirectOptionSelectedMock,
  withOrgDwollaCustomerMock,
  withoutFundingSourcesMock,
  withoutOrgDwollaCustomerMock,
  withPendingFundingSourceMock,
  withSuspendedStatusCustomerMock,
  withUnverifiedBusinessDwollaCustomerMock,
  withUnverifiedFundingSourceMock,
  withVerifiedBusinessDwollaCustomerMock,
  withVerifiedBusinessWithBeneficialOwnersDwollaCustomerMock,
  withVerifiedFundingSourceMock,
} from "../testUtils/mockQueries";

jest.setTimeout(10000);

const ORG_ID = "be5d9d18-c782-4f59-be2d-43b7f3c6d940";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: MOCK_ORG_ID,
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
  toggles: [featureFlags.REIMBURSEMENTS, featureFlags.REIMBURSEMENTS_SCHEDULER],
  roles: [RoleCode.FM],
};

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers} mocks={mocks}>
      <AuthUserContext.Provider value={authUser}>
        <ReimbursementsPage {...rest} location={{ pathname: REIMBURSEMENTS_POLICY }} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

configure({ testIdAttribute: "id" });

describe("Reimbursements - FM (Admin Policy Page)", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render without crashing", async () => {
    const { getAllByText, findByTestId } = render(
      <TestComponent mocks={withoutOrgDwollaCustomerMock} />,
    );

    await wait();
    expect(getAllByText("Policy")).toHaveLength(2);

    const editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    const directReimbursementOption = await findByTestId("direct-reimbursement-option-input");
    const indirectReimbursementOption = await findByTestId("indirect-reimbursement-option-input");

    expect(directReimbursementOption).toBeDisabled();
    expect(indirectReimbursementOption).toBeEnabled();
  });

  it("if no dwolla customer is attached to the FM user's organization, verify business button should be visible", async () => {
    const { findByTestId, getAllByText } = render(
      <TestComponent mocks={withoutOrgDwollaCustomerMock} />,
    );

    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    const addBankButton = await findByTestId("add-bank-account-btn");

    expect(verifyBusinessButton).toBeInTheDocument();
    expect(addBankButton).toBeDisabled();

    await userEvent.hover(addBankButton);

    await waitFor(() => {
      const textElements = getAllByText(
        "You must verify your business before you can add a bank account to CenterCard.",
      );

      expect(textElements[0]).toBeInTheDocument();
    });
  });

  it("if dwolla customer is attached to the FM user's organization, but is not business verified, verify business button should be visible", async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withUnverifiedBusinessDwollaCustomerMock];
    const { findByTestId } = render(<TestComponent mocks={mocks} />);
    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    expect(verifyBusinessButton).toBeInTheDocument();
  });

  it("if dwolla business customer is attached to the FM user's organization, and is business verified, verify business button should not be visible", async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withVerifiedBusinessDwollaCustomerMock];
    const { queryByTestId } = render(<TestComponent mocks={mocks} />);
    await wait();

    const verifyBusinessButton = queryByTestId("verify-business-btn");
    expect(verifyBusinessButton).not.toBeInTheDocument();
  });

  it('when verify business button is clicked for the first time and no dwolla business customer exists for the org, "Select the User" modal screen should show', async () => {
    const mocks = [
      ...withoutOrgDwollaCustomerMock,
      ...withGetNotificationsEmails,
      ...withGetUsersForDropdownMock,
    ];
    const { findByTestId, getByText } = render(<TestComponent mocks={mocks} />);

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const selectNotificationsUserTitle = getByText("Select the user verifying the business");
    const selectNotificationsUserBody = getByText(
      "This user's email address will also be used for Reimbursement notifications. Notifications settings can be edited by navigating to Admin > Notifications.",
    );

    expect(selectNotificationsUserTitle).toBeInTheDocument();
    expect(selectNotificationsUserBody).toBeInTheDocument();

    const continueButton = await findByTestId("continue-btn");
    // continue button should be disabled if no user is selected
    expect(continueButton).toBeDisabled();
  });

  it('in "Select the User" modal screen, clicking on the dropdown should show all the users in the org', async () => {
    const mocks = [
      ...withoutOrgDwollaCustomerMock,
      ...withGetNotificationsEmails,
      ...withGetUsersForDropdownMock,
    ];
    const { findByTestId, findByText, findAllByRole } = render(<TestComponent mocks={mocks} />);

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const userSelectField = await findByText("Select a user...");
    expect(userSelectField).toBeInTheDocument();

    fireEvent.click(userSelectField);

    const usersOptions = await findAllByRole("option");
    expect(usersOptions.length).toBe(3);
  });

  it('in the "Select the User" modal screen, when a user is selected and continue button is clicked, the business verify modal screen should show', async () => {
    const mocks = [
      ...withoutOrgDwollaCustomerMock,
      ...withGetNotificationsEmails,
      ...withGetUsersForDropdownMock,
      ...updateNotificationsEmailsMock,
    ];
    const { findByTestId, findByText, getByText, getByRole } = render(
      <TestComponent mocks={mocks} />,
    );

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const continueButton = await findByTestId("continue-btn");

    const userSelectField = await findByText("Select a user...");
    expect(userSelectField).toBeInTheDocument();

    fireEvent.click(userSelectField);

    const usersListDropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(usersListDropdown);

    const user = getByTextDD("Jerry Maguire");

    fireEvent.click(user);

    // continue button should be enabled once a user is selected
    expect(continueButton).toBeEnabled();

    fireEvent.click(continueButton);

    await waitFor(() => {
      const verifyBusinessTitle = getByText("Create a business verified customer record");
      expect(verifyBusinessTitle).toBeInTheDocument();
    });
  });

  it('when dwolla business customer has been created for the org but is not "verified", when verify business button is clicked the verify business modal screen should show, and NOT the "Select a User" modal screen', async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withUnverifiedBusinessDwollaCustomerMock];
    render(<TestComponent mocks={mocks} />);

    const verifyBusinessButton = await screen.findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const verifyBusinessTitle = await screen.findByText(
      "Create a business verified customer record",
    );
    expect(verifyBusinessTitle).toBeInTheDocument();

    expect(screen.queryByText("Select the user verifying the business")).not.toBeInTheDocument();
  });

  it("when verify business button is clicked, if business is verified and of has a type of `corporation`, `llc`, or  `partnership`, should open up verify business modal and display Beneficial Owners drop-in component", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessWithBeneficialOwnersDwollaCustomerMock,
    ];

    const { findByTestId, findByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");

    fireEvent.click(verifyBusinessButton);

    const verifyBusinessModal = await findByText("Beneficial Owners");
    expect(verifyBusinessModal).toBeInTheDocument();
  });
  // KT - skip this test currently because we are not able to mock the Dwolla drop in component
  it.skip("the user should see a notification when customer account is suspended status on failed verification", async () => {
    // need to have second suspendedStatus mock because refetch calls graphql query twice
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withSuspendedStatusCustomerMock,
      ...withSuspendedStatusCustomerMock,
    ];

    const { findByText, getByText, findByTestId, findByRole } = render(
      <TestComponent mocks={mocks} />,
    );
    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const modalTitle = await findByText("Create a business verified customer record");
    expect(modalTitle).toBeInTheDocument();

    const closeButton = await findByRole("button", { name: /close/i });
    fireEvent.click(closeButton);

    const notificationTitle = await findByText("Business Verification Suspended");

    const notificationBody = getByText(
      "Please contact support@getcenter.com for more information.",
    );

    expect(notificationTitle).toBeInTheDocument();
    expect(notificationBody).toBeInTheDocument();
  });

  it("the user should see a disabled verify business button with helpful tooltip when customer account is suspended", async () => {
    // need to have second suspendedStatus mock because refetch calls graphql query twice
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withSuspendedStatusCustomerMock,
      ...withSuspendedStatusCustomerMock,
    ];

    const { findByTestId, getAllByText } = render(<TestComponent mocks={mocks} />);
    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");

    await userEvent.hover(verifyBusinessButton);

    await waitFor(() => {
      const textElements = getAllByText(
        "Business Verification Suspended. Please contact support@getcenter.com for more information.",
      );

      expect(textElements[0]).toBeInTheDocument();
    });
  });

  it("the user should see a notification when customer account business verification is delayed due to pending document status", async () => {
    // need to have second documentStatus mock because refetch calls graphql query twice
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withDocumentStatusCustomerMock,
      ...withDocumentStatusCustomerMock,
    ];

    const { findByText, findByTestId, findByRole } = render(<TestComponent mocks={mocks} />);
    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const closeButton = await findByRole("button", { name: /close/i });
    fireEvent.click(closeButton);

    const notificationTitle = await findByText("Business Verification in Process");

    const notificationBody = await findByText("This may take up to three business days.");

    expect(notificationTitle).toBeInTheDocument();
    expect(notificationBody).toBeInTheDocument();
  });

  it("the user should see a notification when customer account business verifies successfully", async () => {
    // need to have second documentStatus mock because refetch calls graphql query twice
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withUnverifiedBusinessDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
    ];

    const { findByText, findByTestId, findByRole } = render(<TestComponent mocks={mocks} />);
    await wait();

    const verifyBusinessButton = await findByTestId("verify-business-btn");
    fireEvent.click(verifyBusinessButton);

    const closeButton = await findByRole("button", { name: /close/i });
    fireEvent.click(closeButton);

    const notificationTitle = await findByText("Business Verified");

    const notificationBody = await findByText(
      "Your business has been verified and you can now add a bank account.",
    );

    expect(notificationTitle).toBeInTheDocument();
    expect(notificationBody).toBeInTheDocument();
  });

  it.skip("should open up modal when add bank account button is clicked", async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withVerifiedBusinessDwollaCustomerMock];
    const { findByTestId, getByLabelText } = render(<TestComponent mocks={mocks} />);

    await waitFor(async () => {
      const addBankAccountButton = await findByTestId("add-bank-account-btn");
      expect(addBankAccountButton).toBeInTheDocument();
      fireEvent.click(addBankAccountButton);

      const routingNumber = getByLabelText("Routing Number");
      const accountNumber = getByLabelText("Account Number");

      expect(routingNumber).toBeInTheDocument();
      expect(accountNumber).toBeInTheDocument();
    });
  });

  it("when FM user has a bank funding source, it should be visible in table, and add bank button should be disabled", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];
    const { getByText, queryByText, findByTestId, getAllByText } = render(
      <TestComponent mocks={mocks} />,
    );

    const deleteBankButton = await findByTestId("bank-actions-btn-delete");
    const addBankButton = await findByTestId("add-bank-account-btn");

    expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument();

    expect(getByText("Sandbox test bank")).toBeInTheDocument();
    expect(getByText("Checking")).toBeInTheDocument();
    expect(getByText("My Checking Account")).toBeInTheDocument();
    expect(getByText("Verified")).toBeInTheDocument();
    expect(deleteBankButton).toBeInTheDocument();
    expect(addBankButton).toBeDisabled();

    await userEvent.hover(addBankButton);

    await waitFor(() => {
      const textElements = getAllByText(
        "Only 1 bank account can be added. To add a new bank account first delete the existing bank account.",
      );

      expect(textElements[0]).toBeInTheDocument();
    });
  });

  it("when FM user has unverified funding source, direct option should be disabled", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withUnverifiedFundingSourceMock,
    ];
    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    const directReimbursementOption = await findByTestId("direct-reimbursement-option-input");
    const indirectReimbursementOption = await findByTestId("indirect-reimbursement-option-input");

    expect(directReimbursementOption).toBeDisabled();
    expect(indirectReimbursementOption).toBeEnabled();
  });

  it("when FM user has unverified funding source, add bank button should be disabled", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withUnverifiedFundingSourceMock,
    ];
    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const addBankAccountButton = await findByTestId("add-bank-account-btn");
    expect(addBankAccountButton).toBeDisabled();
  });

  it("when FM user has verified funding source, direct option should not be disabled", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];
    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    const directReimbursementOption = await findByTestId("direct-reimbursement-option-input");
    const indirectReimbursementOption = await findByTestId("indirect-reimbursement-option-input");

    expect(directReimbursementOption).toBeEnabled();
    expect(indirectReimbursementOption).toBeEnabled();
  });

  it("when FM user has no bank funding sources, table should be empty", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withoutFundingSourcesMock,
    ];
    const { queryByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() => {
      expect(queryByText("No verified bank accounts have been added.")).toBeInTheDocument();
    });
  });

  it("clicking on delete account button should open up delete bank account modal", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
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

  it.skip("when FM user initiates a micro-deposit and encounters an error, an error notification should appear", async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withIncompleteFundingSourceMock];
    const { findByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const incompleteMicroDepositsButton = await findByTestId("initiate-micro-deposits-btn");
    fireEvent.click(incompleteMicroDepositsButton);

    const initiateMicroDepositsNotificationTitle = await findByText(
      `Initiate Dwolla Micro-deposits`,
    );
    const initiateMicroDepositsNotificationText = await findByText(
      `Failed to initiate Dwolla micro-deposits. Please try again.`,
    );
    expect(initiateMicroDepositsNotificationTitle).toBeInTheDocument();
    expect(initiateMicroDepositsNotificationText).toBeInTheDocument();
  });

  it.skip('when FM user has funding source in incomplete state, initiate micro-deposits button and "incomplete" status should be visible', async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withIncompleteFundingSourceMock];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const incompleteMicroDepositsButton = await findByTestId("initiate-micro-deposits-btn");

    expect(getByText("Initiate Deposits")).toBeInTheDocument();
    expect(getByText("Incomplete")).toBeInTheDocument();
    expect(incompleteMicroDepositsButton).toBeInTheDocument();
  });

  it.skip("when FM user initiates a micro-deposit on an incomplete funding source state, the initiate micro-deposits modal should open", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withIncompleteFundingSourceMock,
      // ...initiateMicroDepositMock,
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

  it("when FM user has funding source in pending state, verify micro-deposits button should be visible", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withPendingFundingSourceMock,
    ];
    const { getByText, findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const verifyMicroDepositsButton = await findByTestId("verify-micro-deposits-btn");

    expect(getByText("Pending")).toBeInTheDocument();
    expect(verifyMicroDepositsButton).toBeInTheDocument();
  });

  it("for a funding source in pending state, clicking on verify button should open up verify micro-deposits modal", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withPendingFundingSourceMock,
    ];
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

  it.skip("when FM user encounters error in the bankAccountModal, error screen with emoji and error message should show", async () => {
    const mocks = [...withOrgDwollaCustomerMock, ...withVerifiedBusinessDwollaCustomerMock];

    const { findByAltText, findByTestId, findByText } = render(<TestComponent mocks={mocks} />);

    await wait();

    const addBankAccountButton = await findByTestId("add-bank-account-btn");
    fireEvent.click(addBankAccountButton);

    // wait for establishing connection message to finish
    await wait();
    const errorEmoji = await findByAltText(/error emoji/i);
    expect(errorEmoji).toBeInTheDocument();
    expect(await findByText("An error occurred. Please try again.")).toBeInTheDocument();
  });

  it("when FM user has blocked funding source, blocked message tooltip should show", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withBlockedFundingSourceMock,
    ];

    const { findByTestId, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    const blockedFundingSourceIcon = await findByTestId("blocked-funding-source-icon");

    expect(queryByText("Blocked")).toBeInTheDocument();

    fireEvent.mouseOver(blockedFundingSourceIcon);

    expect(
      await findByText(
        "You’ve reached the max attempts allowed. This account has been blocked. In order to retry, delete the bank account, and re-add for verification after 48 hours.",
      ),
    ).toBeInTheDocument();
  });

  it("should be able to rename a Dwolla funding source", async () => {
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
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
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

  it("when direct policy is enabled, the delete modal should have a different message indicating that direct policy will be disabled", async () => {
    const orgDwollaCustomerInfo = {
      customerID: MOCK_DWOLLA_CUSTOMER_ID,
      isDirectReimbursable: true,
      __typename: "DwollaCustomerID",
    };

    const dwollaCustomerMock = [
      {
        request: {
          query: GET_ORG_DWOLLA_CUSTOMER_INFO,
          variables: {
            orgID: MOCK_ORG_ID,
          },
        },
        result: () => ({
          data: {
            orgDwollaCustomerInfo,
          },
        }),
      },
    ];

    // deleteMock created for verifying the success of the mutation
    let isRemoveFundingSourceFromOrgCalled = false;

    const removeFundingSourceFromOrgMock = {
      request: {
        query: REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG,
        variables: {
          orgID: ORG_ID,
          fundingSourceID: MOCK_DWOLLA_FUNDING_SOURCE_ID,
        },
      },
      result: () => {
        isRemoveFundingSourceFromOrgCalled = true;
        return {
          data: {
            removeDwollaFundingSourceFromOrg: {
              response: "Success",
              __typename: "SuccessResponse",
            },
          },
        };
      },
    };

    const mocks = [
      ...dwollaCustomerMock,
      ...dwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withVerifiedFundingSourceMock,
      removeFundingSourceFromOrgMock,
    ];

    const { getByText, findByText, findByRole } = render(<TestComponent mocks={mocks} />);

    await waitFor(async () => expect(await findByText(/My Checking Account/)).toBeInTheDocument());

    fireEvent.click(await findByRole("button", { name: /Delete account/ }));

    expect(
      getByText(
        "The direct policy needs a verified bank account to function. Deleting this account will default the reimbursement policy to be the indirect policy. Any ACH payments in progress will be processed.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Delete" }));

    await waitFor(() => expect(isRemoveFundingSourceFromOrgCalled).toBe(true));
  });

  it("direct reimbursement radio option should be selected on page load for orgs that have isDirectReimbursable attribute set to true", async () => {
    const mocks = [
      ...withOrgDwollaCustomerDirectOptionSelectedMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    const directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");
    const indirectReimbursementOptionButton = await findByTestId(
      "indirect-reimbursement-option-input",
    );

    expect(indirectReimbursementOptionButton).not.toBeChecked();
    expect(directReimbursementOptionButton).toBeChecked();
  });

  it("indirect reimbursement radio option should be selected on page load for orgs that have isDirectReimbursable attribute set to false", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    await wait();

    const editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    const directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");
    const indirectReimbursementOptionButton = await findByTestId(
      "indirect-reimbursement-option-input",
    );

    expect(indirectReimbursementOptionButton).toBeChecked();
    expect(directReimbursementOptionButton).not.toBeChecked();
  });

  it("should open modal to confirm changing reimbursement from Indirect -> Direct", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock, // isDirectReimbursable = false
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByTestId, getByText, findByText, rerender } = render(
      <TestComponent mocks={mocks} />,
    );
    await wait();

    let editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    let indirectReimbursementOptionButton = await findByTestId(
      "indirect-reimbursement-option-input",
    );
    let directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");

    expect(indirectReimbursementOptionButton).toBeChecked();
    expect(directReimbursementOptionButton).not.toBeChecked();

    fireEvent.click(directReimbursementOptionButton);

    const updatePolicyButton = await findByTestId("update-policy-btn");

    fireEvent.click(updatePolicyButton);

    expect(getByText(`Are you sure you want to enable the ‘direct’ policy?`)).toBeInTheDocument();

    const SaveChangesButton = await findByText("Save changes");
    fireEvent.click(SaveChangesButton);

    const updatedMocks = [
      ...withOrgDwollaCustomerDirectOptionSelectedMock, // isDirectReimbursable = true
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    rerender(<TestComponent mocks={updatedMocks} />);

    editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    indirectReimbursementOptionButton = await findByTestId("indirect-reimbursement-option-input");
    directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");

    expect(indirectReimbursementOptionButton).not.toBeChecked();
    expect(directReimbursementOptionButton).toBeChecked();
  });

  it.skip("should open modal to confirm changing reimbursement from Direct -> Indirect", async () => {
    const mocks = [
      ...withOrgDwollaCustomerDirectOptionSelectedMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByTestId, findByText, rerender } = render(<TestComponent mocks={mocks} />);
    await wait();

    let editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    let indirectReimbursementOptionButton = await findByTestId(
      "indirect-reimbursement-option-input",
    );
    let directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");

    expect(indirectReimbursementOptionButton).not.toBeChecked();
    expect(directReimbursementOptionButton).toBeChecked();

    fireEvent.click(indirectReimbursementOptionButton);

    await wait(); // Wait for state to update

    const updatePolicyButton = await findByTestId("update-policy-btn");

    fireEvent.click(updatePolicyButton);

    expect(
      await findByText(`Are you sure you want to enable the ‘indirect’ policy?`),
    ).toBeInTheDocument();

    const SaveChangesButton = await findByText("Save changes");
    fireEvent.click(SaveChangesButton);

    const updatedMocks = [
      ...withOrgDwollaCustomerMock, // isDirectReimbursable = false
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    rerender(<TestComponent mocks={updatedMocks} />);

    editPolicyButton = await findByTestId("edit-policy-btn");

    fireEvent.click(editPolicyButton);

    indirectReimbursementOptionButton = await findByTestId("indirect-reimbursement-option-input");
    directReimbursementOptionButton = await findByTestId("direct-reimbursement-option-input");

    expect(indirectReimbursementOptionButton).toBeChecked();
    expect(directReimbursementOptionButton).not.toBeChecked();
  });

  it("should display frequency options when switching to Direct", async () => {
    const mocks = [
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    const editButton = await findByRole("button", { name: "Edit" });
    fireEvent.click(editButton);

    expect(await findByText("Policy type")).toBeInTheDocument();
    expect(queryByText("Frequency")).not.toBeInTheDocument();

    let directReimbursementRadio = await findByRole("radio", {
      name: "Direct",
    });

    expect(directReimbursementRadio).not.toBeChecked();

    fireEvent.click(directReimbursementRadio);

    directReimbursementRadio = await findByRole("radio", {
      name: "Direct",
    });

    const defaultRadio = await findByRole("radio", {
      name: "Semi-monthly",
    });

    expect(directReimbursementRadio).toBeChecked();
    expect(await findByText("Frequency")).toBeInTheDocument();
    expect(defaultRadio).toBeChecked();
  });

  it("should display a required dropdown when Weekly is selected", async () => {
    let called = false;
    const updateMock = {
      request: {
        query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
        variables: {
          orgID: ORG_ID,
          isDirectReimbursable: true,
          paymentSchedule: {
            cadence: "weekly",
            value: DAY_TUE,
          },
        },
      },
      result: () => {
        called = true;
        return {
          data: {
            updateDirectReimbursementOrgPolicy: {
              response: "Success",
              __typename: "SuccessResponse",
            },
          },
        };
      },
    };

    const mocks = [
      updateMock,
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    fireEvent.click(
      await findByRole("radio", {
        name: "Direct",
      }),
    );

    expect(queryByText("Day of the week")).not.toBeInTheDocument();

    const weeklyRadio = await findByRole("radio", { name: "Weekly" });
    fireEvent.click(weeklyRadio);

    expect(await findByText("Day of the week")).toBeInTheDocument();
    expect(await findByText("Transfers occur every week on ...")).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Update" }));
    expect(await findByText("Please select a day of the week")).toBeInTheDocument();

    const dropdown = await findByRole("combobox");
    fireEvent.click(dropdown);

    const tuesday = await findByText("Tuesday");
    expect(tuesday).toBeInTheDocument();

    fireEvent.click(tuesday);
    expect(await findByText("Transfers occur every week on Tuesday.")).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Update" }));
    fireEvent.click(await findByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(called).toBe(true));
  });

  it("should display Semi-monthly options radios when Semi-Monthly is selected", async () => {
    let called = false;
    const updateMock = {
      request: {
        query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
        variables: {
          orgID: ORG_ID,
          isDirectReimbursable: true,
          paymentSchedule: {
            cadence: "fifteenthAndLast",
          },
        },
      },
      result: () => {
        called = true;
        return {
          data: {
            updateDirectReimbursementOrgPolicy: {
              response: "Success",
              __typename: "SuccessResponse",
            },
          },
        };
      },
    };

    const mocks = [
      updateMock,
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    fireEvent.click(
      await findByRole("radio", {
        name: "Direct",
      }),
    );

    const semiRadio = await findByRole("radio", { name: "Semi-monthly" });
    fireEvent.click(semiRadio);

    expect(await findByText("Options")).toBeInTheDocument();
    expect(
      await findByText("Transfers occur on the 1st and 15th days of each month."),
    ).toBeInTheDocument();
    fireEvent.click(await findByRole("radio", { name: "15th and last days of each month" }));
    expect(
      await findByText("Transfers occur on the 15th and last days of each month."),
    ).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Update" }));
    fireEvent.click(await findByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(called).toBe(true));
  });

  it("should display a required dropdown when Monthly is selected", async () => {
    let called = false;
    const updateMock = {
      request: {
        query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
        variables: {
          orgID: ORG_ID,
          isDirectReimbursable: true,
          paymentSchedule: {
            cadence: "monthly",
            value: 5,
          },
        },
      },
      result: () => {
        called = true;
        return {
          data: {
            updateDirectReimbursementOrgPolicy: {
              response: "Success",
              __typename: "SuccessResponse",
            },
          },
        };
      },
    };

    const mocks = [
      updateMock,
      ...withOrgDwollaCustomerMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    fireEvent.click(
      await findByRole("radio", {
        name: "Direct",
      }),
    );

    expect(queryByText("Day of the month")).not.toBeInTheDocument();

    const monthlyRadio = await findByRole("radio", { name: "Monthly" });
    fireEvent.click(monthlyRadio);

    expect(await findByText("Day of the month")).toBeInTheDocument();
    expect(await findByText("Transfers occur on the ... day of each month.")).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Update" }));
    expect(await findByText("Please select a day of the month")).toBeInTheDocument();

    const dropdown = await findByRole("combobox");
    fireEvent.click(dropdown);

    const fifth = await findByText("5th");
    expect(fifth).toBeInTheDocument();

    fireEvent.click(fifth);
    expect(await findByText("Transfers occur on the 5th day of each month.")).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Update" }));
    fireEvent.click(await findByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(called).toBe(true));
  });

  // TODO: Kevin Tran - This needs to be looked at as its flaky
  it.skip("should load schedule settings from the cloud", async () => {
    const paymentPolicySetupMock = {
      request: {
        query: GET_ORG_DWOLLA_CUSTOMER_INFO,
        variables: { orgID: ORG_ID },
      },
      result: {
        data: {
          orgDwollaCustomerInfo: {
            customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
            isDirectReimbursable: true,
            paymentSchedule: {
              cadence: CADENCE_WEEKLY,
              value: DAY_TUE,
            },
            __typename: "DwollaCustomerID",
          },
        },
      },
    };

    const mocks = [
      paymentPolicySetupMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    expect(await findByText(/Transfers occur every week on Tuesday./)).toBeInTheDocument();

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    const directRadio = await findByRole("radio", { name: "Direct" });
    expect(directRadio).toBeChecked();

    const weeklyRadio = await findByRole("radio", { name: "Weekly" });
    expect(weeklyRadio).toBeChecked();
  });

  it("should skip modal when only making changes to the schedule", async () => {
    let called = false;
    const paymentPolicySetupMock = {
      request: {
        query: GET_ORG_DWOLLA_CUSTOMER_INFO,
        variables: { orgID: ORG_ID },
      },
      result: {
        data: {
          orgDwollaCustomerInfo: {
            customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
            isDirectReimbursable: true,
            isDailyScheduleAllowed: true,
            paymentSchedule: {
              cadence: CADENCE_WEEKLY,
              value: DAY_TUE,
            },
            __typename: "DwollaCustomerID",
          },
        },
      },
    };

    const updateMock = {
      request: {
        query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
        variables: {
          orgID: ORG_ID,
          isDirectReimbursable: true,
          paymentSchedule: {
            cadence: "daily",
          },
        },
      },
      result: () => {
        called = true;
        return {
          data: {
            updateDirectReimbursementOrgPolicy: {
              response: "Success",
              __typename: "SuccessResponse",
            },
          },
        };
      },
    };

    const mocks = [
      updateMock,
      paymentPolicySetupMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
      paymentPolicySetupMock,
    ];

    const { findByRole, queryByText, findByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    fireEvent.click(await findByRole("radio", { name: "Daily" }));
    fireEvent.click(await findByRole("button", { name: "Update" }));

    await waitFor(async () => expect(await findByText(/Changes saved/)).toBeInTheDocument());

    expect(
      await findByText(/Changes to the reimbursement settings have been saved./),
    ).toBeInTheDocument();
    expect(called).toBe(true);
  });

  it('should hide the "daily" option when isDailyScheduleAllowed is false', async () => {
    const paymentPolicySetupMock = {
      request: {
        query: GET_ORG_DWOLLA_CUSTOMER_INFO,
        variables: { orgID: ORG_ID },
      },
      result: {
        data: {
          orgDwollaCustomerInfo: {
            customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
            isDirectReimbursable: true,
            isDailyScheduleAllowed: false,
            paymentSchedule: {
              cadence: CADENCE_WEEKLY,
              value: DAY_TUE,
            },
            __typename: "DwollaCustomerID",
          },
        },
      },
    };

    const mocks = [
      paymentPolicySetupMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
      paymentPolicySetupMock,
    ];

    const { findByRole, queryByText, queryByRole } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    expect(queryByRole("radio", { name: "Daily" })).not.toBeInTheDocument();
  });

  it('should show the "daily" option when isDailyScheduleAllowed is true', async () => {
    const paymentPolicySetupMock = {
      request: {
        query: GET_ORG_DWOLLA_CUSTOMER_INFO,
        variables: { orgID: ORG_ID },
      },
      result: {
        data: {
          orgDwollaCustomerInfo: {
            customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
            isDirectReimbursable: true,
            isDailyScheduleAllowed: true,
            paymentSchedule: {
              cadence: CADENCE_WEEKLY,
              value: DAY_TUE,
            },
            __typename: "DwollaCustomerID",
          },
        },
      },
    };

    const mocks = [
      paymentPolicySetupMock,
      ...withVerifiedBusinessDwollaCustomerMock,
      ...withVerifiedFundingSourceMock,
      ...withOrgDwollaCustomerMock,
      paymentPolicySetupMock,
    ];

    const { findByRole, queryByText } = render(<TestComponent mocks={mocks} />);

    await waitFor(() =>
      expect(queryByText("You have no verified bank accounts.")).not.toBeInTheDocument(),
    );

    fireEvent.click(await findByRole("button", { name: "Edit" }));
    expect(await findByRole("radio", { name: "Daily" })).toBeInTheDocument();
  });
});
