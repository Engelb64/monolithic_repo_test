import { useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import { get, keyBy, values } from "lodash";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";

import {
  EXPENSE_TYPE_FRAGMENT,
  GENERAL_LEDGER_ACCOUNT_FRAGMENT,
} from "../services/graphql/fragments";
import useBulkImport from "./useBulkImport";
import useConnectedERPConnector from "./useConnectedERPConnector";
import useProgressiveMapping from "./useProgressiveMapping";

export const UPDATE_ERP_SOURCE_TYPE = gql`
  mutation updateERPSourceType($sourceType: String!, $input: ERPSourceTypeUpdateInput!) {
    updateERPSourceType(sourceType: $sourceType, input: $input) {
      dateTime
      sourceType
      synced
    }
  }
`;

export const CREATE_GENERAL_LEDGER_ACCOUNT = gql`
  mutation createGeneralLedgerAccount($input: GeneralLedgerAccountInput!) {
    createGeneralLedgerAccount(input: $input) {
      ID
      externalID
      name
      code
      connectorID
      connectorTypeCode
    }
  }
`;

export const UPDATE_GENERAL_LEDGER_ACCOUNT = gql`
  mutation updateGeneralLedgerAccount($id: ID!, $input: GeneralLedgerAccountInput!) {
    updateGeneralLedgerAccount(id: $id, input: $input) {
      ID
      externalID
      name
      code
      connectorID
      connectorTypeCode
    }
  }
`;

export const CREATE_EXPENSE_TYPE = gql`
  mutation createExpenseType($input: ExpenseTypeInput!) {
    createExpenseType(input: $input) {
      ID
      name
      glCode {
        ID
      }
    }
  }
`;

export const UPDATE_EXPENSE_TYPE = gql`
  mutation updateExpenseType($id: ID!, $input: ExpenseTypeInput!) {
    updateExpenseType(id: $id, input: $input) {
      ID
      name
      glCode {
        ID
      }
    }
  }
`;

export const GET_EXPENSE_TYPES = gql`
  query expenseTypes($showDeleted: Boolean) {
    expenseTypes(showDeleted: $showDeleted) {
      ...ExpenseTypeFragment
    }
  }
  ${EXPENSE_TYPE_FRAGMENT}
`;

export const GET_GENERAL_LEDGER = gql`
  query generalLedgerAccounts($limit: Int, $offset: String) {
    generalLedgerAccounts(limit: $limit, offset: $offset) {
      items {
        ...GeneralLedgerAccountFragment
      }
    }
  }
  ${GENERAL_LEDGER_ACCOUNT_FRAGMENT}
`;

export const GET_DATA = gql`
  query getData {
    expenseTypes(showDeleted: true) {
      ID
      name
      isDeleted
      glCode {
        ID
        externalID
        name
        code
      }
    }
    generalLedgerAccounts(limit: -1) {
      items {
        ID
        externalID
        name
        code
      }
    }
    erpAccounts {
      ID
      name
      code
      type
    }
  }
`;

const getGLKey = (x) =>
  x.code && x.code !== "0" ? `${x.code}:${x.name.toLowerCase()}` : `:${x.name.toLowerCase()}`;

const getETKey = (x) => x.name.toLowerCase();
const getETMappingValue = (x) => {
  const { ID, name, glCode } = x || {};
  const { ID: glCodeID } = glCode || {};
  return { ID, name, glCodeID };
};

let importStatusMapping = {};

const useERPAccountsImport = ({ onImportComplete } = {}) => {
  const { connectedErpConnector } = useConnectedERPConnector();

  const [updateSyncStatus] = useMutation(UPDATE_ERP_SOURCE_TYPE, {
    variables: { sourceType: "expensetypes", input: { synced: true } },
  });
  const [reloadExpenseTypes] = useLazyQuery(GET_EXPENSE_TYPES, {
    fetchPolicy: "network-only",
  });

  const [reloadAllExpenseTypes] = useLazyQuery(GET_EXPENSE_TYPES, {
    variables: { showDeleted: true },
    fetchPolicy: "network-only",
  });

  const [reloadGLAccounts] = useLazyQuery(GET_GENERAL_LEDGER, {
    variables: { limit: -1 },
    fetchPolicy: "network-only",
  });

  const query = useQuery(GET_DATA, {
    fetchPolicy: "network-only",
  });
  const glAccounts = get(query, "data.generalLedgerAccounts.items", []);
  const expenseTypes = get(query, "data.expenseTypes", []);
  const erpAccounts = get(query, "data.erpAccounts", []);

  const [isImporting, setIsImporting] = useState(false);
  const [importStatuses, setImportStatuses] = useState({});

  // Unmount
  useEffect(
    () => () => {
      importStatusMapping = {};
    },
    [],
  );

  const [glAccountsMapping, updateGLMapping] = useProgressiveMapping(glAccounts, getGLKey);

  const [importGLAccounts] = useBulkImport(
    CREATE_GENERAL_LEDGER_ACCOUNT,
    UPDATE_GENERAL_LEDGER_ACCOUNT,
    null,
    null,
    glAccountsMapping,
    getGLKey,
  );

  const [expenseTypesMapping, updateExpenseTypeMapping] = useProgressiveMapping(
    expenseTypes,
    getETKey,
    getETMappingValue,
  );

  const getETGLCode = (x) => get(x, "glCodeID") || get(x, "glCode.ID");
  const linkedEtGlCodes = expenseTypes.filter(getETGLCode).map(getETGLCode);
  const linkedSet = new Set(linkedEtGlCodes);

  const [importExpenseTypes] = useBulkImport(
    CREATE_EXPENSE_TYPE,
    UPDATE_EXPENSE_TYPE,
    null,
    null,
    expenseTypesMapping,
    getETKey,
    (et) => linkedSet.has(getETGLCode(et)),
  );

  const decoratedERPAccounts = useMemo(() => {
    const matchExpenseType = (account, glAccount) => {
      const etNameAndGl = {
        name: account.name,
        glCode: glAccount,
      };
      const etNameNotGl = {
        name: account.name,
      };

      return (
        expenseTypesMapping[getETKey(etNameAndGl)] || expenseTypesMapping[getETKey(etNameNotGl)]
      );
    };

    const syncedAccountsMap = keyBy(
      glAccounts.filter((x) => x.externalID),
      (y) => y.externalID,
    );

    // This returns a map of account.code –> account for all accounts whose account
    // code matches its external ID.
    const accountCodeMap = keyBy(
      glAccounts.filter((x) => (x.externalID ?? x.externalID) === x.code),
      (y) => y.code,
    );

    updateGLMapping(glAccounts);
    updateExpenseTypeMapping(expenseTypes);
    return erpAccounts.map((account) => {
      const glAccount = glAccountsMapping[getGLKey(account)];
      const expenseType = matchExpenseType(account, glAccount);
      const glAccountUpdated = Object.values(glAccountsMapping).find(
        (item) => item.externalID === account.ID,
      );
      const expenseTypeUpdated = Object.values(expenseTypesMapping).find(
        (item) => item.glCodeID === glAccountUpdated?.ID,
      );
      let isSynced = false;

      // We used to use ERP account codes as external IDs but we now use their account
      // IDs instead. There are some customers, though, who have account codes as their
      // external IDs and so if: (a) we can't find a GL account whose external ID matches
      // a given ERP account's ID, and (b) we can find a GL account with the same account
      // code as the given ERP account, and (c) that GL account has an external ID which
      // is the same as it's account code, then we should consider that account to be
      // synced.
      if (syncedAccountsMap[account.ID]) {
        // We found an account with a matching external ID.
        isSynced = true;
      } else {
        // We didn't find a matching external ID...
        // ...but, if we found glAccount.code == glAccount.externalID == erpAccount.code...
        if (accountCodeMap[account.code]) isSynced = true;
      }
      account.isSynced = isSynced;
      account.isNew = account.isNew || !glAccount;
      account.hasETMatch = !!expenseType;
      account.importStatus = importStatuses[account.ID];
      if (glAccountUpdated?.externalID === account.ID && account.isSynced) {
        account.centerName =
          expenseTypeUpdated?.name && expenseTypeUpdated?.glCodeID
            ? expenseTypeUpdated?.name
            : glAccountUpdated?.name;
      }
      return account;
    });
  }, [
    erpAccounts,
    expenseTypes,
    expenseTypesMapping,
    glAccounts,
    glAccountsMapping,
    importStatuses,
    updateGLMapping,
    updateExpenseTypeMapping,
  ]);

  const getGLInputValue = (account) => {
    const { ID: externalID, name, code } = account;
    const connectorID = connectedErpConnector ? connectedErpConnector.ID : "0";
    const connectorTypeCode = connectedErpConnector ? connectedErpConnector.type : null;
    return {
      externalID,
      name,
      code: code || "0",
      connectorID,
      connectorTypeCode,
    };
  };

  const getETInputValue = (account) => {
    const input = {
      name: account.name,
      isDeleted: false,
    };
    const glKey = getGLKey(account);
    const glCodeID = glKey && glAccountsMapping[glKey]?.ID;
    if (glCodeID) {
      input.glCodeID = glCodeID;
    }
    return input;
  };

  const handleImportStatusChanged = (item, importStatus, type) => {
    if (type === "GL" && importStatus.status === "success") return;
    importStatusMapping[item.ID] = { ...importStatus };
    setImportStatuses({ ...importStatusMapping });
  };

  const importERPAccounts = async (accounts) => {
    setIsImporting(true);
    const glAccountsToImport = accounts.filter(getGLKey);
    const glAccountsResults = await importGLAccounts(glAccountsToImport, {
      getInputValue: getGLInputValue,
      onImportStatusChanged: (item, importStatus) =>
        handleImportStatusChanged(item, importStatus, "GL"),
    });

    updateGLMapping(
      glAccountsResults.map((x) => {
        if (x.status === "fulfilled") {
          return x.value?.data?.createGeneralLedgerAccount;
        }
        return null;
      }),
    );
    // get**Key functions meant to be applied only to Center entities,
    // not to external ERP entities as they might have different structure.
    // For now we have to artificially augment ERP entities with required properties
    const expenseTypesToImport = accounts
      .filter((x) => x.name && getGLKey(x) && glAccountsMapping[getGLKey(x)])
      .map((x) => ({
        ...x,
        glCode: glAccountsMapping[getGLKey(x)],
      }));
    await importExpenseTypes(expenseTypesToImport, {
      getInputValue: getETInputValue,
      onImportStatusChanged: (item, importStatus) =>
        handleImportStatusChanged(item, importStatus, "ET"),
    });

    let successCount = 0;
    let errorCount = 0;
    values(importStatusMapping).forEach((v) => {
      if (v.status === "success") successCount += 1;
      if (v.status === "error") errorCount += 1;
    });

    if (successCount) {
      await updateSyncStatus();
      reloadExpenseTypes();
      reloadAllExpenseTypes();
    }

    setIsImporting(false);
    reloadGLAccounts();
    if (onImportComplete) {
      onImportComplete({
        total: successCount + errorCount,
        successCount,
        errorCount,
      });
      importStatusMapping = {};
    }
  };

  return [
    importERPAccounts,
    { isImporting },
    {
      ...query,
      glAccountsMapping,
      expenseTypesMapping,
      erpAccounts: decoratedERPAccounts,
    },
  ];
};

export default useERPAccountsImport;
