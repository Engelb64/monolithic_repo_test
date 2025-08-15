import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import { cloneDeep } from "lodash";
import moment from "moment-timezone";
import { Route, Router, Switch } from "react-router-dom";

import IntegrationsSetupPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPIntegrationContext from "../../../common/contexts/ERPIntegrationContext";
import {
  CREATE_ERP_SOURCE_TYPE,
  GET_ERP_CONFIGURATION,
} from "../../../components/AddCustomListModal";
import { nameField } from "../../../components/MapFieldModal";
import {
  GET_ERP_DIMENSIONS,
  GET_ERP_SOURCE_TYPES,
  UPDATE_ERP_SOURCE_TYPE,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { ERP_SOURCE_TYPES, ERP_TYPE_CODE, getConnector } from "../../../utils/erp";
import {
  constructRoute,
  INTEGRATIONS,
  INTEGRATIONS_EXPORT_SOURCE,
  INTEGRATIONS_IMPORT_SOURCE,
} from "../../../utils/routes";

const cache = new InMemoryCache();

const authUserMock = {
  toggles: [],
  ID: "user-id",
};

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: false,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    type: ERP_TYPE_CODE.quickbooks,
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const netsuiteConnectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: false,
    name: "Oracle NetSuite",
    shortName: "NetSuite",
    type: ERP_TYPE_CODE.netsuite,
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const intacctConnectorsMock = [
  {
    ID: "2",
    authorizationURL: "",
    connected: true,
    configured: false,
    name: "Sage Intacct",
    shortName: "Intaccte",
    type: ERP_TYPE_CODE.intacct,
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const syncDateTime = "2020-05-22T22:11:28.162Z";

const erpSourceTypes = [
  {
    dateTime: null,
    description: `Import expense accounts from ${connectorsMock[0].shortName}.`,
    error: null,
    isNameField: null,
    label: "Expense Types",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "expensetypes",
    syncDateTime: null,
    scriptID: null,
    syncInternalID: null,
    synced: false,
    type: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: syncDateTime,
    description: `Import departments from ${connectorsMock[0].shortName}.`,
    error: null,
    isNameField: null,
    label: "Cost Centers",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "costcenters",
    syncDateTime,
    scriptID: null,
    syncInternalID: null,
    synced: true,
    type: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: syncDateTime,
    description: `Import vendors from ${netsuiteConnectorsMock[0].shortName}`,
    error: null,
    isNameField: true,
    label: "Vendor",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "vendors",
    synced: true,
    syncDateTime,
    scriptID: null,
    syncInternalID: null,
    type: "customList",
    lastSyncCheck: null,
    syncEnabled: true,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: syncDateTime,
    description: `Import projects from ${netsuiteConnectorsMock[0].shortName}`,
    error: null,
    label: "Project",
    mappingName: null,
    mappingField: null,
    sourceType: "projects",
    sourceField: null,
    synced: true,
    syncDateTime,
    scriptID: null,
    syncInternalID: null,
    type: "netsuite",
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: false,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
];

const sTypesMock = [
  {
    dateTime: null,
    description: `Import projects from NetSuite`,
    error: null,
    label: "Project",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "projects",
    syncDateTime: null,
    scriptID: null,
    syncInternalID: null,
    synced: false,
    type: null,
    isNameField: false,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: null,
    description: `Import Vendors from NetSuite`,
    error: null,
    label: "Vendor",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "vendors",
    syncDateTime: null,
    scriptID: null,
    syncInternalID: null,
    synced: false,
    type: null,
    isNameField: true,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: null,
    description: `Import Customers from NetSuite`,
    error: null,
    label: "Customer",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "customers",
    syncDateTime: null,
    scriptID: null,
    syncInternalID: null,
    synced: false,
    type: null,
    isNameField: false,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
];

const erpConfiguration = {
  exportSettings: {
    archiveExpenses: true,
    businessExpenses: {
      accountToCredit: {
        externalID: "1",
        name: "accountToCredit",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: {
        ID: "1",
        name: "journalEntry",
        __typename: "ERPCustomFormSelection",
      },
      accountTypeFilter: ["_bank", "_creditCard", "_otherCurrentAsset"],
      possibleExportTypes: ["journalEntry"],
      __typename: "ERPExportTypeSelection",
    },
    personalExpenses: {
      accountToCredit: {
        externalID: "2",
        name: "personalExpenses",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: {
        ID: "2",
        name: "journalEntry",
        __typename: "ERPCustomFormSelection",
      },
      accountTypeFilter: ["_otherCurrentAsset", "_accountsReceivable"],
      possibleExportTypes: ["journalEntry"],
      __typename: "ERPExportTypeSelection",
    },
    reimbursableExpenses: {
      accountToCredit: {
        externalID: "3",
        name: "accountToCredit",
        __typename: "ERPAccountToCredit",
      },
      exportType: "vendorBill",
      form: {
        ID: "3",
        name: "vendorBill",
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

const erpSourceTypesWithError = [
  {
    dateTime: null,
    description: `Import expense accounts from ${connectorsMock[0].shortName}.`,
    error: null,
    label: "Expense Types",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "expensetypes",
    synced: false,
    syncDateTime: null,
    scriptID: null,
    syncInternalID: null,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
  {
    dateTime: syncDateTime,
    description: `Import departments from ${connectorsMock[0].shortName}.`,
    error: "Something has gone horribly awry.",
    label: "Cost Centers",
    mappingField: null,
    mappingName: null,
    sourceField: null,
    sourceType: "costcenters",
    synced: true,
    syncDateTime,
    scriptID: null,
    syncInternalID: null,
    type: null,
    isNameField: null,
    lastSyncCheck: null,
    syncEnabled: null,
    syncEnabledOn: null,
    forceSync: null,
    __typename: "ERPSourceType",
  },
];

const erpDimensions = [
  {
    internalID: "1",
    key: "1",
    meta: JSON.stringify({
      internalID: "1",
      scriptID: "segment_code",
    }),
    name: "Segment Code",
    syncInternalID: "-23",
    scriptID: "segment_code",
    type: "transactionColumnCustomField",
    __typename: "ERPDimension",
  },
];

const gqlSuccessMock = [
  {
    request: {
      query: GET_ERP_SOURCE_TYPES,
    },
    result: {
      data: { erpSourceTypes },
    },
  },
  {
    request: {
      query: GET_ERP_DIMENSIONS,
      variables: {
        type: "transactionColumnCustomField",
      },
    },
    result: {
      data: { erpDimensions },
    },
  },
  {
    request: {
      query: CREATE_ERP_SOURCE_TYPE,
      variables: {
        sourceType: "supportCases",
        input: {
          name: "Cases",
          type: "supportCases",
          internalID: "1",
          syncInternalID: "-23",
          scriptID: "segment_code",
          syncEnabled: true,
          mappingName: "Segment Code",
        },
      },
    },
    result: {
      data: {
        createERPSourceType: {
          dateTime: syncDateTime,
          sourceType: "supportcase",
          synced: true,
          __typename: "ERPSourceType",
        },
      },
    },
  },
  {
    request: {
      query: GET_ERP_CONFIGURATION,
      variables: {},
    },
    result: {
      data: {
        erpConfiguration,
      },
    },
  },
];

const gqlNameMappingSuccessMock = cloneDeep(gqlSuccessMock);
gqlNameMappingSuccessMock[0].result.data.erpSourceTypes = sTypesMock;

const gqlErrorsMock = [
  {
    request: {
      query: GET_ERP_SOURCE_TYPES,
    },
    result: {
      data: { erpSourceTypes: erpSourceTypesWithError },
    },
  },
];

const routeMap = {
  [ERP_SOURCE_TYPES.expensetypes]: constructRoute(INTEGRATIONS_IMPORT_SOURCE, {
    erpType: ERP_TYPE_CODE.quickbooks,
    source: ERP_SOURCE_TYPES.expensetypes,
  }),
  [ERP_SOURCE_TYPES.costcenters]: constructRoute(INTEGRATIONS_IMPORT_SOURCE, {
    erpType: ERP_TYPE_CODE.quickbooks,
    source: ERP_SOURCE_TYPES.costcenters,
  }),
  [ERP_SOURCE_TYPES.settings]: constructRoute(INTEGRATIONS_EXPORT_SOURCE, {
    erpType: ERP_TYPE_CODE.quickbooks,
    source: ERP_SOURCE_TYPES.settings,
  }),
};

const history = createMemoryHistory();

const TestComponent = ({ authUser = authUserMock, connectors = [], mocks, ...rest }) => (
  <Router history={history}>
    <MockedProvider addTypename cache={cache} mocks={mocks} resolvers={localResolvers.resolvers}>
      <ERPIntegrationContext.Provider
        value={{
          getConnector: (erp) => getConnector(connectors, erp),
        }}
      >
        <AuthUserContext.Provider value={authUser}>
          <IntegrationsSetupPage history={history} {...rest} />
          <Switch>
            <Route exact path={INTEGRATIONS} render={() => INTEGRATIONS} />
            {Object.keys(routeMap).map((key) => (
              <Route key={key} exact path={routeMap[key]} render={() => key} />
            ))}
          </Switch>
        </AuthUserContext.Provider>
      </ERPIntegrationContext.Provider>
    </MockedProvider>
  </Router>
);

describe("IntegrationsSetupPage component", () => {
  beforeEach(() => {
    cache.reset();
    cache.writeData({ data: localResolvers.data });
  });

  it("should redirect to Integrations homepage when not valid erp type is provided", async () => {
    const { getByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: "foo",
          },
        }}
        mocks={gqlSuccessMock}
        connectors={connectorsMock}
      />,
    );
    await wait();
    expect(getByText(INTEGRATIONS)).toBeInTheDocument();
  });

  it.each(Object.keys(routeMap))(
    "should redirect to %s page when appropriate configure button is clicked",
    async (key) => {
      const { findByText, findByTestId } = render(
        <TestComponent
          match={{
            params: {
              erpType: ERP_TYPE_CODE.quickbooks,
            },
          }}
          mocks={gqlSuccessMock}
          connectors={connectorsMock}
        />,
      );
      const configureButton = await findByTestId(`${key}-configure-btn`);
      fireEvent.click(configureButton);
      expect(await findByText(key)).toBeInTheDocument();
    },
  );

  it("should display sync status if source type is imported", async () => {
    const { getByTestId, getByText, queryByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={connectorsMock}
      />,
    );
    await wait();
    const sourceTypeId = getByTestId("costcenters-configure-btn");
    expect(sourceTypeId).toBeInTheDocument();
    const errorText = `A sync error has occured.`;
    const text = `Last configured ${moment(syncDateTime).format("h:mm A on MMMM DD, YYYY")}`;
    expect(getByText(text)).toBeInTheDocument();
    expect(queryByText(errorText)).not.toBeInTheDocument();
    await wait();
    const { getByText: getReImportText } = within(sourceTypeId);
    expect(getReImportText("Configure")).toBeInTheDocument();
  });

  it('should display a "Configure" button if source type is not imported', async () => {
    const { getByTestId } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={connectorsMock}
      />,
    );
    await wait();
    const sourceTypeId = getByTestId("expensetypes-configure-btn");
    expect(sourceTypeId).toBeInTheDocument();
    const { getByText } = within(sourceTypeId);
    expect(getByText("Configure")).toBeInTheDocument();
  });

  it("should display warning next to configure and/or expense types when they are not configured/synced", async () => {
    const { getByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={connectorsMock}
      />,
    );

    await wait();

    expect(
      getByText(
        `Expense Types must be configured before you can sync to ${connectorsMock[0].shortName}.`,
      ),
    ).toBeInTheDocument();
    expect(
      getByText(
        `Export settings must be configured before you can sync to ${connectorsMock[0].shortName}.`,
      ),
    ).toBeInTheDocument();
  });

  it("should display a warning if a source type experienced an error while syncing", async () => {
    const { getByTestId, getByText, queryByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
          },
        }}
        mocks={gqlErrorsMock}
        connectors={connectorsMock}
      />,
    );

    await wait();

    const sourceTypeId = getByTestId("costcenters-configure-btn");
    expect(sourceTypeId).toBeInTheDocument();

    const formattedSyncDatetime = moment(syncDateTime).format("h:mm A on MMMM DD, YYYY");
    const errorText = `A sync error has occurred ${formattedSyncDatetime}`;
    const text = `Last configured ${formattedSyncDatetime}`;
    expect(getByText(errorText)).toBeInTheDocument();
    expect(queryByText(text)).not.toBeInTheDocument();

    await wait();

    const { getByText: getReImportText } = within(sourceTypeId);
    expect(getReImportText("Configure")).toBeInTheDocument();
  });

  it("should display Add custom list button", async () => {
    const { getByText, findByText, getByPlaceholderText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.netsuite,
          },
        }}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: {
                erpSourceTypes: [
                  ...erpSourceTypes,
                  {
                    dateTime: syncDateTime,
                    description: `Import Cases from ${connectorsMock[0].shortName}`,
                    error: null,
                    isNameField: null,
                    label: "Cases",
                    mappingField: {
                      key: "segment_code",
                      meta: JSON.stringify({
                        scriptID: "segment_code",
                      }),
                    },
                    mappingName: "Segment Code",
                    sourceType: "supportcase",
                    synced: true,
                    syncDateTime,
                    scriptID: "segment_code",
                    syncInternalID: "-23",
                    type: null,
                    lastSyncCheck: null,
                    syncEnabled: null,
                    syncEnabledOn: null,
                    forceSync: null,
                    __typename: "ERPSourceType",
                  },
                ],
              },
            },
          },
          {
            request: {
              query: CREATE_ERP_SOURCE_TYPE,
              variables: {
                sourceType: "customer",
                input: {
                  name: "Customer",
                  type: "standardLists",
                  internalID: "1",
                  syncInternalID: "-23",
                  scriptID: "segment_code",
                  syncEnabled: true,
                  mappingName: "Segment Code",
                },
              },
            },
            result: {
              data: {
                createERPSourceType: {
                  dateTime: syncDateTime,
                  sourceType: "customer",
                  synced: true,
                  __typename: "ERPSourceType",
                },
              },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    await wait();

    // Open the custom lists modal
    const addCustomListButton = getByText("Add custom list");
    expect(addCustomListButton).toBeInTheDocument();
    fireEvent.click(addCustomListButton);

    // Open the fields dropdown
    const customFieldPlaceholder = getByPlaceholderText("Choose a field");
    expect(customFieldPlaceholder).toBeInTheDocument();
    fireEvent.click(customFieldPlaceholder);

    // Find a standard list to add
    const standartListOption = await findByText("Standard Lists");
    expect(standartListOption).toBeInTheDocument();
    fireEvent.click(standartListOption);

    // Select "Tasks" as the lsit to add
    const tasksOption = await findByText("Tasks");
    expect(tasksOption).toBeInTheDocument();
    fireEvent.click(tasksOption);

    // The mapping dropdown should be visible
    const mappingFieldPlaceholder = getByText("Select a Mapping Field");
    expect(mappingFieldPlaceholder).toBeInTheDocument();
    fireEvent.click(mappingFieldPlaceholder);

    // TODO: Uncomment as part of CV3-18615

    // // Select the Segment Code mapping field
    // const segmentCodeOption = getByText('Segment Code');
    // expect(segmentCodeOption).toBeInTheDocument();
    // fireEvent.click(segmentCodeOption);

    // // Add the new field
    // const addCustomListButton2 = getByTestId('add-custom-list-btn');
    // expect(addCustomListButton2).toBeInTheDocument();
    // fireEvent.click(addCustomListButton2);

    // // The new field and its mapping should be visible
    // const mappedFieldDescription = await findByText(
    //   `Mapped to the transaction line field 'Segment Code'`,
    // );
    // expect(mappedFieldDescription).toBeInTheDocument();
  });

  it("should not display Add custom list button", async () => {
    const { queryByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.netsuite,
          },
        }}
        mocks={gqlErrorsMock}
        connectors={connectorsMock}
      />,
    );

    await wait();

    const addCustomListButton = queryByText("Add custom list");
    expect(addCustomListButton).not.toBeInTheDocument();
  });

  it("should display Map field button", async () => {
    const { getAllByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.netsuite,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={netsuiteConnectorsMock}
      />,
    );

    await wait();
    const mapFieldButton = getAllByText(/Map Field/i);
    expect(mapFieldButton[0]).toBeInTheDocument();
  });

  it("should not display Map field button when error is returned", async () => {
    const { queryByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.netsuite,
          },
        }}
        mocks={gqlErrorsMock}
        connectors={netsuiteConnectorsMock}
      />,
    );

    await wait();

    const mapFieldButton = queryByText("Map field");
    expect(mapFieldButton).not.toBeInTheDocument();
  });

  it("should not display Map field button if connector is not netsuite", async () => {
    const { queryByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={connectorsMock}
      />,
    );

    await wait();

    const mapFieldButton = queryByText("Map field");
    expect(mapFieldButton).not.toBeInTheDocument();
  });

  it("should display Map field modal", async () => {
    const erpSourceTypesAfter = [...erpSourceTypes];
    erpSourceTypesAfter[2] = {
      ...erpSourceTypesAfter[2],
      mappingName: "Segment Code",
      scriptID: "Segment Code",
      mappingField: {
        key: "Segment Code",
        meta: JSON.stringify({
          scriptID: "Segment Code",
        }),
        __typename: "ERPExternalField",
      },
    };

    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: UPDATE_ERP_SOURCE_TYPE,
              variables: {
                input: {
                  scriptID: erpDimensions[0].scriptID,
                  mappingName: erpDimensions[0].name,
                },
                sourceType: erpSourceTypesAfter[2].sourceType,
              },
            },
            result: {
              data: { updateERPSourceType: erpSourceTypesAfter[2] },
            },
          },
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: { erpSourceTypes: erpSourceTypesAfter },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    const mapFieldButton = await findByTestId(`${erpSourceTypes[2].sourceType}-mapping-btn`);
    expect(mapFieldButton).toBeInTheDocument();
    fireEvent.click(mapFieldButton);
    const modalPlaceholder = await findByText("Select a Mapping Field");

    expect(modalPlaceholder).toBeInTheDocument();
    fireEvent.click(modalPlaceholder);

    const dimension = await findByText("Segment Code");
    expect(dimension).toBeInTheDocument();
    fireEvent.click(dimension);
    const saveBtn = await findByText("Save changes");
    fireEvent.click(saveBtn);
    const mappedFieldDescription = await findByText(
      `Mapped to the transaction line field 'Segment Code'`,
    );
    expect(mappedFieldDescription).toBeInTheDocument();
  });

  it("should display name map button", async () => {
    const { findByTestId } = render(
      <TestComponent
        match={{ params: { erpType: ERP_TYPE_CODE.netsuite } }}
        mocks={gqlNameMappingSuccessMock}
        connectors={netsuiteConnectorsMock}
      />,
    );

    // check if Name has mapping button
    const nameButton = await findByTestId("name-mapping-btn");
    expect(nameButton).toBeInTheDocument();
  });

  it("should have previous name field mapping as default value", async () => {
    const { findByText, findByRole, getByRole } = render(
      <TestComponent
        match={{ params: { erpType: ERP_TYPE_CODE.netsuite } }}
        mocks={gqlNameMappingSuccessMock}
        connectors={netsuiteConnectorsMock}
      />,
    );

    // getting button for name field
    const nameRow = (await findByText(nameField.description)).closest("li");
    fireEvent.click(within(nameRow).getByRole("button", { name: /Map Field/i }));

    // inside modal
    const drop = await findByRole("combobox");
    fireEvent.click(drop);

    const vendor = getByRole("option", { name: /vendor/i });
    expect(vendor).toBeInTheDocument();
    expect(vendor).toHaveClass("ant-select-dropdown-menu-item-selected");

    expect(getByRole("option", { name: /customer/i })).toBeInTheDocument();
    expect(getByRole("option", { name: /project/i })).toBeInTheDocument();
  });

  it('should not render "v2.0" flag when there is no active connector', () => {
    const { queryByText } = render(
      <TestComponent
        authUser={{ toggles: [] }}
        match={{ params: { erpType: ERP_TYPE_CODE.intacct } }}
        mocks={gqlNameMappingSuccessMock}
      />,
    );

    const flag = queryByText("v2.0");
    expect(flag).not.toBeInTheDocument();
  });

  it('should render "v2.0" flag when the using active v2 connector', () => {
    const { queryByText } = render(
      <TestComponent
        authUser={{ toggles: [] }}
        match={{ params: { erpType: ERP_TYPE_CODE.intacct } }} // ...and the customer is using Intacct
        mocks={gqlNameMappingSuccessMock}
        connectors={intacctConnectorsMock}
      />,
    );

    const flag = queryByText("v2.0");
    expect(flag).toBeInTheDocument();
  });

  it("should display auto-sync toggle", async () => {
    const erpSourceTypesAfter = [...erpSourceTypes];
    erpSourceTypesAfter[3] = {
      ...erpSourceTypesAfter[3],
      syncEnabled: true,
      syncEnabledOn: new Date().toISOString(),
      forceSync: null,
    };

    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findAllByRole } = render(
      <TestComponent
        match={match}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: UPDATE_ERP_SOURCE_TYPE,
              variables: {
                input: {
                  syncEnabled: true,
                },
                sourceType: erpSourceTypesAfter[3].sourceType,
              },
            },
            result: {
              data: {
                updateERPSourceType: erpSourceTypesAfter[3],
              },
            },
          },
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: { erpSourceTypes: erpSourceTypesAfter },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    const autoSyncSwitches = await findAllByRole("switch");
    expect(autoSyncSwitches.length).toBe(2);
  });

  it("should display resume auto-sync text", async () => {
    const erpSourceTypesAfter = [...erpSourceTypes];
    erpSourceTypesAfter[3] = {
      ...erpSourceTypesAfter[3],
      syncEnabled: true,
      syncEnabledOn: new Date().toISOString(),
      forceSync: true,
    };

    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findAllByRole, findByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: UPDATE_ERP_SOURCE_TYPE,
              variables: {
                input: {
                  syncEnabled: true,
                  forceSync: true,
                },
                sourceType: erpSourceTypesAfter[3].sourceType,
              },
            },
            result: {
              data: {
                updateERPSourceType: erpSourceTypesAfter[3],
              },
            },
          },
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: { erpSourceTypes: erpSourceTypesAfter },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    const autoSyncSwitches = await findAllByRole("switch");
    expect(autoSyncSwitches[1]).toBeInTheDocument();
    fireEvent.click(autoSyncSwitches[1]);

    const pendingAutoSync = await findByText("This has been scheduled to resume auto-syncing");
    expect(pendingAutoSync).toBeInTheDocument();
  });

  it("should display Sync Now button", async () => {
    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findAllByText } = render(
      <TestComponent match={match} mocks={gqlSuccessMock} connectors={netsuiteConnectorsMock} />,
    );

    const syncNowButtons = await findAllByText("Sync Now");
    expect(syncNowButtons.length).toBeGreaterThan(0);
  });

  it("should disable sync now button after it has been clicked", async () => {
    const erpSourceTypesAfter = [...erpSourceTypes];
    erpSourceTypesAfter[3] = {
      ...erpSourceTypesAfter[3],
      forceSync: true,
    };

    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findAllByRole, getByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: UPDATE_ERP_SOURCE_TYPE,
              variables: {
                input: {
                  forceSync: true,
                },
                sourceType: erpSourceTypesAfter[3].sourceType,
              },
            },
            result: {
              data: {
                updateERPSourceType: erpSourceTypesAfter[3],
              },
            },
          },
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: { erpSourceTypes: erpSourceTypesAfter },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    const syncNowButtons = await findAllByRole("button", { name: "Sync Now" });
    expect(syncNowButtons[1]).toBeInTheDocument();
    fireEvent.click(syncNowButtons[1]);
    await wait();
    const syncNowButtons2 = await findAllByRole("button", { name: "Sync Now" });
    expect(syncNowButtons2[1]).toBeInTheDocument();
    expect(syncNowButtons2[1]).toBeDisabled();

    const pendingAutoSync = getByText("Sync in progress. This may take a few minutes");
    expect(pendingAutoSync).toBeInTheDocument();
  });

  it("should display sync message if autosync is disabled and sync was processed", async () => {
    const erpSourceTypesAfter = [...erpSourceTypes];
    erpSourceTypesAfter[3] = {
      ...erpSourceTypesAfter[3],
      forceSync: false,
      syncEnabled: false,
      syncDateTime,
    };

    const match = {
      params: {
        erpType: ERP_TYPE_CODE.netsuite,
      },
    };

    const { findAllByRole, getByText, queryByText } = render(
      <TestComponent
        match={match}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: UPDATE_ERP_SOURCE_TYPE,
              variables: {
                input: {
                  forceSync: true,
                },
                sourceType: erpSourceTypesAfter[3].sourceType,
              },
            },
            result: {
              data: {
                updateERPSourceType: erpSourceTypesAfter[3],
              },
            },
          },
          {
            request: {
              query: GET_ERP_SOURCE_TYPES,
            },
            result: {
              data: { erpSourceTypes: erpSourceTypesAfter },
            },
          },
        ]}
        connectors={netsuiteConnectorsMock}
      />,
    );

    const syncNowButtons = await findAllByRole("button", { name: "Sync Now" });
    expect(syncNowButtons[1]).toBeInTheDocument();
    fireEvent.click(syncNowButtons[1]);
    await wait();
    const errorText = `A sync error has occured.`;
    const text = `Synced ${moment(syncDateTime).format("h:mm A on MMMM DD, YYYY")}`;
    expect(getByText(text)).toBeInTheDocument();
    expect(queryByText(errorText)).not.toBeInTheDocument();
  });

  // should display a "Invalid credentials" modal and update credentials
  it('should display a "Invalid credentials" modal and "Update credentials" modal', async () => {
    intacctConnectorsMock[0].areCredentialsValid = false;
    const { getByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.intacct,
          },
        }}
        mocks={gqlSuccessMock}
        connectors={intacctConnectorsMock}
      />,
    );
    await wait();

    const invalidCredentialsModal = getByText("Invalid credentials");
    expect(invalidCredentialsModal).toBeInTheDocument();

    const updateCredentialsButton = getByText("Update credentials");
    expect(updateCredentialsButton).toBeInTheDocument();

    const cancelButton = getByText("Cancel");
    expect(cancelButton).toBeInTheDocument();

    fireEvent.click(updateCredentialsButton);
    await wait();

    const updateSageIntacctCredentialsModal = getByText(
      `Update ${intacctConnectorsMock[0].name} credentials`,
    );
    expect(updateSageIntacctCredentialsModal).toBeInTheDocument();

    const updateConnectionIntacctButton = getByText(
      `Update connection ${intacctConnectorsMock[0].shortName}`,
    );
    expect(updateConnectionIntacctButton).toBeInTheDocument();

    const updateCredentialsModal = getByText("Update credentials");
    expect(updateCredentialsModal).toBeInTheDocument();
  });
});
