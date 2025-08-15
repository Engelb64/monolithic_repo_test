import { useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import { get, keyBy, values } from "lodash";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";

import { COST_CENTER_LIST_FRAGMENT } from "../services/graphql/fragments";
import { getPath, injectPath } from "../utils/costCenter";
import useBulkImport from "./useBulkImport";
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

export const GET_DATA = gql`
  query getData {
    costCenters {
      ID
      name
      externalID
      parentID
    }
    erpCostCenters(source: "class") {
      ID
      name
      parentID
    }
  }
`;

export const GET_COST_CENTERS = gql`
  query costCenters($archived: Boolean) {
    costCenters(archived: $archived) {
      ID
      name
      externalID
      parentID
    }
  }
`;

export const CREATE_COST_CENTER = gql`
  mutation createCostCenter($input: CostCenterInput!) {
    createCostCenter(input: $input) {
      ID
      name
      externalID
      parentID
    }
  }
`;

export const UPDATE_COST_CENTER = gql`
  mutation updateCostCenter($id: ID!, $input: CostCenterInput!) {
    updateCostCenter(id: $id, input: $input) {
      ID
      name
      externalID
      parentID
    }
  }
`;

export const GET_ALL_COST_CENTERS = gql`
  query costCenters {
    costCenters {
      spenders
      ...CostCenterListFragment
    }
  }
  ${COST_CENTER_LIST_FRAGMENT}
`;

const getKey = (x) => x.path;

const getExternalKey = (x) => x.externalID;

let importStatusMapping = {};

const useERPCostCentersImport = ({ onImportComplete } = {}) => {
  const [updateSyncStatus] = useMutation(UPDATE_ERP_SOURCE_TYPE, {
    variables: { sourceType: "costcenters", input: { synced: true } },
  });
  const [reloadCostCenters] = useLazyQuery(GET_COST_CENTERS, {
    variables: { archived: false },
    fetchPolicy: "network-only",
  });

  const [reloadAllCostCenters] = useLazyQuery(GET_ALL_COST_CENTERS, {
    fetchPolicy: "network-only",
  });

  const query = useQuery(GET_DATA, {
    fetchPolicy: "network-only",
  });
  const costCentersData = get(query, "data.costCenters", []);
  const erpCostCenters = get(query, "data.erpCostCenters", []);

  const [isImporting, setIsImporting] = useState(false);
  const [importStatuses, setImportStatuses] = useState({});

  useEffect(
    () => () => {
      importStatusMapping = {};
    },
    [],
  );

  const root = useMemo(() => costCentersData.find((x) => !x.parentID), [costCentersData]);

  const costCenters = useMemo(() => injectPath(costCentersData), [costCentersData]);

  const [mapping, updateMapping] = useProgressiveMapping(costCenters, getKey);

  const [externalMapping, updateExternalMapping] = useProgressiveMapping(
    costCenters,
    getExternalKey,
  );

  const decoratedErpCostCenters = useMemo(() => {
    if (!erpCostCenters?.length) return [];

    const costCentersByPath = keyBy(costCenters, (x) => x.path);

    const syncedCostCenters = keyBy(
      costCenters.filter((x) => x.externalID),
      (y) => y.externalID,
    );

    const ccs = [root, ...erpCostCenters];
    const ccsMap = keyBy(erpCostCenters, "ID");
    ccs.forEach((cc) => {
      // If the parent ID is null, or if the parent ID is for a Cost Center that,
      // for whatever reason, we don't have access to, then set it to the root.
      if (!ccsMap[cc.parentID] && cc.ID !== root.ID) {
        cc.parentID = root.ID;
      }
    });

    let costCentersToImport = 0;
    const ccsByID = keyBy(ccs, (x) => x.ID);
    ccs.forEach((cc) => {
      cc.path = getPath(ccsByID, cc);
      cc.isSynced = !!syncedCostCenters[cc.ID];
      cc.isNew = !costCentersByPath[getKey(cc)];
      cc.importStatus = importStatuses[cc.ID];
      if (!cc.isSynced || cc.isNew) {
        costCentersToImport += 1;
      }
    });
    if (costCentersToImport === 1) {
      // Root is always set to isSynced = false (meaning it's can be checked),
      // If there are no cost centers to import, do not have a checkbox next
      // to the root.
      ccs.find((x) => x.ID === root.ID).isSynced = true;
    }
    return ccs;
  }, [costCenters, erpCostCenters, root, importStatuses]);

  const [importCostCenters] = useBulkImport(
    CREATE_COST_CENTER,
    UPDATE_COST_CENTER,
    null,
    null,
    mapping,
    getKey,
  );

  // A node is readyToImport if its parent is the root node, or its parent has
  // already been synced into Center.
  const readyToImport = (x) => x.name && (x.parentID === root.ID || externalMapping[x.parentID]);

  // Maps a CostCenter to CostCenterInput.
  const getInputValue = (x) => {
    const parent = x.parentID && externalMapping[x.parentID];
    return {
      name: x.name,
      externalID: x.ID,
      parentCostCenterID: (parent || root).ID,
    };
  };

  const handleImportStatusChanged = (item, importStatus) => {
    importStatusMapping[item.ID] = { ...importStatus };
    setImportStatuses({ ...importStatusMapping });
  };

  const importERPCostCenters = async (ccs) => {
    setIsImporting(true);
    let remaining = ccs.filter((x) => root !== x).filter(getKey);
    while (remaining.length) {
      const ccsReadyToImport = remaining.filter(readyToImport);
      if (!ccsReadyToImport.length) {
        console.error(`${remaining.length} cost centers were not imported`);
        break;
      }
      remaining = remaining.filter((x) => !readyToImport(x));

      const results = await importCostCenters(ccsReadyToImport, {
        getInputValue,
        onImportStatusChanged: (item, importStatus) =>
          handleImportStatusChanged(item, importStatus),
      });
      const processed = results.map((x) => {
        if (x.status === "fulfilled") {
          return x.value?.data && (x.value.data.createCostCenter || x.value.data.updateCostCenter);
        }
        return null;
      });
      updateMapping(processed);
      updateExternalMapping(processed);
    }

    let successCount = 0;
    let errorCount = 0;
    values(importStatusMapping).forEach((v) => {
      if (v.status === "success") successCount += 1;
      if (v.status === "error") errorCount += 1;
    });

    if (successCount) {
      await updateSyncStatus();
      reloadCostCenters();
      reloadAllCostCenters();
    }

    setIsImporting(false);
    if (onImportComplete) {
      onImportComplete({
        total: successCount + errorCount,
        successCount,
        errorCount,
      });
    }
  };

  return [
    importERPCostCenters,
    { isImporting },
    { ...query, mapping, root, erpCostCenters: decoratedErpCostCenters },
  ];
};

export default useERPCostCentersImport;
