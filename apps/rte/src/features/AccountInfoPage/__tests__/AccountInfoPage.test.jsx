import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";
import { AVATAR_COLORS } from "@core/ui-legacy/utils/getColorFromString";

import Index from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  GET_PAGE_CONTEXT,
  UPDATE_USER_COLOR,
  UPDATE_USER_PHONE,
} from "../../../common/useAccountInfo";
import { FRAUD_ALERT } from "../../../services/graphql/mutations";
import { GET_ME_CARDS_AND_FRAUD } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";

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
  toggles: [featureFlags.REIMBURSEMENT, featureFlags.CHANGE_AVATAR],
};

const mockColorIndex = AVATAR_COLORS.length - 1;
const mockAvatarColor = AVATAR_COLORS[0];

const mockUser = {
  ID: authUserMock.ID,
  billingAddress: {
    address: "855 106th Ave NE",
    address2: "",
    city: "Bellevue",
    country: "USA",
    postalCode: "98004",
    state: "WA",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  emailAddress: "fm@mosaicdev.domain",
  fullName: "Finance Manager",
  phone: "0975457021",
  fraudEnrolled: true,
  avatarBackgroundColor: AVATAR_COLORS[mockColorIndex],
  __typename: "User",
};

const mockPhoneNumber = "0123456789";

const mocksRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables: { id: authUserMock.ID },
    },
    result: {
      data: {
        user: mockUser,
      },
    },
  },
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables: { id: authUserMock.ID },
    },
    result: {
      data: {
        user: {
          ...mockUser,
          phone: mockPhoneNumber,
        },
      },
    },
  },
];

const mocksRequests2 = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: { id: authUserMock.ID },
    },
    result: {
      data: {
        user: mockUser,
      },
    },
  },
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables: { id: authUserMock.ID },
    },
    result: {
      data: {
        user: {
          ...mockUser,
          avatarBackgroundColor: mockAvatarColor,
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
        <Notifier />
      </AuthUserContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

describe("AccountInfoPage component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
    const closeNotifierBtn = document.querySelectorAll(".ant-notification-notice-close");
    if (closeNotifierBtn.length) fireEvent.click(closeNotifierBtn[0]);
  });

  // TESTS COMPONENT RENDERING
  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={mocksRequests} />);
    expect(getByText("Account info")).toBeInTheDocument();
  });

  it("should render correct personal info", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText("Personal info");
    await findByText(mockUser.fullName);
    await findByText(mockUser.emailAddress);
    await findByText(mockUser.billingAddress.address);
    await findByText(
      `${mockUser.billingAddress?.city}, ${mockUser.billingAddress?.state} ${mockUser.billingAddress?.postalCode}`,
    );
  });

  it("should render correct contact info", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText("Contact info");
    await findByText("+1 (097) 545-7021");
  });
  it("should render correct profile info", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests2} />);
    await findByText("Profile");
    await findByTestId("user-avatar");
    const changeColorBtn = await findByTestId("change-color-btn");
    expect(changeColorBtn).toBeEnabled();
  });

  describe("change avatar color", () => {
    it("should render color table and hide after click cancel", async () => {
      const { findByTestId } = render(<TestComponent mocks={mocksRequests2} />);
      const changeColorBtn = await findByTestId("change-color-btn");
      expect(changeColorBtn).toBeEnabled();

      fireEvent.click(changeColorBtn);
      // Make sure buttons show up
      await findByTestId("save-color-btn");
      const cancelBtn = await findByTestId("cancel-color-btn");
      // Check color table rendering
      await findByTestId("row-0");
      const selectedColor = await findByTestId(`select-${mockColorIndex}`);
      expect(selectedColor).toBeVisible();

      fireEvent.click(cancelBtn);
    });

    it("should not update color if same color selected", async () => {
      const { findByTestId } = render(<TestComponent mocks={mocksRequests2} />);
      const changeColorBtn = await findByTestId("change-color-btn");
      expect(changeColorBtn).toBeEnabled();

      fireEvent.click(changeColorBtn);
      // Load table
      const selectedColor = await findByTestId(`select-${mockColorIndex}`);
      expect(selectedColor).toBeVisible();

      // Select same color
      const colorBtn = await findByTestId(`radio-${mockColorIndex}`);
      fireEvent.click(colorBtn);
      expect(selectedColor).toBeVisible();

      // Save color
      const saveBtn = await findByTestId("save-color-btn");
      fireEvent.click(saveBtn);
    });

    it("should send error after failed color update", async () => {
      const { findByTestId, findByText } = render(
        <TestComponent
          mocks={[
            ...mocksRequests2,
            {
              request: {
                query: UPDATE_USER_COLOR,
                awaitRefetchQueries: true,
                variables: {
                  id: mockUser.ID,
                  input: {
                    avatarBackgroundColor: mockAvatarColor,
                  },
                },
              },
              error: {
                message: "GraphQL Error.",
              },
            },
          ]}
        />,
      );

      const changeColorBtn = await findByTestId("change-color-btn");
      expect(changeColorBtn).toBeEnabled();

      fireEvent.click(changeColorBtn);

      // Load table
      const selectedColor = await findByTestId(`select-${mockColorIndex}`);
      expect(selectedColor).toBeVisible();

      // Select diff color
      const colorBtn = await findByTestId(`radio-0`);
      fireEvent.click(colorBtn);
      const newColor = await findByTestId(`select-0`);
      expect(newColor).toBeVisible();

      // Save color
      const saveBtn = await findByTestId("save-color-btn");
      fireEvent.click(saveBtn);

      await findByText("Avatar color has not been saved.");

      expect(saveBtn).toBeEnabled();
    });

    it("should update color and send success", async () => {
      const { findByTestId } = render(
        <TestComponent
          mocks={[
            ...mocksRequests2,
            {
              request: {
                query: UPDATE_USER_COLOR,
                awaitRefetchQueries: true,
                variables: {
                  id: mockUser.ID,
                  input: {
                    avatarBackgroundColor: mockAvatarColor,
                  },
                },
              },
              result: {
                data: {
                  updateUser: {
                    ID: mockUser.ID,
                    avatarBackgroundColor: mockAvatarColor,
                    __typename: "User",
                  },
                },
              },
            },
          ]}
        />,
      );
      const changeColorBtn = await findByTestId("change-color-btn");
      expect(changeColorBtn).toBeEnabled();

      await wait(async () => {
        fireEvent.click(changeColorBtn);

        // Load table
        const selectedColor = await findByTestId(`select-${mockColorIndex}`);
        expect(selectedColor).toBeVisible();
        // Select diff color
        const colorBtn = await findByTestId(`radio-0`);
        fireEvent.click(colorBtn);
        const newColor = await findByTestId(`select-0`);
        expect(newColor).toBeVisible();

        // Save color
        const saveBtn = await findByTestId("save-color-btn");
        fireEvent.click(saveBtn);
      });

      expect(changeColorBtn).toBeEnabled();
    });
  });

  describe("edit phone number", () => {
    it("should render edit phone input and show validation after click update", async () => {
      const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);
      const editBtn = await findByTestId("edit-contact-info-btn");
      expect(editBtn).toBeEnabled();

      fireEvent.click(editBtn);
      const updateBtn = await findByTestId("update-contact-btn");
      const phoneInput = await findByTestId("phone-input");
      fireEvent.change(phoneInput, {
        target: { value: 1111 },
      });

      fireEvent.click(updateBtn);

      await findByText("Phone number must be 10 characters");

      fireEvent.change(phoneInput, {
        target: { value: "" },
      });

      fireEvent.click(updateBtn);

      await findByText("Please, set the phone number");
    });

    it("should show modal after click edit and cancel button ok", async () => {
      const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

      const editBtn = await findByTestId("edit-contact-info-btn");
      expect(editBtn).toBeEnabled();
      fireEvent.click(editBtn);

      const cancelBtn = await findByTestId("cancel-contact-info-btn");
      fireEvent.click(cancelBtn);

      const modal = getByText("Are you sure you want to cancel edit contact?");
      expect(modal).toBeInTheDocument();

      const okBtn = await findByTestId("ok-modal");
      fireEvent.click(okBtn);

      expect(editBtn).toBeEnabled();
    });

    it("should show modal after click edit and cancel button cancel", async () => {
      const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

      const editBtn = await findByTestId("edit-contact-info-btn");
      expect(editBtn).toBeEnabled();
      fireEvent.click(editBtn);

      const cancelBtn = await findByTestId("cancel-contact-info-btn");
      fireEvent.click(cancelBtn);

      const modal = getByText("Are you sure you want to cancel edit contact?");
      expect(modal).toBeInTheDocument();

      const cancelModalBtn = await findByTestId("cancel-modal");
      fireEvent.click(cancelModalBtn);

      expect(cancelBtn).toBeEnabled();
    });

    it("should render contact info without crashing", async () => {
      const { findByTestId } = render(
        <TestComponent
          mocks={[
            ...mocksRequests,
            {
              request: {
                query: UPDATE_USER_PHONE,
                awaitRefetchQueries: true,
                variables: {
                  id: mockUser.ID,
                  input: {
                    phone: mockPhoneNumber,
                  },
                },
              },
              result: {
                data: {
                  updateUser: {
                    ID: mockUser.ID,
                    phone: mockPhoneNumber,
                    __typename: "User",
                  },
                },
              },
            },
          ]}
        />,
      );
      const editBtn = await findByTestId("edit-contact-info-btn");

      expect(editBtn).toBeInTheDocument();
    });

    it("should send success after click update", async () => {
      const { findByTestId, getByText } = render(
        <TestComponent
          mocks={[
            ...mocksRequests,
            {
              request: {
                query: UPDATE_USER_PHONE,
                awaitRefetchQueries: true,
                variables: {
                  id: mockUser.ID,
                  input: {
                    phone: mockPhoneNumber,
                  },
                },
              },
              result: {
                data: {
                  updateUser: {
                    ID: mockUser.ID,
                    phone: mockPhoneNumber,
                    __typename: "User",
                  },
                },
              },
            },
            {
              request: {
                query: FRAUD_ALERT,
                awaitRefetchQueries: true,
                variables: {
                  enable: true,
                },
              },
              result: {
                data: { fraudAlert: {} },
              },
            },
            {
              request: {
                query: GET_ME_CARDS_AND_FRAUD,
                awaitRefetchQueries: true,
                variables: {
                  limit: 25,
                },
              },
              result: {
                data: {
                  me: {
                    ID: mockUser.ID,
                    phone: mockPhoneNumber,
                    cardItems: [],
                    fraudEnrolled: true,
                    __typename: "User",
                  },
                },
              },
            },
          ]}
        />,
      );

      const editBtn = await findByTestId("edit-contact-info-btn");
      expect(editBtn).toBeEnabled();

      await wait(async () => {
        fireEvent.click(editBtn);
        const updateBtn = await findByTestId("update-contact-btn");
        const phoneInput = await findByTestId("phone-input");
        fireEvent.change(phoneInput, {
          target: { value: mockPhoneNumber },
        });

        fireEvent.click(updateBtn);
      });

      await wait(async () => {
        expect(getByText("+1 (012) 345-6789")).toBeInTheDocument();

        const infoLabel = await findByTestId("info-fraud-label");
        expect(infoLabel).toBeInTheDocument();
      });
    });

    it("should send error after click update", async () => {
      const { findByTestId, findByText } = render(
        <TestComponent
          mocks={[
            ...mocksRequests,
            {
              request: {
                query: UPDATE_USER_PHONE,
                awaitRefetchQueries: true,
                variables: {
                  id: mockUser.ID,
                  input: {
                    phone: mockPhoneNumber,
                  },
                },
              },
              error: {
                message: "GraphQL Error.",
              },
            },
            {
              request: {
                query: FRAUD_ALERT,
                awaitRefetchQueries: true,
                variables: {
                  enable: true,
                },
              },
              result: {
                data: { fraudAlert: {} },
              },
            },
            {
              request: {
                query: GET_ME_CARDS_AND_FRAUD,
                awaitRefetchQueries: true,
                variables: {
                  limit: 25,
                },
              },
              result: {
                data: {
                  me: {
                    ID: mockUser.ID,
                    phone: mockPhoneNumber,
                    cardItems: [],
                    fraudEnrolled: true,
                    __typename: "User",
                  },
                },
              },
            },
          ]}
        />,
      );

      const editBtn = await findByTestId("edit-contact-info-btn");
      expect(editBtn).toBeEnabled();

      fireEvent.click(editBtn);
      const updateBtn = await findByTestId("update-contact-btn");
      const phoneInput = await findByTestId("phone-input");
      fireEvent.change(phoneInput, {
        target: { value: mockPhoneNumber },
      });

      fireEvent.click(updateBtn);

      await findByText("Phone number has not been saved.");

      expect(editBtn).toBeEnabled();
    });
  });
});
