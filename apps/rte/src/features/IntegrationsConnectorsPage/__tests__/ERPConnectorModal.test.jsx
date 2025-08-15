import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_ERP_AUTH_URL, GET_ERP_CONNECTORS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import ERPConnectorModal, {
  CREATE_ERP_CONNECTION,
  CREATE_ERP_CREDENTIALS,
  GET_ERP_AUTH_FORM,
} from "../ERPConnectorModal";

const qboConnectorMock = {
  ID: "1",
  authorizationURL: "",
  connected: true,
  configured: true,
  name: "Quickbooks Online",
  shortName: "Quickbooks",
  type: ERP_TYPE_CODE.quickbooks,
  areCredentialsValid: true,
};

const erpConnectorMock = {
  ID: "2",
  authorizationURL: "",
  connected: true,
  configured: true,
  name: "Intacct",
  shortName: "Intacct",
  type: ERP_TYPE_CODE.intacct,
  imageURL: "",
  areCredentialsValid: true,
  __typename: "ERPConnector",
};

const qboSuccessMocks = [
  {
    request: {
      query: GET_ERP_AUTH_URL,
      variables: {
        url: `http://localhost/admin/integrations/${ERP_TYPE_CODE.quickbooks}/setup`,
        connectorType: ERP_TYPE_CODE.quickbooks,
      },
    },
    result: {
      data: {
        authorizationURL: {
          URL: "http://foo.com",
          __typename: "AuthorizationURL",
        },
      },
    },
  },
];

const erpSuccessMocks = [
  {
    request: {
      query: CREATE_ERP_CONNECTION,
      variables: {
        input: {
          ID: "2",
          connectorType: ERP_TYPE_CODE.intacct,
        },
      },
    },
    result: {
      data: {
        createErpConnection: {
          ID: "2",
          connected: false,
          type: ERP_TYPE_CODE.intacct,
          __typename: "ERPConnector",
        },
      },
    },
  },
  {
    request: {
      query: GET_ERP_CONNECTORS,
      variables: {},
    },
    result: {
      data: {
        erpConnectors: [erpConnectorMock],
      },
    },
  },
  {
    request: {
      query: GET_ERP_AUTH_FORM,
      variables: {
        connectorType: ERP_TYPE_CODE.intacct,
        forCenter: false,
        isUpdate: false,
      },
    },
    result: {
      data: {
        erpAuthenticationForm: {
          fields: [
            {
              label: "username",
              propertyName: "userName",
              type: "textbox",
              minLength: 3,
              maxLength: 50,
              required: true,
              passwordMustBeVerified: null,
              __typename: "erpAuthenticationField",
            },
          ],
          __typename: "erpAuthenticationForm",
        },
      },
    },
  },

  {
    request: {
      query: GET_ERP_CONNECTORS,
      variables: {},
    },
    result: {
      data: {
        erpConnectors: [erpConnectorMock],
      },
    },
  },
];

const validCredentialsMock = {
  request: {
    query: CREATE_ERP_CREDENTIALS,
    variables: {
      input: {
        ID: "2",
        connectorType: ERP_TYPE_CODE.intacct,
        credentials: JSON.stringify({ userName: "Mr. User Pants" }),
        forCenter: false,
        isUpdate: false,
      },
    },
  },
  result: {
    data: {
      createErpCredentials: {
        ID: "2",
        connected: true,
        type: ERP_TYPE_CODE.intacct,
        __typename: "ERPConnector",
      },
    },
  },
};

const invalidCredentialsMock = {
  request: {
    query: CREATE_ERP_CREDENTIALS,
    variables: {
      input: {
        ID: "2",
        connectorType: ERP_TYPE_CODE.intacct,
        credentials: JSON.stringify({ userName: "Mr. User Pants" }),
      },
    },
  },
  error: new Error("Unauthorized"),
};

const erpErrorMocks = [
  {
    request: {
      query: GET_ERP_AUTH_URL,
      variables: {
        url: `http://localhost/admin/integrations/${ERP_TYPE_CODE.quickbooks}/setup`,
        connectorType: ERP_TYPE_CODE.quickbooks,
      },
    },
    error: new Error("aw shucks"),
  },
];

const authUserMock = {
  toggles: [],
};

const TestComponent = ({
  authUser = authUserMock,
  mocks = qboSuccessMocks,
  connector = qboConnectorMock,
  ...rest
}) => (
  <AuthUserContext.Provider value={authUser}>
    <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers}>
      <ERPConnectorModal connector={connector} {...rest} />
    </MockedProvider>
  </AuthUserContext.Provider>
);

describe("ERPConnectorModal component", () => {
  it("should render UI components", () => {
    const { getByText, getByRole } = render(<TestComponent mocks={qboSuccessMocks} />);
    expect(getByText("Connect Center to Quickbooks Online")).toBeInTheDocument();
    expect(getByRole("img", { name: /quickbooks connection/i })).toBeInTheDocument();
    expect(getByText("Connect to Quickbooks")).toBeInTheDocument();
    expect(getByText("No thanks")).toBeInTheDocument();
  });

  it("should render error", async () => {
    const { getByText } = render(<TestComponent mocks={erpErrorMocks} authUser={authUserMock} />);
    await waitFor(() => {
      expect(getByText(/Oops! Something went wrong. Please try again./i)).toBeInTheDocument();
    });
  });

  it("should set button href to response URL", async () => {
    const { getByTestId } = render(<TestComponent mocks={qboSuccessMocks} />);
    await wait();
    const btn = getByTestId("erp-connect-btn");
    expect(btn).toHaveAttribute("href", "http://foo.com");
  });

  it("should render authentication form and submit when fields are valid", async () => {
    const handleClose = jest.fn();
    const { findByLabelText, getByTestId } = render(
      <TestComponent
        onClose={handleClose}
        connector={erpConnectorMock}
        mocks={[...erpSuccessMocks, validCredentialsMock]}
      />,
    );
    await wait();
    expect(await findByLabelText("username")).toBeInTheDocument();

    const btn = getByTestId("erp-connect-btn");
    fireEvent.click(btn);

    await wait();

    expect(await findByLabelText("username")).toBeInTheDocument();
    expect(handleClose).not.toHaveBeenCalled();

    const usernameField = await findByLabelText("username");
    fireEvent.change(usernameField, { target: { value: "Mr. User Pants" } });
    fireEvent.blur(usernameField);
    fireEvent.click(btn);

    await waitFor(() => {
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it("should render a warning when the credentials passed are not valid", async () => {
    const handleClose = jest.fn();
    const { findByLabelText, getByTestId, getByText } = render(
      <TestComponent
        onClose={handleClose}
        connector={erpConnectorMock}
        mocks={[...erpSuccessMocks, invalidCredentialsMock]}
      />,
    );
    await wait();
    expect(await findByLabelText("username")).toBeInTheDocument();

    const btn = getByTestId("erp-connect-btn");
    fireEvent.click(btn);

    await wait();

    expect(await findByLabelText("username")).toBeInTheDocument();
    expect(handleClose).not.toHaveBeenCalled();

    const usernameField = await findByLabelText("username");
    fireEvent.change(usernameField, { target: { value: "Mr. User Pants" } });
    fireEvent.blur(usernameField);
    fireEvent.click(btn);

    await wait();
    expect(handleClose).not.toHaveBeenCalled();
    expect(getByText("Incorrect login credentials.")).toBeInTheDocument();
  });
});
