import { render } from "@testing-library/react";

import {
  afterEach,
  authUserDwollaCustomerMock,
  authUserMock,
  beforeEach,
  delegateOfMock,
  getExpenseSuccessMock,
  getLoadNextExpenseIDsEmptyMock,
  orgDirectReimbursmentDwollaCustomerMock,
  TestComponent,
  travelFields,
  travelForm,
} from "./mocks";

describe("ExpenseDetailsPage component with Travel Details section", () => {
  beforeEach(beforeEach);

  afterEach(afterEach);
  it("should render without crashing", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getExpenseSuccessMock({
            fields: {
              mileage: null,
              reimbursement: null,
              forex: null,
              travel: travelFields({ isTrip: true }),
              __typename: "Fields",
            },
            form: travelForm({ isTrip: true }),
          }),
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...authUserDwollaCustomerMock,
          getLoadNextExpenseIDsEmptyMock,
        ]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("Travel Details")).toBeInTheDocument();
    expect(await findByText("This is not a trip expense")).toBeInTheDocument();
    expect(await findByText("Traveler")).toBeInTheDocument();
  });

  it("should render the add to trip button", async () => {
    const { findByText, findByRole } = render(
      <TestComponent
        mocks={[
          ...getExpenseSuccessMock({
            fields: {
              mileage: null,
              reimbursement: null,
              forex: null,
              travel: travelFields({ isTrip: false }),
              __typename: "Fields",
            },
            form: travelForm({ isTrip: false }),
          }),
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...authUserDwollaCustomerMock,
          getLoadNextExpenseIDsEmptyMock,
        ]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("Travel Details")).toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Add to trip/i });
    expect(submitButton).toBeInTheDocument();
    expect(await findByText("Traveler")).toBeInTheDocument();
  });

  it("should be able to render Message Fields like any other field", async () => {
    const msgField = {
      ID: "3bce2547-915e-4c9d-95a8-75c92ce0f124",
      referenceID: null,
      definitionParams: null,
      isEnabled: false,
      isRequired: false,
      isVisible: true,
      isUserDefined: false,
      _name: "Processing booking data",
      name: "Processing booking data",
      optionKey: "name",
      property: "message.travel.waitForL2Airfare",
      readProperty: "message.travel.waitForL2Airfare",
      style: "",
      valueType: "string",
      _uiType: "message",
      uiType: "message",
      visibilityRuleIDs: null,
      _values: null,
      values: null,
      offset: null,
      type: "Message",
      totalValuesSize: null,
      expenseID: "e5ba6708-0b37-47b2-8237-2e079383af24",
      calculatedProperties: null,
      _defaultValue: null,
      defaultValue: null,
      data: {
        title: "Processing booking data",
        subtitle: "We are retrieving more data about this booking",
        __typename: "EvaluatedExpenseFormFieldData",
      },
      isInteractive: false,
      __typename: "EvaluatedExpenseFormField",
      fields: null,
    };

    const form = travelForm({ isTrip: false });
    const tripDetailsSection = form.fields[0];
    tripDetailsSection.fields.push(msgField);

    const { findByText } = render(
      <TestComponent
        mocks={[
          ...getExpenseSuccessMock({
            fields: {
              mileage: null,
              reimbursement: null,
              forex: null,
              travel: travelFields({ isTrip: false }),
              __typename: "Fields",
            },
            form,
          }),
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...authUserDwollaCustomerMock,
          getLoadNextExpenseIDsEmptyMock,
        ]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("Travel Details")).toBeInTheDocument();

    expect(await findByText(msgField.data.title)).toBeInTheDocument();
  });
});
