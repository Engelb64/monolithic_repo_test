import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { upperFirst } from "lodash";

import { Notifier } from "@core/ui-legacy";

import IntegrationsExportPage from "..";
import ERPIntegrationContext from "../../../common/contexts/ERPIntegrationContext";
import { SET_ERP_CONFIGURATION } from "../../../services/graphql/mutations";
import { GET_ERP_CONNECTORS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { ERP_SOURCE_TYPES, ERP_TYPE_CODE, getConnector } from "../../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../../utils/routes";
import { GET_ERP_CUSTOM_FORMS } from "../CustomFormsSelector";
import { GET_PAGE_CONTEXT } from "../ExportSettingsForm";

const CREDIT_FILTER = ["Bank", "Credit Card", "Other Current Asset"];
const DEBIT_FILTER = ["Other Current Asset", "Accounts Receivable"];

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    imageURL: "blah.jpg",
    type: ERP_TYPE_CODE.quickbooks,
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const erpAccounts = [
  {
    ID: "84",
    name: "Accounts Receivable (A/R)",
    type: "Accounts Receivable",
    __typename: "ERPAccount",
  },
  {
    ID: "33",
    name: "Accounts Payable (A/P)",
    type: "Other Current Asset",
    __typename: "ERPAccount",
  },
  {
    ID: "81",
    name: "Inventory Asset",
    type: "Other Current Asset",
    __typename: "ERPAccount",
  },
  {
    ID: "7",
    name: "Advertising",
    type: "Other Current Asset",
    __typename: "ERPAccount",
  },
  {
    ID: "41",
    name: "Mastercard",
    type: "Credit Card",
    __typename: "ERPAccount",
  },
];

const erpConfiguration = {
  exportSettings: {
    archiveExpenses: true,
    businessExpenses: {
      accountToCredit: {
        externalID: "33",
        name: "Accounts Payable (A/P)",
        __typename: "ERPAccountToCredit",
      },
      exportType: "vendorBill",
      form: null,
      accountTypeFilter: CREDIT_FILTER,
      possibleExportTypes: ["journalEntry", "vendorBill"],
      __typename: "ERPExportTypeSelection",
    },
    personalExpenses: {
      accountToCredit: {
        externalID: "33",
        name: "Accounts Payable (A/P)",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: null,
      accountTypeFilter: DEBIT_FILTER,
      possibleExportTypes: ["journalEntry", "vendorBill"],
      __typename: "ERPExportTypeSelection",
    },
    reimbursableExpenses: {
      accountToCredit: {
        externalID: "33",
        name: "Accounts Payable (A/P)",
        __typename: "ERPAccountToCredit",
      },
      exportType: "journalEntry",
      form: null,
      accountTypeFilter: CREDIT_FILTER,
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
    dimensionTypes: [],
    __typename: "ERPImportSettings",
  },
  advancedSettings: {
    exportUnsubmitted: false,
    exportSubmitted: true,
    exportReviewed: true,
    exportReadyToPost: false,
    __typename: "ERPAdvancedSettings",
  },
  __typename: "ERPConfiguration",
};

const changedErpConfiguration = {
  ...erpConfiguration,
  exportSettings: {
    ...erpConfiguration.exportSettings,
    businessExpenses: {
      ...erpConfiguration.exportSettings.businessExpenses,
      accountToCredit: {
        externalID: "7",
        name: "Advertising",
        __typename: "ERPAccountToCredit",
      },
    },
  },
};

const input = {
  exportSettings: {
    businessExpenses: {
      exportType: "vendorBill",
      accountToCredit: {
        name: "Accounts Payable (A/P)",
        externalID: "33",
      },
    },
    personalExpenses: {
      exportType: "journalEntry",
      accountToCredit: {
        name: "Accounts Payable (A/P)",
        externalID: "33",
      },
    },
    reimbursableExpenses: {
      exportType: "journalEntry",
      accountToCredit: {
        name: "Accounts Payable (A/P)",
        externalID: "33",
      },
    },
    archiveExpenses: true,
  },
  advancedSettings: {
    exportUnsubmitted: false,
    exportSubmitted: true,
    exportReviewed: true,
    exportReadyToPost: false,
  },
};

const gqlSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: { data: { erpConfiguration, erpAccounts } },
  },
  // The second query is for the refetchQuery that is done in the ExportSettingForm after the mutation completes.
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: { data: { erpConfiguration, erpAccounts } },
  },
  {
    request: {
      query: SET_ERP_CONFIGURATION,
      variables: {
        input,
      },
    },
    result: {
      data: {
        updateErpConfiguration: changedErpConfiguration,
      },
    },
  },
  {
    request: {
      query: GET_ERP_CONNECTORS,
    },
    result: {
      data: { erpConnectors: connectorsMock },
    },
  },
  {
    request: {
      query: GET_ERP_CUSTOM_FORMS,
      variables: {
        formType: "journalEntry",
      },
    },
    result: {
      data: {
        erpCustomForms: [
          {
            internalID: "84",
            name: "ABC - Journal Entry",
            __typename: "ERPCustomForm",
          },
          {
            internalID: "85",
            name: "DEF - Journal Entry",
            __typename: "ERPCustomForm",
          },
          {
            internalID: "86",
            name: "GHI - Journal Entry",
            __typename: "ERPCustomForm",
          },
        ],
      },
    },
  },
];

const gqlGetPageContextErrorMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    error: new Error("aw shucks"),
  },
];

const gqlSetERPConfigErrorMock = [
  {
    request: {
      query: SET_ERP_CONFIGURATION,
      variables: {
        input,
      },
    },
    error: new Error("aw shucks"),
  },
];

const defaultMatchParams = {
  erpType: ERP_TYPE_CODE.quickbooks,
  source: ERP_SOURCE_TYPES.settings,
};

const TestComponent = ({ connectors, mocks, params = defaultMatchParams, ...rest }) => (
  <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers} addTypename>
    <ERPIntegrationContext.Provider
      value={{ getConnector: (erp) => getConnector(connectors, erp) }}
    >
      <IntegrationsExportPage {...rest} connectors={connectors} match={{ params }} />
      <Notifier />
    </ERPIntegrationContext.Provider>
  </MockedProvider>
);

describe("IntegrationsExportPage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", async () => {
    const { getByText } = render(
      <TestComponent mocks={gqlSuccessMock} connectors={connectorsMock} />,
    );
    await waitFor(() => {
      expect(getByText("Export Settings")).toBeInTheDocument();
      expect(getByText("Save")).toBeInTheDocument();
    });
  });

  it("should redirect to previous page if the breadcrumb link is clicked", () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByText } = render(<TestComponent history={history} connectors={connectorsMock} />);
    const breadcrumb = getByText("Quickbooks Online Settings");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(
      constructRoute(INTEGRATIONS_SETUP, {
        erpType: defaultMatchParams.erpType,
      }),
    );
  });

  it.skip("should render an error page if context is not fetched", async () => {
    const { getByAltText } = render(
      <TestComponent mocks={gqlGetPageContextErrorMock} connectors={connectorsMock} />,
    );
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should pre-populate form fields", async () => {
    const { getByRole, getByTestId, getByLabelText } = render(
      <TestComponent mocks={gqlSuccessMock} connectors={connectorsMock} />,
    );
    await wait();
    const businessExpenseWrapper = getByTestId("businessExpenses-wrapper");

    const { getByLabelText: getByLabelTextWithinWrapper } = within(businessExpenseWrapper);
    const businessExportType = getByLabelTextWithinWrapper(
      "Export expenses as the transaction type",
    ).closest("span");

    const { getByText } = within(businessExportType);
    const exportType = getByText(
      upperFirst(
        erpConfiguration.exportSettings.businessExpenses.exportType.replace(
          /([a-z])([A-Z])/g,
          "$1 $2",
        ),
      ),
    );
    expect(exportType).toBeInTheDocument();

    const reviewedExpenses = getByLabelText("Reviewed");
    expect(reviewedExpenses).toBeChecked();

    const toggle = getByRole("switch");
    expect(toggle).toBeInTheDocument();
    // eslint-disable-next-line jest-dom/prefer-checked
    expect(toggle).toHaveAttribute("aria-checked");
    const checked = toggle.getAttribute("aria-checked");
    expect(checked).toBe(`${erpConfiguration.exportSettings.archiveExpenses}`);
  });

  it("should list form types in the dropdown", async () => {
    const { getByTestId, getByRole } = render(
      <TestComponent mocks={gqlSuccessMock} connectors={connectorsMock} />,
    );
    await wait();
    const businessExpenseWrapper = getByTestId("businessExpenses-wrapper");

    const { getByLabelText } = within(businessExpenseWrapper);
    const select = getByLabelText("Export expenses as the transaction type");
    fireEvent.click(select);

    const dropdown = getByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);
    expect(getByText("Vendor Bill")).toBeInTheDocument();
    expect(getByText("Journal Entry")).toBeInTheDocument();
  });

  it("should list custom forms in the cascader submenu when NetSuite form type is selected", async () => {
    const connectors = [{ ...connectorsMock[0], type: ERP_TYPE_CODE.netsuite }];
    const { getByTestId, getByRole, findByText } = render(
      <TestComponent
        mocks={[
          ...gqlSuccessMock.filter((x) => x.request.query !== GET_ERP_CONNECTORS),
          {
            request: {
              query: GET_ERP_CONNECTORS,
            },
            result: {
              data: { erpConnectors: connectors },
            },
          },
        ]}
        connectors={connectors}
        params={{
          erpType: ERP_TYPE_CODE.netsuite,
          source: ERP_SOURCE_TYPES.settings,
        }}
      />,
    );
    await wait();
    const businessExpenseWrapper = getByTestId("businessExpenses-wrapper");

    const { getByLabelText } = within(businessExpenseWrapper);
    const select = getByLabelText("Export expenses as the transaction type");
    fireEvent.click(select);

    const dropdown = getByRole("list");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);
    const formType = getByText("Journal Entry");
    fireEvent.click(formType);

    expect(await findByText("ABC - Journal Entry")).toBeInTheDocument();
    expect(await findByText("DEF - Journal Entry")).toBeInTheDocument();
    expect(await findByText("GHI - Journal Entry")).toBeInTheDocument();
  });

  it.each([ERP_TYPE_CODE.quickbooks, ERP_TYPE_CODE.intacct])(
    "should not have submenu when connector is %s",
    async (type) => {
      const connectors = [{ ...connectorsMock[0], type }];
      const { getByTestId, getByRole, queryByText } = render(
        <TestComponent
          mocks={[
            ...gqlSuccessMock.filter((x) => x.request.query !== GET_ERP_CONNECTORS),
            {
              request: {
                query: GET_ERP_CONNECTORS,
              },
              result: {
                data: { erpConnectors: connectors },
              },
            },
          ]}
          connectors={connectors}
          params={{
            erpType: type,
            source: ERP_SOURCE_TYPES.settings,
          }}
        />,
      );
      await wait();
      const businessExpenseWrapper = getByTestId("businessExpenses-wrapper");

      const { getByLabelText } = within(businessExpenseWrapper);
      const select = getByLabelText("Export expenses as the transaction type");
      fireEvent.click(select);

      const dropdown = getByRole("listbox");
      expect(dropdown).toBeInTheDocument();
      const { getByText } = within(dropdown);
      const formType = getByText("Journal Entry");
      fireEvent.click(formType);

      await wait();

      expect(queryByText("ABC - Journal Entry")).not.toBeInTheDocument();
      expect(queryByText("DEF - Journal Entry")).not.toBeInTheDocument();
      expect(queryByText("GHI - Journal Entry")).not.toBeInTheDocument();
    },
  );

  it("should list credit erp accounts in the dropdown", async () => {
    const { getAllByLabelText, getByRole } = render(
      <TestComponent mocks={gqlSuccessMock} connectors={connectorsMock} />,
    );
    await wait();
    const select = getAllByLabelText("and credit the GL account")[0];
    fireEvent.click(select);

    const dropdown = getByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);

    erpAccounts
      .filter((item) => CREDIT_FILTER.includes(item.type))
      .forEach((account) => {
        expect(getByText(account.name)).toBeInTheDocument();
      });
  });

  it("should list debit erp accounts in the dropdown", async () => {
    const { getAllByLabelText, getByRole } = render(
      <TestComponent mocks={gqlSuccessMock} connectors={connectorsMock} />,
    );
    await wait();
    const select = getAllByLabelText("and debit the GL account")[0];
    fireEvent.click(select);

    const dropdown = getByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);

    erpAccounts
      .filter((item) => DEBIT_FILTER.includes(item.type))
      .forEach((account) => {
        expect(getByText(account.name)).toBeInTheDocument();
      });
  });

  it("should render error if update fails", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByText, findByTestId } = render(
      <TestComponent
        history={history}
        connectors={connectorsMock}
        mocks={[
          ...gqlSuccessMock.filter((x) => x.request.query !== SET_ERP_CONFIGURATION),
          ...gqlSetERPConfigErrorMock,
        ]}
      />,
    );

    const saveButton = await findByTestId("update-export-config-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");

    expect(await findByText(/failed/i)).toBeInTheDocument();
    expect(history.replace).not.toHaveBeenCalled();
  });

  it("should update export settings", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByTestId, findByText } = render(
      <TestComponent
        history={history}
        connectors={connectorsMock}
        mocks={[
          ...gqlSuccessMock,
          {
            request: {
              query: SET_ERP_CONFIGURATION,
              variables: {
                input: {
                  ...input,
                  exportSettings: {
                    ...input.exportSettings,
                    businessExpenses: {
                      ...input.exportSettings.businessExpenses,
                      accountToCredit: {
                        name: "Advertising",
                        externalID: "7",
                      },
                    },
                  },
                },
              },
            },
            result: {
              data: {
                updateErpConfiguration: changedErpConfiguration,
              },
            },
          },
        ]}
      />,
    );
    const businessExpenseWrapper = await findByTestId("businessExpenses-wrapper");

    const { findByLabelText } = within(businessExpenseWrapper);
    const exportType = await findByLabelText("and credit the GL account");

    fireEvent.click(exportType);
    fireEvent.click(await findByText("Advertising"));

    const saveButton = await findByTestId("update-export-config-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");

    const notifier = await findByText(/successfully./i);
    expect(notifier).toBeInTheDocument();

    expect(history.replace).toHaveBeenCalledWith(
      constructRoute(INTEGRATIONS_SETUP, {
        erpType: defaultMatchParams.erpType,
      }),
    );
  });

  it("should update NetSuite custom form in export settings", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const connectors = [{ ...connectorsMock[0], type: ERP_TYPE_CODE.netsuite }];
    const { findByTestId, getByRole, findByText } = render(
      <TestComponent
        history={history}
        mocks={[
          ...gqlSuccessMock.filter((x) => x.request.query !== GET_ERP_CONNECTORS),
          {
            request: {
              query: GET_ERP_CONNECTORS,
            },
            result: {
              data: { erpConnectors: connectors },
            },
          },
          {
            request: {
              query: SET_ERP_CONFIGURATION,
              variables: {
                input: {
                  ...input,
                  exportSettings: {
                    ...input.exportSettings,
                    businessExpenses: {
                      ...input.exportSettings.businessExpenses,
                      exportType: "journalEntry",
                      form: {
                        ID: "84",
                        name: "ABC - Journal Entry",
                      },
                    },
                  },
                },
              },
            },
            result: {
              data: {
                updateErpConfiguration: changedErpConfiguration,
              },
            },
          },
        ]}
        connectors={connectors}
        params={{
          erpType: ERP_TYPE_CODE.netsuite,
          source: ERP_SOURCE_TYPES.settings,
        }}
      />,
    );
    const businessExpenseWrapper = await findByTestId("businessExpenses-wrapper");

    const { getByLabelText } = within(businessExpenseWrapper);
    const select = getByLabelText("Export expenses as the transaction type");
    fireEvent.click(select);

    const dropdown = getByRole("list");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);
    const formType = getByText("Journal Entry");
    fireEvent.click(formType);

    fireEvent.click(await findByText("ABC - Journal Entry"));

    const saveButton = await findByTestId("update-export-config-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");

    const notifier = await findByText(/successfully./i);
    expect(notifier).toBeInTheDocument();

    expect(history.replace).toHaveBeenCalledWith(
      constructRoute(INTEGRATIONS_SETUP, {
        erpType: ERP_TYPE_CODE.netsuite,
      }),
    );
  });
});
