import { MockedProvider } from "@apollo/react-testing";
import { wait, waitFor } from "@testing-library/react";
import { renderHook } from "@testing-library/react-hooks";

import localResolvers from "../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../utils/erp";
import ERPConnectorsContext from "../contexts/ERPConnectorsContext";
import useERPAccountsImport, {
  CREATE_EXPENSE_TYPE,
  CREATE_GENERAL_LEDGER_ACCOUNT,
  GET_DATA,
  UPDATE_ERP_SOURCE_TYPE,
  UPDATE_EXPENSE_TYPE,
  UPDATE_GENERAL_LEDGER_ACCOUNT,
} from "../useERPAccountsImport";

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    type: ERP_TYPE_CODE.quickbooks,
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const ERPContext = {
  erpConnectors: connectorsMock,
  refetchERPConnectors: () => connectorsMock,
};

const erpAccounts = [
  {
    ID: "1",
    name: "Already Synced Account",
    code: "117",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "2",
    name: "New Unsynced Account",
    code: "118",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "3",
    name: "Unsynced Matching Account",
    code: "119",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "4",
    name: "Matches Unmapped ET Account",
    code: "120",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "5",
    name: "Setup But Unsynced",
    code: "121",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "6",
    name: "Unmatching Linked ET",
    code: "122",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "7",
    name: "Matches Archived Expense Type",
    code: "123",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "8",
    name: "Code was Used As External ID",
    code: "8002",
    type: "",
    __typename: "ERPAccount",
  },
  {
    ID: "9",
    name: "case insensitive match",
    code: "124",
    type: "",
    __typename: "ERPAccount",
  },
];

const generalLedgerAccounts = {
  items: [
    {
      ID: "already-synced-gl-account",
      externalID: "1",
      name: "Already Synced Account",
      code: "117",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "unsynced-matching-gl-account",
      externalID: null,
      name: "Unsynced Matching Account",
      code: "119",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "gl-setup-but-unsynced",
      externalID: null,
      name: "Setup But Unsynced",
      code: "121",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "gl-with-unmatching-linked-et",
      externalID: null,
      name: "Unmatching Linked ET",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      code: "122",
    },
    {
      ID: "gl-where-code-was-external-id",
      externalID: "8002",
      name: "Code as External ID",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      code: "8002",
    },
    {
      ID: "gl-with-case-insentive-match",
      externalID: null,
      name: "Case Insensitive Match",
      code: "124",
    },
  ],
  __typename: "GeneralLedgerAccounts",
};

const expenseTypes = [
  {
    ID: "already-synced-expense-account",
    name: "Already Synced Account",
    isDeleted: false,
    glCode: {
      ID: "already-synced-gl-account",
      externalID: "1",
      name: "Already Synced Account",
      code: "117",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      __typename: "GeneralLedgerAccount",
    },
    __typename: "ExpenseType",
  },
  {
    ID: "matches-unmapped-et-account",
    name: "Matches Unmapped ET Account",
    isDeleted: false,
    glCode: null,
    __typename: "ExpenseType",
  },
  {
    ID: "et-setup-but-unsynced",
    name: "Setup But Unsynced",
    isDeleted: false,
    glCode: {
      ID: "gl-setup-but-unsynced",
      externalID: null,
      name: "Setup But Unsynced",
      code: "121",
      connectorID: "1",
      connectorTypeCode: "quickbooks",
      __typename: "GeneralLedgerAccount",
    },
    __typename: "ExpenseType",
  },
  {
    ID: "unmatching-linked-et",
    name: "Expense Type With A Different Name",
    isDeleted: false,
    glCode: {
      ID: "gl-with-unmatching-linked-et",
      externalID: null,
      name: "Unmatching Linked ET",
      code: "122",
    },
    __typename: "ExpenseType",
  },
  {
    ID: "archived-expense-type",
    name: "Matches Archived Expense Type",
    isDeleted: true,
    glCode: null,
    __typename: "ExpenseType",
  },
  {
    ID: "case-insensitive-match",
    name: "Case Insensitive Match",
    isDeleted: true,
    glCode: {
      ID: "gl-with-case-insentive-match",
      externalID: null,
      name: "Case Insensitive Match",
      code: "124",
    },
    __typename: "ExpenseType",
  },
];

const createGLAccountSuccessMock = [
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          externalID: "2",
          name: "New Unsynced Account",
          code: "118",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        createGeneralLedgerAccount: {
          ID: "new-unsynced-gl-account",
          externalID: "2",
          name: "New Unsynced Account",
          code: "118",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          externalID: "4",
          name: "Matches Unmapped ET Account",
          code: "120",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        createGeneralLedgerAccount: {
          ID: "matches-unmapped-et-account",
          externalID: "4",
          name: "Matches Unmapped ET Account",
          code: "120",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          externalID: "7",
          name: "Matches Archived Expense Type",
          code: "123",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        createGeneralLedgerAccount: {
          ID: "gl-matches-archived-expense-type",
          externalID: "7",
          name: "Matches Archived Expense Type",
          code: "123",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
];

const createGLAccountFailureMock = [
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: { externalID: "2", name: "New Unsynced Account", code: "118" },
      },
    },
    error: new Error("Create GL Account failed."),
  },
];

const updateGLAccountSuccessMock = [
  {
    request: {
      query: UPDATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        id: "unsynced-matching-gl-account",
        input: {
          externalID: "3",
          name: "Unsynced Matching Account",
          code: "119",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        updateGeneralLedgerAccount: {
          ID: "unsynced-matching-gl-account",
          externalID: "3",
          name: "Unsynced Matching Account",
          code: "119",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  {
    request: {
      query: UPDATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        id: "gl-setup-but-unsynced",
        input: {
          externalID: "5",
          name: "Setup But Unsynced",
          code: "121",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        updateGeneralLedgerAccount: {
          ID: "gl-setup-but-unsynced",
          externalID: "",
          name: "Setup But Unsynced",
          code: "121",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  {
    request: {
      query: UPDATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        id: "gl-with-unmatching-linked-et",
        input: {
          externalID: "6",
          name: "Unmatching Linked ET",
          code: "122",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        updateGeneralLedgerAccount: {
          ID: "gl-with-unmatching-linked-et",
          externalID: "6",
          name: "Unmatching Linked ET",
          code: "122",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
];

const createETSuccessMock = [
  {
    request: {
      query: CREATE_EXPENSE_TYPE,
      variables: {
        input: {
          glCodeID: "new-unsynced-gl-account",
          name: "New Unsynced Account",
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        createExpenseType: {
          ID: "new-unsynced-gl-account",
          externalID: "2",
          name: "New Unsynced Account",
          glCode: {
            ID: "new-unsynced-gl-account",
            externalID: "2",
            name: "New Unsynced Account",
            code: "118",
            connectorID: "1",
            connectorTypeCode: "quickbooks",
            __typename: "GeneralLedgerAccount",
          },
          __typename: "ExpenseType",
        },
      },
    },
  },
  {
    request: {
      query: CREATE_EXPENSE_TYPE,
      variables: {
        input: {
          glCodeID: "unsynced-matching-gl-account",
          name: "Unsynced Matching Account",
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        createExpenseType: {
          ID: "unsynced-matching-expense-type",
          externalID: "3",
          name: "Unsynced Matching Account",
          glCode: {
            ID: "unsynced-matching-gl-account",
            externalID: "3",
            name: "Unsynced Matching Account",
            code: "119",
            connectorID: "1",
            connectorTypeCode: "quickbooks",
            __typename: "GeneralLedgerAccount",
          },
        },
      },
    },
  },
];

const createETFailureMock = [
  {
    request: {
      query: CREATE_EXPENSE_TYPE,
      variables: {
        input: {
          glCodeID: "new-unsynced-gl-account",
          name: "New Unsynced Account",
          isDeleted: false,
        },
      },
    },
    error: new Error("Create Expense Type failed."),
  },
];

const updateETSuccessMock = [
  {
    request: {
      query: UPDATE_EXPENSE_TYPE,
      variables: {
        id: "matches-unmapped-et-account",
        input: {
          name: "Matches Unmapped ET Account",
          glCodeID: "matches-unmapped-et-account",
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        updateExpenseType: {
          ID: "new-unsynced-gl-account",
          externalID: "2",
          name: "New Unsynced Account",
          glCode: {
            ID: "new-unsynced-gl-account",
            externalID: "2",
            name: "New Unsynced Account",
            code: "118",
            connectorID: "1",
            connectorTypeCode: "quickbooks",
            __typename: "GeneralLedgerAccount",
          },
          __typename: "ExpenseType",
        },
      },
    },
  },
  {
    request: {
      query: UPDATE_EXPENSE_TYPE,
      variables: {
        id: "archived-expense-type",
        input: {
          name: "Matches Archived Expense Type",
          glCodeID: "gl-matches-archived-expense-type",
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        updateExpenseType: {
          ID: "archived-expense-type",
          name: "Matches Archived Expense Type",
          isDeleted: false,
          glCode: {
            ID: "gl-matches-archived-expense-type",
            externalID: "7",
            name: "Matches Archived Expense Type",
            code: "123",
            connectorID: "1",
            connectorTypeCode: "quickbooks",
            __typename: "GeneralLedgerAccount",
          },
          __typename: "ExpenseType",
        },
      },
    },
  },
];

const updateSyncStatusSuccessMock = [
  {
    request: {
      query: UPDATE_ERP_SOURCE_TYPE,
      variables: { sourceType: "expensetypes", input: { synced: true } },
    },
    result: {
      data: {
        updateERPSourceType: {
          dateTime: "",
          sourceType: "expensetypes",
          synced: true,
          __typename: "ERPSourceType",
        },
      },
    },
  },
];

const getDataSuccessMock = [
  {
    request: {
      query: GET_DATA,
    },
    result: {
      data: {
        erpAccounts,
        generalLedgerAccounts,
        expenseTypes,
      },
    },
  },
];

const getWrapper =
  (mocks) =>
  ({ children }) => (
    <ERPConnectorsContext.Provider value={ERPContext}>
      <MockedProvider addTypename={false} mocks={mocks} resolvers={localResolvers.resolvers}>
        {children}
      </MockedProvider>
    </ERPConnectorsContext.Provider>
  );

describe("useERPAccountImport", () => {
  test("decorates accounts with sync information", async () => {
    const { result } = renderHook(() => useERPAccountsImport(() => {}), {
      wrapper: getWrapper(getDataSuccessMock),
    });

    await waitFor(() => {
      const [, , data] = result.current;

      const [
        syncedAccount,
        newUnsyncedAccount,
        unsyncedMatchingAccount,
        matchesUnmappedET,
        setupButUnsynced,
        unmatchingLinkedET,
        matchesArchivedET,
        sameCodeAndExternalID,
        caseInsensitiveMatch,
      ] = data.erpAccounts;

      // account that is already synced
      expect(syncedAccount.isSynced).toBe(true);

      // account with matching account code and an external ID that is identical to its account code
      expect(sameCodeAndExternalID.isSynced).toBe(true);

      // account that is not synced
      expect(newUnsyncedAccount.isSynced).toBe(false);
      expect(newUnsyncedAccount.isNew).toBe(true);
      expect(newUnsyncedAccount.hasETMatch).toBe(false);

      // account that has a matching gl account, but is not synced
      expect(unsyncedMatchingAccount.isSynced).toBe(false);
      expect(unsyncedMatchingAccount.isNew).toBe(false);
      expect(unsyncedMatchingAccount.hasETMatch).toBe(false);

      // account that is not synced, has no matching gl account, but does have a matching
      // expense type
      expect(matchesUnmappedET.isSynced).toBe(false);
      expect(matchesUnmappedET.isNew).toBe(true);
      expect(matchesUnmappedET.hasETMatch).toBe(true);

      // account that is not synced, but already has a matching gl account and expense type
      expect(setupButUnsynced.isSynced).toBe(false);
      expect(setupButUnsynced.isNew).toBe(false);
      expect(setupButUnsynced.hasETMatch).toBe(true);

      // account that has a matching gl account that is already linked to an unmatching expense type
      expect(unmatchingLinkedET.isSynced).toBe(false);
      expect(unmatchingLinkedET.isNew).toBe(false);
      // We don't want to create a new expense type for this account because one is already linked.
      // It will be easier to address this when we get to upsert, though, so it's not reflected in the
      // flag here.
      expect(unmatchingLinkedET.hasETMatch).toBe(false);

      // account has no GL but does match an expense type that is deactivated
      expect(matchesArchivedET.isSynced).toBe(false);
      expect(matchesArchivedET.isNew).toBe(true);
      expect(matchesArchivedET.hasETMatch).toBe(true);

      // account has a match with different casing
      expect(caseInsensitiveMatch.isSynced).toBe(false);
      expect(caseInsensitiveMatch.isNew).toBe(false);
      expect(caseInsensitiveMatch.hasETMatch).toBe(true);
    });
  });

  test.skip("imports accounts and adds/updates expense types and gl accounts correctly", async () => {
    const { result } = renderHook(() => useERPAccountsImport(() => {}), {
      wrapper: getWrapper([
        ...getDataSuccessMock,
        ...createGLAccountSuccessMock,
        ...createETSuccessMock,
        ...updateSyncStatusSuccessMock,
        ...updateGLAccountSuccessMock,
        ...updateETSuccessMock,
      ]),
    });

    await wait();

    const [importERPAccounts, , data] = result.current;

    await importERPAccounts(data.erpAccounts.filter(({ isSynced }) => !isSynced));

    await wait();
    const [
      syncedAccount,
      newUnsyncedAccount,
      unsyncedMatchingAccount,
      matchesUnmappedET,
      setupButUnsynced,
      unmatchingLinkedET,
      matchesArchivedET,
    ] = data.erpAccounts;

    expect(syncedAccount.importStatus).toBeUndefined();
    expect(newUnsyncedAccount.importStatus.status).toBe("success");
    expect(unsyncedMatchingAccount.importStatus.status).toBe("success");
    expect(matchesUnmappedET.importStatus.status).toBe("success");
    expect(setupButUnsynced.importStatus.status).toBe("success");
    expect(unmatchingLinkedET.importStatus.status).toBe("success");
    expect(matchesArchivedET.importStatus.status).toBe("success");
  });

  // flaky test
  test.skip("reports import errors on expense type import", async () => {
    const { result } = renderHook(() => useERPAccountsImport(() => {}), {
      wrapper: getWrapper([
        ...getDataSuccessMock,
        ...createGLAccountSuccessMock,
        ...createETFailureMock,
      ]),
    });

    await wait();

    const [importERPAccounts, , data] = result.current;

    await importERPAccounts([data.erpAccounts[1]]);

    await wait();
    const [, newUnsyncedAccount] = data.erpAccounts;

    expect(newUnsyncedAccount.importStatus.status).toBe("error");
  });

  // flaky test
  test.skip("reports import errors and stops importing expense type when it's gl account fails to import", async () => {
    const { result } = renderHook(() => useERPAccountsImport(), {
      wrapper: getWrapper([...getDataSuccessMock, ...createGLAccountFailureMock]),
    });

    await wait();

    const [importERPAccounts, , data] = result.current;

    await importERPAccounts([data.erpAccounts[1]]);

    await wait();
    const [, newUnsyncedAccount] = data.erpAccounts;

    expect(newUnsyncedAccount.importStatus.status).toBe("error");
  });
});
