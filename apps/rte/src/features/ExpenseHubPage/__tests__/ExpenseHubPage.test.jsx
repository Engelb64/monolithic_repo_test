import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, wait, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import gql from "graphql-tag";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import ExpenseHubPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import ExpenseBulkActionProvider from "../../../common/ExpenseBulkActionContext";
import { CONFIG_BUTTON_CONTAINER_ID } from "../../../components/ExpenseHubConfiguration/ConfigurationButton";
import { GET_EXPENSEHUB_CONFIGURED_FIELDS } from "../../../components/ExpenseHubConfiguration/ConfigurationContext";
import { GET_EXPENSES_VIEW_TABLE } from "../../../components/Expenses/ExpensesTable/ExpensesTableQueries";
import { CREATE_EXPENSE_EXPORT } from "../../../services/graphql/mutations";
import {
  EXPENSES_THUMBNAILS,
  GET_ERP_SOURCE_TYPES,
  GET_JOB,
  GET_JOBS,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import AsyncJobs from "../../AsyncJobs";
import { GET_EXPENSE_FIELDS, GET_EXPORT_FORMS } from "../../ExportConfigurationPage";
import expenses from "../forTests/Expenses";

jest.setTimeout(10000);

jest.mock("../../../services/rest/api");

jest.mock("../../../services/rest/expenses/api", () => ({
  getSpendKPI: () => Promise.resolve({}),
  getSpendKPIQueryKey: () => ["mockSpendKPICacheKey"],
}));

const mockCache = new InMemoryCache();

const userMock = {
  ID: "46",
  fullName: "Bernie Sanders",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  costCenters: ["123"],
  __typename: "User",
};

const authUserMock = {
  ID: "808",
  roles: [RoleCode.FM],
  fullName: "Israel Kaʻanoʻi Kamakawiwoʻole",
  delegateOf: [],
  costCenters: ["456"],
  organization: { currencyCode: "USD" },
  __typename: "User",
};

const erpConnectorsMock = [
  {
    ID: 1,
    type: "ERP",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "QuickBooks",
    __typename: "ErpConnector",
    areCredentialsValid: true,
  },
];

const erpSourceTypesMocks = [
  {
    dateTime: "2021-05-12T00:05:34.524Z",
    description: `Import expense accounts from ${erpConnectorsMock[0].shortName}.`,
    error: null,
    label: "Expense Types",
    mappingField: null,
    mappingName: null,
    scriptID: null,
    sourceField: null,
    sourceType: "expensetypes",
    syncDateTime: "2021-05-12T00:05:34.524Z",
    syncInternalID: null,
    synced: true,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: "2021-05-12T00:05:34.524Z",
    description: `Import departments from ${erpConnectorsMock[0].shortName}.`,
    error: null,
    label: "Cost Centers",
    mappingField: null,
    mappingName: null,
    scriptID: null,
    sourceField: null,
    sourceType: "costcenters",
    syncDateTime: "2021-05-12T00:05:34.524Z",
    syncInternalID: null,
    synced: true,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
];

const erpSourceTypesIncompleteMocks = [
  {
    dateTime: null,
    description: `Import expense accounts from ${erpConnectorsMock[0].shortName}.`,
    error: null,
    label: "Expense Types",
    mappingField: null,
    mappingName: null,
    scriptID: null,
    sourceField: null,
    sourceType: "expensetypes",
    syncDateTime: null,
    syncInternalID: null,
    synced: false,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: "2021-05-12T00:05:34.524Z",
    description: `Import departments from ${erpConnectorsMock[0].shortName}.`,
    error: null,
    label: "Cost Centers",
    mappingField: null,
    mappingName: null,
    scriptID: null,
    sourceField: null,
    sourceType: "costcenters",
    syncDateTime: "2021-05-12T00:05:34.524Z",
    syncInternalID: null,
    synced: true,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
];

const unassignedLabel = "Unassigned";

const expenseTypes = [
  {
    ID: "cc738657-bdb7-4d5f-9e22-45c8a1bbd779",
    name: "Advertising Services",
    isDeleted: false,
    __typename: "ExpenseType",
  },
  {
    ID: "b27b45f8-c15e-457e-b511-15ebd80f72ed",
    name: "Airfare",
    isDeleted: false,
    __typename: "ExpenseType",
  },
  {
    ID: "6b4a5dcb-ea59-4600-a998-bbbd4a58319c",
    name: "Equipment",
    isDeleted: false,
    __typename: "ExpenseType",
  },
];

const costCenters = [
  {
    __typename: "CostCenter",
    name: "Company 1",
    approvers: [],
    archived: false,
    externalID: "100",
    ID: "123",
    spenders: [authUserMock.ID],
    parentID: null,
  },
  {
    __typename: "CostCenter",
    name: "Company 2",
    approvers: [],
    archived: false,
    externalID: "200",
    ID: "456",
    spenders: [authUserMock.ID],
    parentID: null,
  },
];

const expense = {
  ID: "699ec6e6-a3ae-4194-884f-a9d800b8dfa5",
  costCenterName: null,
  costCenterID: null,
  expenseTypeID: null,
  postedDateTime: "2023-10-02T16:36:09.000Z",
  dateTime: "2023-10-02T16:36:09.000Z",
  isMileage: true,
  userID: "5c79d4196309a82ea0e01adf",
  userFullName: "Bernie Sanders",
  userAvatarBackgroundColor: null,
  customFields:
    '{"bbAa_d1ad72ab-78a6-4c6c-bc52-383687806bf9":"\'99\'","nissan_8d0f5908-a79d-4f8c-bf8b-6083d359a3d4":"Supra","000BugBash2_4d4a0a52-2101-444e-8ae1-71018955bf41":"one","bugBash0214_20eb750b-1d24-4a3e-a3a6-0f87184243df":"Large","bugBash22062022_c1009ae9-1bac-4f0d-9bda-dd81651ac4a4":"3","bugBashApril46_dac42cbc-b6fc-4e9f-93b6-4b361768a3fa":"2am44","2_172c7b1b-8d1d-4b5d-b42f-22d6a77b0844":"4","qaBugBash_05672ba4-8cb2-4909-b71f-50f385b42727":"1","tempBashField_b8c2e64a-1262-40ad-ae7c-abdfbd55901d":"1","testCv3131481_f6e1f642-6571-4866-afcc-a82372063421":"1","bugBash17052023_2b942b87-e1af-42af-a815-c9e505db611a":"test","999BugbashTestcase1_d6fdbf4f-880b-47a7-8c37-7140aba8b920":"case1","000Bugbash_229eed34-c446-408b-9561-cb048d4c996f":"test 1","newField_f2fabf4d-9f75-40fd-bd0b-0e33cacdc815":"1","companyCode_a509228f-88b8-487e-b25a-c194e3f0c93f":"1-USA","138352_76e950b3-e754-42b4-9fa3-360547dd9f1b":"1405 . Employee Advance","1_c5cfb629-e18a-407c-b2e1-5bbb3cb6bc69":"1","bugBashMykola1_d6ea7ce6-317e-4dae-80ee-13ab6abad02d":"bb3","1370810K_b92fd290-96d6-4580-819e-077e890ad2f4":"100","audi_d9a219c8-8065-4add-82c5-849a737162f2":"a4","000BugBash0607_0f12f985-e838-4391-b5e1-f2102827d365":"10","138351_750e7463-7dbd-4590-a748-59833c307622":"1405 . Employee Advance","bugBash0604_56f1c185-2822-4469-9158-bb847dd74423":"Peugeot 2008","distanceUnits":"mi","isRoundTrip":false,"route":[{"location":{"lng":-116.2023137,"lat":43.6150186},"label":"Boise, ID, USA","ID":"ChIJnbRH6XLxrlQRm51nNpuYW5o"},{"location":{"lng":-74.0059728,"lat":40.7127753},"label":"New York, NY, USA","ID":"ChIJOwg_06VPwokRYv534QaPC8g"}],"distance":247630.00000000003,"distanceMode":"Calculate by route"}',
  hasAutogeneratedReceipt: false,
  hasReceipts: true,
  receiptAffidavit: {
    receiptAffidavitAvailable: false,
    __typename: "ReceiptAffidavit",
  },
  typesOfReceipts: ["image/png"],
  merchant: {
    ID: "26bbeeb5-db47-4b91-888d-e93523fa3307",
    name: "Mileage",
    __typename: "Merchant",
  },
  fields: {
    mileage: {
      distanceMode: "Calculate by route",
      __typename: "MileageField",
    },
    __typename: "Fields",
  },
  expenseTypeName: "Travels",
  currentApprover: {
    user: {
      ID: userMock.ID,
      fullName: userMock.fullName,
      __typename: "CurrentApproverUser",
    },
    __typename: "CurrentApprover",
  },
  approvers: [
    {
      status: "pending",
      userID: userMock.ID,
      userFullName: userMock.fullName,
      avatarBackgroundColor: null,
      __typename: "ExpenseApprover",
    },
  ],
  approvedBy: null,
  rejectedBy: null,
  costCenter: null,
  expenseType: null,
  purpose: null,
  attendees: null,
  notes: null,
  isPersonal: false,
  hasSplits: false,
  bubbles: [
    {
      title: "Reimbursable",
      bgColor: "#001C3D",
      titleColor: "#FFFFFF",
      groupType: "outOfPocketGroup",
      items: [
        {
          title: null,
          flagType: null,
          flagID: null,
          text: "The expense is reimbursable.",
          __typename: "BubbleItem",
        },
      ],
      __typename: "Bubble",
    },
  ],
  amount: 10000,
  currencyCode: "USD",
  status: "submitted",
  isTransactionSettled: true,
  approvedDateTime: null,
  rejectedDateTime: null,
  isOOP: true,
  exportInfo: null,
  splits: [],
  lockInfo: {
    originatorId: "foo",
    isLocked: false,
    __typename: "LockInfo",
  },
  card: null,
  __typename: "Expense",
};

const paginationMock = {
  next: null,
  offset: null,
  pages: 2,
  previousOffset: "1574278152000|reversed",
  totalItems: 51,
  __typename: "Pagination",
};

const expensesMock = {
  items: [expense],
  pagination: paginationMock,
  __typename: "Expenses",
};

const expensesForPagination = {
  items: expenses,
  pagination: paginationMock,
  __typename: "Expenses",
};

const filePostingDateFieldMock = {
  ID: "3a0673e1-3039-471c-91c3-07a246065302",
  name: "File Posting Date",
  description: null,
  property: null,
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["export"],
  defaultValue: null,
  values: null,
  uiType: FIELD_UI_TYPES.inputText,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const exportFormMock = {
  ID: "1582c2a2-9552-4530-b6e5-30f7c1fae6323",
  name: "Export Form",
  description: null,
  isDeleted: false,
  isUserDefined: false,
  createdDateTime: "2020-05-06T14:52:00.000Z",
  fields: [
    {
      isEnabled: true,
      referenceID: filePostingDateFieldMock.ID,
      decorations: null,
      ID: "postingDateID",
      __typename: "ExpenseFormField",
    },
  ],
  __typename: "ExportForm",
};

const getExpenseFieldsSuccessMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  result: {
    data: {
      expenseFields: [filePostingDateFieldMock],
    },
  },
};

const getExportFormsSuccessMock = {
  request: {
    query: GET_EXPORT_FORMS,
  },
  result: {
    data: {
      exportForms: [exportFormMock],
    },
  },
};

const getExpensesSuccessMock = {
  request: {
    query: GET_EXPENSES_VIEW_TABLE,
    variables: {
      limit: 50,
      viewName: "fm-unsubmitted",
      offset: null,
      sort: null,
    },
  },
  result: {
    data: {
      expensesView: expensesMock,
    },
  },
};

const getExpensesForPagination = {
  request: {
    query: GET_EXPENSES_VIEW_TABLE,
    variables: {
      limit: 50,
      viewName: "fm-unsubmitted",
      offset: null,
      sort: null,
    },
  },
  result: {
    data: {
      expensesView: expensesForPagination,
    },
  },
};
const expensesThumbnailsSuccessMock = {
  request: {
    query: EXPENSES_THUMBNAILS,
    variables: {
      expenses: [
        {
          expenseID: expense.ID,
          userID: expense.userID,
          getMapScreenshot: false,
        },
      ],
    },
  },
  result: {
    data: {
      expensesThumbnails: JSON.stringify({}),
    },
  },
};

const expensesThumbnailsForPaginationSuccessMock = {
  request: {
    query: EXPENSES_THUMBNAILS,
    variables: {
      expenses: expenses.map((x) => ({
        expenseID: x.ID,
        userID: x.userID,
        getMapScreenshot: x.isMileage && x.fields?.mileage?.distanceMode === "Calculate by route",
      })),
    },
  },
  result: {
    data: {
      expensesThumbnails: JSON.stringify({}),
    },
  },
};

const getSourceTypesMock = {
  request: {
    query: GET_ERP_SOURCE_TYPES,
  },
  result: {
    data: {
      erpSourceTypes: erpSourceTypesMocks,
    },
  },
};

const getSourceTypesIncompleteMock = {
  request: {
    query: GET_ERP_SOURCE_TYPES,
  },
  result: {
    data: {
      erpSourceTypes: erpSourceTypesIncompleteMocks,
    },
  },
};

const getJobsSuccessMock = {
  request: {
    query: GET_JOBS,
    variables: {
      limit: -1,
      jobType: "genericbulkoperation",
      operationType: "erpExpenseExport",
    },
  },
  result: {
    data: {
      jobs: {
        items: [
          {
            ID: "1",
            status: "active",
            jobType: "genericbulkoperation",
            operationType: "erpExpenseExport",
            __typename: "Job",
          },
        ],
      },
    },
  },
};

const TestComponent = ({
  mocks = [],
  erpMocks = {
    erpConnectors: erpConnectorsMock,
    refetchERPConnectors: () => erpConnectorsMock,
  },
  authUser = authUserMock,
  ...rest
}) => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <MockedProvider
        cache={mockCache}
        mocks={mocks}
        addTypename
        resolvers={localResolvers.resolvers}
      >
        <AuthUserContext.Provider value={authUser}>
          <ExpenseBulkActionProvider>
            <ERPConnectorsContext.Provider value={erpMocks}>
              <ExpenseHubPage {...rest} />
              <AsyncJobs />
            </ERPConnectorsContext.Provider>
          </ExpenseBulkActionProvider>
        </AuthUserContext.Provider>
      </MockedProvider>
    </MemoryRouter>
  </QueryClientProvider>
);

describe("ExpenseHubPage component", () => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    value: 500,
  });
  beforeEach(async () => {
    await mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
    costCenters.forEach((cc) =>
      mockCache.writeFragment({
        id: `CostCenter:${cc.ID}`,
        fragment: gql`
          fragment costCenter on CostCenter {
            ID
            name
          }
        `,
        data: cc,
      }),
    );
    expenseTypes.forEach((et) =>
      mockCache.writeFragment({
        id: `ExpenseType:${et.ID}`,
        fragment: gql`
          fragment expenseType on ExpenseType {
            ID
            name
            isDeleted
          }
        `,
        data: et,
      }),
    );
  });

  it("should render without crashing", async () => {
    const { findByText } = render(
      <TestComponent mocks={[getExpensesSuccessMock, expensesThumbnailsSuccessMock]} />,
    );
    expect(await findByText("Expense Hub")).toBeInTheDocument();
  });

  it("should render costCenter resolver from cache without costCenterName", async () => {
    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  costCenterID: costCenters[0].ID,
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);
    expect(await findByText(`${costCenters[0].name} • ${unassignedLabel}`)).toBeInTheDocument();
  });

  it("should render costCenter resolver from cache with different costCenterName", async () => {
    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  costCenterID: costCenters[0].ID,
                  costCenterName: "Some different Cost Center Name",
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);

    expect(await findByText(`${costCenters[0].name} • ${unassignedLabel}`)).toBeInTheDocument();
  });

  it("should render costCenter resolver from expense", async () => {
    const costCenterName = "Not exist in costCenters cache";

    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  costCenterID: 321,
                  costCenterName,
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);

    expect(await findByText(`${costCenterName} • ${unassignedLabel}`)).toBeInTheDocument();
  });

  it("should render expenseType resolver from cache without expenseTypeName", async () => {
    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  expenseTypeID: expenseTypes[0].ID,
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);

    expect(await findByText(`${unassignedLabel} • ${expenseTypes[0].name}`)).toBeInTheDocument();
  });

  it("should render expenseType resolver from cache with different expenseTypeName", async () => {
    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  expenseTypeID: expenseTypes[0].ID,
                  expenseTypeName: "Some different Expense Type Name",
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);

    expect(await findByText(`${unassignedLabel} • ${expenseTypes[0].name}`)).toBeInTheDocument();
  });

  it("should render expenseType resolver from expense", async () => {
    const expenseTypeName = "Not exist in expenseTypes cache";

    const mock = [
      {
        ...getExpensesSuccessMock,
        result: {
          data: {
            expensesView: {
              ...expensesMock,
              items: [
                {
                  ...expense,
                  expenseTypeID: "SomeExpenseTypeID",
                  expenseTypeName,
                },
              ],
            },
          },
        },
      },
      expensesThumbnailsSuccessMock,
    ];

    const { findByText } = render(<TestComponent mocks={mock} />);

    expect(await findByText(`${unassignedLabel} • ${expenseTypeName}`)).toBeInTheDocument();
  });

  it("should disable actions for non-FM user", async () => {
    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock];
    const { findByTestId } = render(
      <TestComponent
        mocks={mocks}
        authUser={{
          ...authUserMock,
          roles: [RoleCode.SP],
          permissions: [],
        }}
      />,
    );

    await wait();

    const reportsButton = await findByTestId("expense-reports-btn");
    expect(reportsButton).toBeDisabled();
  });

  it("should show actions for FM user", async () => {
    authUserMock.roles = [RoleCode.FM];

    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock];

    const { findByText } = render(<TestComponent mocks={mocks} />);

    expect(await findByText("Export")).toBeInTheDocument();
  });

  it("should disable erp expense export if anonther job is in progress", async () => {
    authUserMock.toggles = [];
    authUserMock.roles = [RoleCode.FM];

    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock, getJobsSuccessMock];

    const { findByText } = render(<TestComponent mocks={mocks} />);

    const exportButton = await findByText("Export");
    fireEvent.click(exportButton);

    const syncButton = await findByText("Sync with QuickBooks");
    expect(syncButton).toBeInTheDocument();
    expect(syncButton).toHaveAttribute("aria-disabled");
  });

  it("should show erp expense export modal when erp is connected and configured", async () => {
    authUserMock.toggles = [];
    authUserMock.roles = [RoleCode.FM];

    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock, getSourceTypesMock];
    const { findByText, getByText } = render(<TestComponent mocks={mocks} />);

    const exportButton = await findByText("Export");
    fireEvent.click(exportButton);

    const syncButton = getByText(`Sync with ${erpConnectorsMock[0].shortName}`);

    expect(syncButton).toBeInTheDocument();
    fireEvent.click(syncButton);

    expect(
      await findByText(/Only unsynced expenses within the selected date range will be included/i),
    ).toBeInTheDocument();
  });

  it.skip.each(["UTC", "US/Central", "US/Pacific", "Pacific/Auckland"])(
    `should start CSV expense export in CST timezone when user timezone is %s`,
    async (newTZ) => {
      jest.requireActual("moment-timezone").tz.setDefault(newTZ);
      authUserMock.toggles = [];
      authUserMock.roles = [RoleCode.FM];
      const reportName = "some report name";
      const jobID = "9a437941-02e2-4b73-a6a1-022436358e2c";

      const createExpenseExportResponse = jest.fn(() => ({
        data: {
          createExpenseExport: {
            ID: jobID,
            __typename: "ExpenseExport",
          },
        },
      }));

      const getJobPendingStatusResponse = jest.fn(() => ({
        data: {
          job: {
            ID: "9a437941-02e2-4b73-a6a1-022436358e2c",
            operations: null,
            status: "pending",
            timeStamp: "2021-06-15T20:19:27.158Z",
            userCount: 0,
            downloadURI: null,
            warning: null,
            error: null,
            __typename: "Job",
          },
        },
      }));

      const getJobActiveStatusResponse = jest.fn(() => ({
        data: {
          job: {
            ID: "9a437941-02e2-4b73-a6a1-022436358e2c",
            operations: null,
            status: "active",
            downloadURI: null,
            timeStamp: "2021-06-15T20:19:27.158Z",
            warning: null,
            error: null,
            __typename: "Job",
          },
        },
      }));

      const mocks = [
        getExpensesSuccessMock,
        expensesThumbnailsSuccessMock,
        {
          request: {
            query: CREATE_EXPENSE_EXPORT,
            variables: {
              name: reportName,
              start: "2021-06-10T00:00:00-05:00",
              end: "2021-06-10T23:59:59-05:00",
              filterByDate: "postedDateTime",
              expenseStatuses: [
                "unsubmitted",
                "readyToSubmit",
                "submitted",
                "approved",
                "readyToPost",
              ],
              format: "csv",
              filePostingDate: "",
            },
          },
          result: createExpenseExportResponse,
        },
        {
          request: {
            query: GET_JOB,
            variables: {
              id: jobID,
            },
          },
          result: getJobPendingStatusResponse,
        },
        {
          request: {
            query: GET_JOB,
            variables: {
              id: jobID,
            },
          },
          result: getJobActiveStatusResponse,
        },
      ];

      const {
        findByText,
        findByTestId,
        findByLabelText,
        findByTitle,
        findAllByPlaceholderText,
        queryByTestId,
        queryByLabelText,
      } = render(<TestComponent mocks={mocks} />);

      const exportButton = await findByText("Export");
      fireEvent.click(exportButton);

      const reportNameField = await findByLabelText("Report name");
      fireEvent.change(reportNameField, {
        target: { value: "some report name" },
      });

      const dateRangeField = await findByLabelText("Date range");
      const dateRangeTilde = await within(dateRangeField).findByText("~");
      fireEvent.click(dateRangeTilde);

      const postingDateField = queryByLabelText(/Posting date/i);
      expect(postingDateField).not.toBeInTheDocument();

      const startDateFields = await findAllByPlaceholderText("Start date");
      fireEvent.change(startDateFields.at(-1), {
        target: { value: "06/10/2021" },
      });

      const endDateFields = await findAllByPlaceholderText("End date");
      fireEvent.change(endDateFields.at(-1), {
        target: { value: "06/10/2021" },
      });

      const juneTenthButton = await findByTitle("June 10, 2021");
      fireEvent.click(juneTenthButton);
      fireEvent.click(juneTenthButton);

      const submitExportButton = await findByTestId("Submit Export Button");
      fireEvent.click(submitExportButton);

      await waitFor(() => expect(createExpenseExportResponse).toHaveBeenCalled());
      expect(queryByTestId("Submit Export Button")).not.toBeInTheDocument();
      await waitFor(() => expect(getJobPendingStatusResponse).toHaveBeenCalled());
      await waitFor(() => expect(getJobActiveStatusResponse).toHaveBeenCalled());
      expect(await findByText(/Generating export/i)).toBeInTheDocument();
    },
    20000,
  );

  it("should assume CSV export when no ERP is connected", async () => {
    authUserMock.toggles = [];
    authUserMock.roles = [RoleCode.FM];

    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock];
    const erpMocks = {
      erpConnectors: [],
      refetchERPConnectors: () => [],
    };

    const { findByText, queryByText } = render(<TestComponent mocks={mocks} erpMocks={erpMocks} />);
    const exportButton = await findByText("Export");
    fireEvent.click(exportButton);
    expect(await findByText("Name the report and make your selections below.")).toBeInTheDocument();
    expect(queryByText(`Sync with ${erpConnectorsMock[0].shortName}`)).not.toBeInTheDocument();
  });

  it("should show modal when an ERP is connected but not connfigured", async () => {
    authUserMock.toggles = [];
    authUserMock.roles = [RoleCode.FM];

    const mocks = [
      getExpensesSuccessMock,
      expensesThumbnailsSuccessMock,
      getSourceTypesIncompleteMock,
    ];
    erpConnectorsMock[0].configured = false;

    const erpMocks = {
      erpConnectors: erpConnectorsMock,
      refetchERPConnectors: () => erpConnectorsMock,
    };

    const { findByText } = render(<TestComponent mocks={mocks} erpMocks={erpMocks} />);

    const exportButton = await findByText("Export");
    fireEvent.click(exportButton);

    const syncButton = await findByText(`Sync with ${erpConnectorsMock[0].shortName}`);
    expect(syncButton).toBeInTheDocument();
    fireEvent.click(syncButton);

    expect(
      await findByText(
        `Configurations must be completed before you can sync to ${erpConnectorsMock[0].shortName}. Click “Go to Settings” to complete configuration.`,
      ),
    ).toBeInTheDocument();
  });

  it("should show approvers-label with current approver name", async () => {
    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock];
    const { findByTestId } = render(<TestComponent mocks={mocks} />);

    const { findByText } = within(await findByTestId("approvers-label"));
    // now it separated by Highlighter spans but it's here
    expect(await findByText("Approver:")).toBeInTheDocument();
    expect(await findByText(userMock.fullName)).toBeInTheDocument();
  });

  it("should show popover with approvers to expense", async () => {
    const mocks = [getExpensesSuccessMock, expensesThumbnailsSuccessMock];
    const { findByTestId, container } = render(<TestComponent mocks={mocks} />);

    await wait(async () => {
      const approversLabel = await findByTestId("approvers-label");
      fireEvent.mouseEnter(approversLabel);
    });
    // Tooltip does not popup immediately after mouseEnter and
    // findByRole alone for some reason does not work in CI mode
    await wait(async () => {
      const approversPopover = container.querySelectorAll(".ant-popover-inner")?.[0];
      expect(approversPopover).toBeInTheDocument();

      const { getAllByTestId } = within(approversPopover);
      const approversList = getAllByTestId("approver-element");
      expect(approversList.length).toBe(1);
    });
  });

  it("should render page size button", async () => {
    const { findByRole } = render(
      <TestComponent
        mocks={[getExpensesForPagination, expensesThumbnailsForPaginationSuccessMock]}
      />,
    );

    const tabs = await findByRole("tabpanel");
    const pageSizeButton = tabs.querySelector(".ant-select-selection-item");
    expect(pageSizeButton.innerHTML).toEqual("50 / page");
  });

  it.skip("should display File Posting Date fields in Export CSV modal", async () => {
    authUserMock.toggles = [];
    authUserMock.roles = [RoleCode.FM];
    const reportName = "some report name";
    const jobID = "9a437941-02e2-4b73-a6a1-022436358e2c";

    const createExpenseExportResponse = jest.fn(() => ({
      data: {
        createExpenseExport: {
          ID: jobID,
          __typename: "ExpenseExport",
        },
      },
    }));

    const getJobPendingStatusResponse = jest.fn(() => ({
      data: {
        job: {
          ID: "9a437941-02e2-4b73-a6a1-022436358e2c",
          operations: null,
          status: "pending",
          timeStamp: "2021-06-15T20:19:27.158Z",
          userCount: 0,
          downloadURI: null,
          warning: null,
          error: null,
          __typename: "Job",
        },
      },
    }));

    const getJobActiveStatusResponse = jest.fn(() => ({
      data: {
        job: {
          ID: "9a437941-02e2-4b73-a6a1-022436358e2c",
          operations: null,
          status: "active",
          downloadURI: null,
          timeStamp: "2021-06-15T20:19:27.158Z",
          warning: null,
          error: null,
          __typename: "Job",
        },
      },
    }));

    const mocks = [
      getExpensesSuccessMock,
      expensesThumbnailsSuccessMock,
      getExpenseFieldsSuccessMock,
      getExportFormsSuccessMock,
      {
        request: {
          query: CREATE_EXPENSE_EXPORT,
          variables: {
            name: reportName,
            start: "2021-06-10T00:00:00-05:00",
            end: "2021-06-10T23:59:59-05:00",
            filterByDate: "postedDateTime",
            filePostingDate: "September",
            expenseStatuses: [
              "unsubmitted",
              "readyToSubmit",
              "submitted",
              "approved",
              "readyToPost",
            ],
            format: "csv",
          },
        },
        result: createExpenseExportResponse,
      },
      {
        request: {
          query: GET_JOB,
          variables: {
            id: jobID,
          },
        },
        result: getJobPendingStatusResponse,
      },
      {
        request: {
          query: GET_JOB,
          variables: {
            id: jobID,
          },
        },
        result: getJobActiveStatusResponse,
      },
    ];

    const {
      findByText,
      findByTestId,
      findByLabelText,
      findByTitle,
      findAllByPlaceholderText,
      queryByTestId,
    } = render(<TestComponent mocks={mocks} />);

    const exportButton = await findByText("Export");
    fireEvent.click(exportButton);

    const reportNameField = await findByLabelText("Report name");
    fireEvent.change(reportNameField, {
      target: { value: "some report name" },
    });

    const postingDateField = await findByLabelText(/Posting date/i);
    fireEvent.change(postingDateField, {
      target: { value: "September" },
    });

    const dateRangeField = await findByLabelText("Date range");
    const dateRangeTilde = await within(dateRangeField).findByText("~");
    fireEvent.click(dateRangeTilde);

    const startDateFields = await findAllByPlaceholderText("Start date");
    fireEvent.change(startDateFields.at(-1), {
      target: { value: "06/10/2021" },
    });

    const endDateFields = await findAllByPlaceholderText("End date");
    fireEvent.change(endDateFields.at(-1), {
      target: { value: "06/10/2021" },
    });

    const juneTenthButton = await findByTitle("June 10, 2021");
    fireEvent.click(juneTenthButton);
    fireEvent.click(juneTenthButton);

    const submitExportButton = await findByTestId("Submit Export Button");
    fireEvent.click(submitExportButton);

    await wait();

    await waitFor(() => expect(createExpenseExportResponse).toHaveBeenCalled());
    expect(queryByTestId("Submit Export Button")).not.toBeInTheDocument();
    await waitFor(() => expect(getJobPendingStatusResponse).toHaveBeenCalled());
    await waitFor(() => expect(getJobActiveStatusResponse).toHaveBeenCalled());
    expect(await findByText(/Generating export/i)).toBeInTheDocument();
  });

  it("should display fields configuration panel", async () => {
    const expenseHubConfiguredFieldsMock = {
      request: {
        query: GET_EXPENSEHUB_CONFIGURED_FIELDS,
      },
      result: {
        data: {
          me: {
            ID: "user-id",
            expenseHubConfiguredFields: ["1", "2", "3"],
            __typename: "User",
          },
        },
      },
    };

    const expenseFieldsMock = {
      request: {
        query: GET_EXPENSE_FIELDS,
      },
      result: {
        data: {
          expenseFields: [
            {
              ID: "1",
              name: "First field",
              property: "first_field",
              description: "First field",
              isDeleted: false,
              isUserDefined: true,
              canBeUsedOn: ["expenseDetails"],
              uiType: "input-dropdown-list-search",
              defaultValue: null,
              values: null,
              useMultiSetMap: false,
              connectorID: null,
              connectorTypeCode: null,
              __typename: "ExpenseField",
            },
            {
              ID: "2",
              name: "Second field",
              property: "second_field",
              description: "Second field",
              isDeleted: false,
              isUserDefined: true,
              canBeUsedOn: ["expenseDetails"],
              uiType: "input-dropdown-list-search",
              defaultValue: null,
              values: null,
              useMultiSetMap: false,
              connectorID: null,
              connectorTypeCode: null,
              __typename: "ExpenseField",
            },
            {
              ID: "3",
              name: "Third field",
              property: "third_field",
              description: "Third field",
              isDeleted: false,
              isUserDefined: true,
              canBeUsedOn: ["expenseDetails"],
              uiType: "input-dropdown-list-search",
              defaultValue: null,
              values: null,
              useMultiSetMap: false,
              connectorID: null,
              connectorTypeCode: null,
              __typename: "ExpenseField",
            },
          ],
        },
      },
    };

    render(
      <TestComponent
        {...{
          mocks: [
            getExpensesSuccessMock,
            expensesThumbnailsSuccessMock,
            expenseHubConfiguredFieldsMock,
            expenseHubConfiguredFieldsMock,
            expenseFieldsMock,
          ],
        }}
      />,
    );

    const configButton = await screen.findByRole("button", { name: CONFIG_BUTTON_CONTAINER_ID });
    expect(configButton).toBeInTheDocument();
    fireEvent.click(configButton);
    expect(await screen.findByText("Configure Expense Field")).toBeInTheDocument();
    authUserMock.toggles = [];
  });
});
