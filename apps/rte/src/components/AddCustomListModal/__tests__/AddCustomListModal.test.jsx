import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";

import AddCustomListModal, { CREATE_ERP_SOURCE_TYPE, GET_ERP_CONFIGURATION } from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_ERP_DIMENSIONS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";

const authUserMock = {
  toggles: [],
  organization: { ID: "123", currencyCode: "USD" },
};

const mockCache = new InMemoryCache();

const erpConfiguration = {
  exportSettings: {
    archiveExpenses: true,
    businessExpenses: {
      accountToCredit: {
        externalID: "120",
        name: "Advances Paid",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: {
        ID: "123",
        name: "Basic Journal Entry for Center",
        __typename: "ERPCustomFormSelection",
      },
      accountTypeFilter: [
        "_bank",
        "_creditCard",
        "_otherCurrentAsset",
        "Bank",
        "CreditCard",
        "OthCurrAsset",
      ],
      possibleExportTypes: ["journalEntry"],
      __typename: "ERPExportTypeSelection",
    },
    personalExpenses: {
      accountToCredit: {
        externalID: "910",
        name: "Prepaid Expenses",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: {
        ID: "123",
        name: "Basic Journal Entry for Center",
        __typename: "ERPCustomFormSelection",
      },
      accountTypeFilter: ["_otherCurrentAsset", "_accountsReceivable", "OthCurrAsset", "AcctRec"],
      possibleExportTypes: ["journalEntry"],
      __typename: "ERPExportTypeSelection",
    },
    reimbursableExpenses: {
      accountToCredit: {
        externalID: "111",
        name: "Accounts Payable",
        __typename: "ERPAccountToCredit",
      },
      exportType: "vendorBill",
      form: {
        ID: "105",
        name: "Flores Vendor Bill",
        __typename: "ERPCustomFormSelection",
      },
      accountTypeFilter: null,
      possibleExportTypes: ["journalEntry", "vendorBill"],
      __typename: "ERPExportTypeSelection",
    },
    __typename: "ERPExportSettings",
  },
  importSettings: {
    costCenters: {
      possibleSources: ["class", "department", "location"],
      source: null,
      __typename: "ERPSourceSelection",
    },
    dimensionTypes: [
      {
        name: "Custom Segments",
        type: "customSegment",
        isMappable: false,
        __typename: "ERPDimensionType",
      },
      {
        name: "Custom Lists",
        type: "customList",
        isMappable: true,
        __typename: "ERPDimensionType",
      },
      {
        name: "Standard Lists",
        type: "standardList",
        isMappable: true,
        __typename: "ERPDimensionType",
      },
    ],
    __typename: "ERPImportSettings",
  },
  advancedSettings: {
    exportUnsubmitted: false,
    exportSubmitted: false,
    exportReviewed: true,
    exportReadyToPost: false,
    __typename: "ERPAdvancedSettings",
  },
  __typename: "ERPConfiguration",
};

const customSegments = [
  {
    internalID: "4",
    name: "Project Code",
    key: "4",
    _meta: JSON.stringify({ internalID: "4", scriptID: "CS_project_code" }),
    scriptID: "CS_project_code",
    syncInternalID: null,
    type: "customSegment",
    __typename: "ERPDimension",
  },
];

const customLists = [
  {
    internalID: "67",
    name: "Prospect Status",
    key: "67",
    _meta: JSON.stringify({ internalID: "67", scriptID: "CL_status" }),
    scriptID: "CL_status",
    syncInternalID: null,
    type: "customList",
    __typename: "ERPDimension",
  },
];

const createERPSourceType = jest.fn(() => ({
  data: {
    createERPSourceType: {
      dateTime: null,
      sourceType: "projectCode",
      synced: false,
      __typename: "ERPSourceType",
    },
  },
}));

const connector = {
  ID: "f7bd2b91-885a-4ff1-a5b5-e395716dddb2",
  connected: true,
  configured: true,
  name: "Oracle NetSuite",
  type: "netsuite",
  imageURL: "/static/media/netsuite.e5684e7f.svg",
};

const mocks = [
  {
    request: {
      query: GET_ERP_CONFIGURATION,
    },
    result: {
      data: {
        erpConfiguration,
      },
    },
  },
  {
    request: {
      query: GET_ERP_DIMENSIONS,
      variables: { type: "customSegment" },
    },
    result: {
      data: {
        erpDimensions: customSegments,
      },
    },
  },
  {
    request: {
      query: GET_ERP_DIMENSIONS,
      variables: { type: "customList" },
    },
    result: {
      data: {
        erpDimensions: customLists,
      },
    },
  },
  {
    request: {
      query: CREATE_ERP_SOURCE_TYPE,
      variables: {
        sourceType: "projectCode",
        input: {
          name: "Project Code",
          type: "customSegment",
          syncEnabled: true,
          sourceField: {
            key: "4",
            meta: JSON.stringify({
              internalID: "4",
              scriptID: "CS_project_code",
            }),
          },
        },
      },
    },
    result: createERPSourceType,
  },
];

const TestComponent = ({ authUser = authUserMock, ...rest }) => (
  <MockedProvider
    addTypename
    cache={mockCache}
    mocks={[...mocks]}
    resolvers={localResolvers.resolvers}
  >
    <AuthUserContext.Provider value={authUser}>
      <AddCustomListModal {...rest} />;
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("AddCustomListModal component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });

  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent connector={connector} />);

    const addCustomlistText = await findByText("Oracle NetSuite Custom Fields");

    expect(addCustomlistText).toBeInTheDocument();
  });

  it("should render a list of dimension types to add", async () => {
    const { findByText } = render(<TestComponent connector={connector} />);

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    expect(await findByText("Custom Segments")).toBeInTheDocument();
    expect(await findByText("Custom Lists")).toBeInTheDocument();
    expect(await findByText("Standard Lists")).toBeInTheDocument();
  });

  it("should render a list of dimensions within the selected dimension type", async () => {
    const { findByText } = render(<TestComponent connector={connector} />);

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    const dimensions = await findByText("Custom Segments");
    fireEvent.click(dimensions);

    expect(await findByText("Project Code")).toBeInTheDocument();
  });

  it("should allow the user to select a dimension", async () => {
    const { findByText } = render(<TestComponent connector={connector} />);

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    const dimensions = await findByText("Custom Segments");
    fireEvent.click(dimensions);

    const projectCode = await findByText("Project Code");
    fireEvent.click(projectCode);

    expect(await findByText("Custom Segments / Project Code")).toBeInTheDocument();
  });

  it("should display mapping dropdown when the dimension type is mappable", async () => {
    const { findByText } = render(<TestComponent connector={connector} />);

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    const dimensions = await findByText("Custom Lists");
    fireEvent.click(dimensions);

    const prospectStatus = await findByText("Prospect Status");
    fireEvent.click(prospectStatus);

    expect(await findByText("Custom Lists / Prospect Status")).toBeInTheDocument();

    expect(await findByText("Select a Mapping Field")).toBeInTheDocument();
  });

  it("should NOT display a mapping dropdown when the dimension is not mappable", async () => {
    const { findByText, queryByText } = render(<TestComponent connector={connector} />);

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    const dimensions = await findByText("Custom Segments");
    fireEvent.click(dimensions);

    const projectCode = await findByText("Project Code");
    fireEvent.click(projectCode);

    expect(await findByText("Custom Segments / Project Code")).toBeInTheDocument();

    expect(queryByText("Select a Mapping Field")).not.toBeInTheDocument();
  });

  it("should send a request to create a new source type without a mapping", async () => {
    const onComplete = jest.fn();
    const { findByText, findAllByText } = render(
      <TestComponent connector={connector} onComplete={onComplete} />,
    );

    const customListDropdown = await findByText("Oracle NetSuite Custom Fields");
    fireEvent.click(customListDropdown);

    const dimensions = await findByText("Custom Segments");
    fireEvent.click(dimensions);

    const projectCode = await findByText("Project Code");
    fireEvent.click(projectCode);

    expect(createERPSourceType).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();

    const addCustomField = await findAllByText("Add custom list");
    fireEvent.click(addCustomField[1]);

    await wait(() => expect(createERPSourceType).toHaveBeenCalled());
    await wait(() => expect(onComplete).toHaveBeenCalled());
  });
});
