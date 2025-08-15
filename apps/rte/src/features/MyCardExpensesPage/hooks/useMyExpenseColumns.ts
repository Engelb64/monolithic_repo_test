import { useContext, useMemo } from "react";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import type { StoredSortValue } from "../../../common/useExpenseListSorting";
import { userHasFeatures } from "../../../common/userHasFeatures";
import FeatureFlags from "../../../utils/featureFlags";
import type { IAuthUser } from "../../UserInfoPage/types";
import useMyExpenseColumnsNew from "../columns";
import useMyExpenseColumnsOld from "../columns/old";
import type { Expense, OrgDwollaCustomerData } from "../types";

const useMyExpenseColumns = (
  expenses: Expense[],
  isMobile: boolean,
  onThumbnailClick: (expenseID: string, getMapScreenshot: boolean) => void,
  sort: StoredSortValue,
  orgDwollaCustomerData?: OrgDwollaCustomerData,
) => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const virtualMultiCardEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD]),
    [authUser.toggles],
  );

  const oldColumns = useMyExpenseColumnsOld(isMobile, orgDwollaCustomerData);
  const newColumns = useMyExpenseColumnsNew(
    virtualMultiCardEnabled ? expenses : [],
    sort,
    onThumbnailClick,
  );

  if (virtualMultiCardEnabled) {
    return newColumns;
  }

  return oldColumns;
};

export default useMyExpenseColumns;
