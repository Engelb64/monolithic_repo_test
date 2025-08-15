import { useCallback, useEffect, useMemo, useState } from "react";
import { debounce } from "lodash";
import { useLazyQuery } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import type { CardSecurityInfoQueryResponse } from "../features/SpendMyCards/types";
import { GET_CARD_SECURITY_INFO } from "../services/graphql/queries";

const useCardSecurityInfo = () => {
  const [activeCardID, setActiveCardID] = useState<string | null>(null);
  const [fetchCardSecurityInfo, { loading, data: cardSecurityInfoResponse, variables }] =
    useLazyQuery<CardSecurityInfoQueryResponse>(GET_CARD_SECURITY_INFO, {
      onError: () => {
        Notifier.notification({
          type: "error",
          message: "Fetch card security info",
          description: `Error while fetching card security info.`,
        });

        setActiveCardID(null);
      },
    });

  useEffect(() => {
    if (!activeCardID) {
      return;
    }

    fetchCardSecurityInfo({
      variables: {
        ID: activeCardID,
      },
    });
  }, [activeCardID, fetchCardSecurityInfo]);

  const handleReset = useCallback(() => {
    setActiveCardID(null);
  }, []);

  const debouncedReset = useMemo(() => debounce(handleReset, 60000), [handleReset]);

  useEffect(() => {
    if (activeCardID) {
      debouncedReset();
    } else if (debouncedReset.cancel) {
      debouncedReset.cancel();
    }
  }, [activeCardID, debouncedReset]);

  return {
    setActiveCardID,
    activeCardID,
    loading,
    cardSecurityInfo:
      activeCardID && variables?.ID === activeCardID
        ? cardSecurityInfoResponse?.cardSecurityInfo
        : undefined,
  };
};

export default useCardSecurityInfo;
