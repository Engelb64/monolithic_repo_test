import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";

import { RoleCode } from "@core/access-checker";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";
import TripModal from "../TripModal";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: "123",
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
  roles: [RoleCode.TM],
};

const expenseDetailsContextMock = {};

const TestComponent = ({ mocks, modalType, authUser = authUserMock, visible = true, ...rest }) => (
  <MockedProvider mocks={mocks}>
    <ExpenseDetailsContext.Provider value={expenseDetailsContextMock}>
      <AuthUserContext.Provider value={authUser}>
        <TripModal {...rest} modalType={modalType} visible={visible} />
      </AuthUserContext.Provider>
    </ExpenseDetailsContext.Provider>
  </MockedProvider>
);

describe("Trip Modal component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should display the page without crashing for create trip", async () => {
    const { findByText } = render(<TestComponent mocks={[]} modalType="create" />);
    expect(await findByText("Create a new trip")).toBeInTheDocument();
    expect(await findByText("Trip name")).toBeInTheDocument();
    expect(await findByText("Group trip")).toBeInTheDocument();
    expect(await findByText("Create Trip")).toBeInTheDocument();
  });

  it("should display the page without crashing for edit trip", async () => {
    const { findByText } = render(<TestComponent mocks={[]} modalType="edit" />);
    expect(await findByText("Edit trip")).toBeInTheDocument();
    expect(await findByText("Trip name")).toBeInTheDocument();
    expect(await findByText("Group trip")).toBeInTheDocument();
    expect(await findByText("Save")).toBeInTheDocument();
  });
  it("should show validation error based on component rules", async () => {
    const { getByLabelText, getByText } = render(<TestComponent mocks={[]} modalType="create" />);

    await wait();
    const createTripButton = getByText("Create Trip");
    fireEvent.click(createTripButton);

    expect(getByText("Enter a name for your trip")).toBeInTheDocument();

    const tripName = getByLabelText("Trip name");
    expect(tripName).toBeInTheDocument();

    fireEvent.change(tripName, {
      target: {
        value: `Frodo & Sam's Backpacking Trip to Mordor oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo`,
      },
    });

    fireEvent.click(createTripButton);

    expect(getByText("Trip name cannot be more than 255 characters.")).toBeInTheDocument();

    expect(getByText("Enter a type for your trip")).toBeInTheDocument();
    expect(getByText("Select a date range")).toBeInTheDocument();
  });

  it("should not display modal if visible=false", async () => {
    const { queryByText } = render(<TestComponent mocks={[]} modalType="create" visible={false} />);
    expect(queryByText("Create a new trip")).not.toBeInTheDocument();
    expect(queryByText("Trip name")).not.toBeInTheDocument();
    expect(queryByText("Group trip")).not.toBeInTheDocument();
    expect(queryByText("Create Trip")).not.toBeInTheDocument();
  });
});
