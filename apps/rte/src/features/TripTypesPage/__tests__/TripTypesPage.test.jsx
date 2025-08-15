import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import Index from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  ADD_EXPENSE_FIELD_VALUE,
  GET_CATEGORY_VALUES,
  GET_PAGE_CONTEXT,
  GET_TRIP_TYPES_VALUES,
  UPDATE_EXPENSE_FIELD_ITEM_VALUES,
} from "../../../common/useTripTypes";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import {
  EDIT_TRIP_TYPE,
  EDIT_TRIP_TYPE_CATEGORY,
  EDIT_TRIP_TYPE_SAVE,
  NEW_TRIP_TYPE,
  NEW_TRIP_TYPE_CATEGORY,
  NEW_TRIP_TYPE_DELETE,
  NEW_TRIP_TYPE_SAVE,
} from "../constants";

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
  roles: [RoleCode.insightsViewer],
  toggles: [featureFlags.USER_TRAVEL],
};

const mockCategories = [
  {
    name: "test1",
    ID: "1",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test2",
    ID: "2",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test3",
    ID: "3",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test4",
    ID: "4",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
];

const mockTripType = [
  {
    ID: "mockFirsTripType",
    name: "Firs Trip Type",
    category: mockCategories[0].ID,
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockSecondTripType",
    name: "Second Trip Type",
    category: mockCategories[1].ID,
    isDeleted: true,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockThirdTripType",
    name: "Third Trip Type",
    category: mockCategories[2].ID,
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockFourthTripType",
    name: "Fourth Trip Type",
    category: mockCategories[3].ID,
    isDeleted: true,
    __typename: "ExpenseFieldValue",
  },
];

const tripTypeField = {
  ID: "33a32697-c5f6-4353-8b4b-209924227cae",
  name: "Trip Type",
  property: "fields.travel.tripTypeID",
  __typename: "ExpenseField",
};

const tripTypeCategoryField = {
  ID: "46a6fddf-97c5-442e-87f7-a07cd1ba2895",
  name: "Trip Type Categories",
  property: "fields.travel.tripTypeCategory",
  __typename: "ExpenseField",
};

const mockNewTripType = {
  ID: "Test",
  name: "TEST",
  category: mockCategories[0].ID,
  isDeleted: false,
  __typename: "ExpenseFieldValue",
};

const mocksRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
    },
    result: {
      data: {
        expenseFields: [tripTypeField, tripTypeCategoryField],
        __typename: "ExpenseFields",
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockTripType,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_CATEGORY_VALUES,
      variables: {
        fieldID: tripTypeCategoryField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockCategories,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: [...mockTripType, mockNewTripType],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const mocksEmptyRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
    },
    result: {
      data: {
        expenseFields: [tripTypeField, tripTypeCategoryField],
        __typename: "ExpenseFields",
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: [],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_CATEGORY_VALUES,
      variables: {
        fieldID: tripTypeCategoryField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockCategories,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: ADD_EXPENSE_FIELD_VALUE,
      awaitRefetchQueries: true,
      variables: {
        fieldID: tripTypeField.ID,
        input: {
          name: mockNewTripType.name,
          category: mockNewTripType.category,
        },
      },
    },
    result: {
      data: {
        addExpenseFieldValue: {
          appliedChanges: [],
          notAppliedChanges: [
            {
              changes: {
                name: mockNewTripType.name,
                __typename: "Changes",
              },
              reason: "test",
              __typename: "NotAppliedChanges",
            },
          ],
          __typename: "AddExpenseFieldValue",
        },
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: [],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <Index {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

describe("TripTypesPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
    const closeNotifierBtn = document.querySelectorAll(".ant-notification-notice-close");
    if (closeNotifierBtn.length) fireEvent.click(closeNotifierBtn[0]);
  });

  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    expect(await findByText("Trip Types")).toBeInTheDocument();
  });

  it("should render correct list of types", async () => {
    const { getByText } = render(<TestComponent mocks={mocksRequests} />);
    await waitFor(() => {
      mockTripType.forEach((mockType) => {
        expect(getByText(mockType.name)).toBeInTheDocument();
      });
    });
  });

  it("should search correct trip type", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);
    const searchField = await findByTestId("search-box");
    fireEvent.change(searchField, {
      target: { value: mockTripType[0].name },
    });
    expect(await findByText(mockTripType[0].name)).toBeInTheDocument();
  });

  it("should render empty list of types", async () => {
    const { findByText } = render(<TestComponent mocks={mocksEmptyRequests} />);
    expect(await findByText("No Trip Types created yet")).toBeInTheDocument();
  });

  it("should render add trip type button and show validation after click save", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);
    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();

    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const saveBtn = await findByTestId(NEW_TRIP_TYPE_SAVE);
    const deleteBtn = await findByTestId(NEW_TRIP_TYPE_DELETE);
    expect(saveBtn).toBeEnabled();
    expect(deleteBtn).toBeEnabled();
    fireEvent.click(saveBtn);
    expect(await findByText("Please enter a trip type name")).toBeInTheDocument();
    expect(await findByText("Please select a trip category")).toBeInTheDocument();
  });

  it("should render set incorrect type name", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);
    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();

    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const saveBtn = await findByTestId(NEW_TRIP_TYPE_SAVE);
    const deleteBtn = await findByTestId(NEW_TRIP_TYPE_DELETE);
    const typeNameField = await findByTestId(NEW_TRIP_TYPE);
    expect(saveBtn).toBeEnabled();
    expect(deleteBtn).toBeEnabled();

    fireEvent.change(typeNameField, {
      target: { value: mockTripType[0].name },
    });

    fireEvent.click(saveBtn);
    expect(await findByText("Please enter a different trip type name")).toBeInTheDocument();
    expect(await findByText("Please select a trip category")).toBeInTheDocument();
  });

  it("should show modal after click delete and cancel button", async () => {
    const { findByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();
    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const typeName = await findByTestId(NEW_TRIP_TYPE);
    fireEvent.change(typeName, {
      target: { value: mockNewTripType.name },
    });
    const deleteBtn = await findByTestId(NEW_TRIP_TYPE_DELETE);
    fireEvent.click(deleteBtn);

    const modal = await findByText("Are you sure that you want to delete changes?");
    expect(modal).toBeInTheDocument();
    const cancelBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelBtn);

    expect(addBtn).toBeDisabled();
    expect(deleteBtn).toBeInTheDocument();
  });

  it("should show modal after click delete and ok button", async () => {
    const { findByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();
    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const typeName = await findByTestId(NEW_TRIP_TYPE);
    fireEvent.change(typeName, {
      target: { value: mockNewTripType.name },
    });
    const deleteBtn = await findByTestId(NEW_TRIP_TYPE_DELETE);
    fireEvent.click(deleteBtn);

    const modal = await findByText("Are you sure that you want to delete changes?");
    expect(modal).toBeInTheDocument();
    const okBtn = await findByTestId("ok-modal");
    fireEvent.click(okBtn);

    expect(addBtn).toBeEnabled();
    expect(deleteBtn).not.toBeInTheDocument();
  });

  it("should send success after click save", async () => {
    const { findByTestId, getByRole, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: ADD_EXPENSE_FIELD_VALUE,
              awaitRefetchQueries: true,
              variables: {
                fieldID: tripTypeField.ID,
                input: {
                  name: mockNewTripType.name,
                  category: mockNewTripType.category,
                },
              },
            },
            result: {
              data: {
                addExpenseFieldValue: {
                  appliedChanges: [
                    {
                      ...mockNewTripType,
                      __typename: "ExpenseFieldValue",
                    },
                  ],
                  notAppliedChanges: [],
                  __typename: "AddExpenseFieldValue",
                },
              },
            },
          },
        ]}
      />,
    );

    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();
    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const saveBtn = await findByTestId(NEW_TRIP_TYPE_SAVE);
    const category = await findByTestId(NEW_TRIP_TYPE_CATEGORY);
    const typeName = await findByTestId(NEW_TRIP_TYPE);

    fireEvent.change(typeName, {
      target: { value: mockNewTripType.name },
    });
    fireEvent.click(category);
    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockCategories[0].name);
    fireEvent.click(item);
    fireEvent.click(saveBtn);

    const notifier = await findByText("New trip type have been saved.");

    expect(notifier).toBeInTheDocument();
    expect(addBtn).toBeEnabled();
    expect(saveBtn).not.toBeInTheDocument();
    expect(await findByText(mockNewTripType.name)).toBeInTheDocument();
  });

  it("should send error after click save", async () => {
    const { findByTestId, getByRole, findByText } = render(
      <TestComponent mocks={mocksEmptyRequests} />,
    );

    const addBtn = await findByTestId("add-trip-type-btn");
    expect(addBtn).toBeEnabled();
    fireEvent.click(addBtn);
    expect(addBtn).toBeDisabled();
    const saveBtn = await findByTestId(NEW_TRIP_TYPE_SAVE);
    const category = await findByTestId(NEW_TRIP_TYPE_CATEGORY);
    const typeName = await findByTestId(NEW_TRIP_TYPE);

    fireEvent.change(typeName, {
      target: { value: mockNewTripType.name },
    });
    fireEvent.click(category);
    const dropdown = getByRole("listbox");
    const item = await within(dropdown).findByText(mockCategories[0].name);
    fireEvent.click(item);
    fireEvent.click(saveBtn);

    await waitFor(async () => {
      expect(await findByText("New trip type have not been saved.")).toBeInTheDocument();
      expect(addBtn).toBeDisabled();
      expect(saveBtn).toBeInTheDocument();
    });
  });

  it("should show modal on click deactivate", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_EXPENSE_FIELD_ITEM_VALUES,
              awaitRefetchQueries: true,
              variables: {
                fieldID: tripTypeField.ID,
                listItemID: mockTripType[0].ID,
                input: {
                  ...mockTripType[0],
                  isDeleted: !mockTripType[0].isDeleted,
                },
              },
            },
            result: {
              data: {
                updateExpenseFieldItemValues: {
                  ...mockTripType[0],
                  isDeleted: !mockTripType[0].isDeleted,
                  __typename: "UpdateExpenseFieldItemValues",
                },
              },
            },
          },
        ]}
      />,
    );
    const flyouts = await findByTestId(`actions-${mockTripType[0].name}`);
    fireEvent.click(flyouts);

    const deactivateBtn = await findByText("Deactivate");
    expect(deactivateBtn).toBeInTheDocument();
    fireEvent.click(deactivateBtn);

    const modal = await findByText("Are you sure that you want to deactivate this trip type?");
    expect(modal).toBeInTheDocument();
    const okBtn = await findByTestId("ok-status-modal");
    fireEvent.click(okBtn);
    const notifier = await findByText("Trip type have been deactivated.");
    expect(notifier).toBeInTheDocument();
  });

  it("should show modal on click activate", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_EXPENSE_FIELD_ITEM_VALUES,
              awaitRefetchQueries: true,
              variables: {
                fieldID: tripTypeField.ID,
                listItemID: mockTripType[1].ID,
                input: {
                  ...mockTripType[1],
                  isDeleted: !mockTripType[1].isDeleted,
                },
              },
            },
            result: {
              data: {
                updateExpenseFieldItemValues: {
                  ...mockTripType[1],
                  isDeleted: !mockTripType[1].isDeleted,
                  __typename: "UpdateExpenseFieldItemValues",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();
    const flyouts = await findByTestId(`actions-${mockTripType[1].name}`);
    fireEvent.click(flyouts);

    const deactivateBtn = await findByText("Activate");
    expect(deactivateBtn).toBeInTheDocument();
    fireEvent.click(deactivateBtn);

    const modal = await findByText("Are you sure that you want to activate this trip type?");
    expect(modal).toBeInTheDocument();
    const okBtn = await findByTestId("ok-status-modal");
    fireEvent.click(okBtn);
    const notifier = await findByText("Trip type have been activated.");
    expect(notifier).toBeInTheDocument();
  });

  it("should show edit fields on click edit", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_EXPENSE_FIELD_ITEM_VALUES,
              awaitRefetchQueries: true,
              variables: {
                fieldID: tripTypeField.ID,
                listItemID: mockTripType[1].ID,
                input: {
                  ...mockTripType[1],
                },
              },
            },
            result: {
              data: {
                updateExpenseFieldItemValues: {
                  ...mockTripType[1],
                  isDeleted: !mockTripType[1].isDeleted,
                  __typename: "UpdateExpenseFieldItemValues",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();
    const flyouts = await findByTestId(`actions-${mockTripType[1].name}`);
    fireEvent.click(flyouts);

    const editBtn = await findByText("Edit");
    expect(editBtn).toBeInTheDocument();
    fireEvent.click(editBtn);

    const category = await findByTestId(EDIT_TRIP_TYPE_CATEGORY);
    const typeName = await findByTestId(EDIT_TRIP_TYPE);
    const saveBtn = await findByTestId(EDIT_TRIP_TYPE_SAVE);
    expect(category).toBeInTheDocument();
    expect(typeName).toBeInTheDocument();
    expect(saveBtn).toBeInTheDocument();
    fireEvent.click(saveBtn);

    const modal = await findByText("Are you sure you want to edit trip type?");
    expect(modal).toBeInTheDocument();
    const okBtn = await findByTestId("ok-modal");
    fireEvent.click(okBtn);
    const notifier = await findByText("Trip type have been edited.");
    expect(notifier).toBeInTheDocument();
  });
});
