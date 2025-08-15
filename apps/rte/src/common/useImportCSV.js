import { useState } from "react";
import { get } from "lodash";
import { useApolloClient } from "react-apollo";

import { sleep } from "../utils";
import { IMPORT_CSV_STUCK_ERROR } from "../utils/constants";

export const useImportCSV = () => {
  const [manualImportLoadingState, setManualImportLoadingState] = useState(false);
  const [importError, setImportError] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [bucketInfo, setBucketInfo] = useState("");
  const [deactivateExistingItems, setDeactivateItemsCheckbox] = useState(false);
  const [deactivateVisibilityRules, setDeactivateVisibilityRulesCheckbox] = useState(false);
  const [disabledDeactivateVisibilityRulesCheckbox, setDisabledDeactivateVisibilityRulesCheckbox] =
    useState(false);

  const client = useApolloClient();

  const getItemsCount = async (countRequestParams) => {
    const { query, variables, requestName } = countRequestParams;
    const { data } = await client.query({
      query,
      variables,
      fetchPolicy: "network-only",
    });
    return {
      totalCount: get(data, `${requestName}.totalCount`),
      deactivateItemsCount: get(data, `${requestName}.deactivateItemsCount`),
    };
  };

  const retry = ({
    expectedCount,
    expectedDeactivateItemsCount,
    refetch,
    countRequestParams,
    onSuccess = () => null,
  }) => {
    const totalArchive = [];
    const deactivateArchive = [];
    const maxCallCount = 5;
    let i = 0;

    return async function recursiveCall() {
      try {
        await sleep(2000);
        const { totalCount, deactivateItemsCount } = await getItemsCount(countRequestParams);

        if (totalCount === expectedCount && deactivateItemsCount === expectedDeactivateItemsCount) {
          setManualImportLoadingState(false);
          setShowImportModal(false);
          setDeactivateItemsCheckbox(false);
          onSuccess();
          return refetch();
        }

        if (
          totalArchive.at(-1) === totalCount &&
          deactivateArchive.at(-1) === deactivateItemsCount &&
          i < maxCallCount
        ) {
          i += 1;
          return recursiveCall();
        }

        if (i >= maxCallCount) {
          await refetch();
          setManualImportLoadingState(false);
          throw new Error(IMPORT_CSV_STUCK_ERROR);
        }

        totalArchive.push(totalCount);
        deactivateArchive.push(deactivateItemsCount);
        return recursiveCall();
      } catch (err) {
        setImportError(err);
        return err.message;
      }
    };
  };

  return {
    setShowImportModal,
    setManualImportLoadingState,
    retry,
    setImportError,
    bucketInfo,
    deactivateExistingItems,
    setDeactivateItemsCheckbox,
    deactivateVisibilityRules,
    setDeactivateVisibilityRulesCheckbox,
    disabledDeactivateVisibilityRulesCheckbox,
    setDisabledDeactivateVisibilityRulesCheckbox,
    manualImportLoadingState,
    importError,
    showImportModal,
    setBucketInfo,
    getItemsCount,
  };
};
