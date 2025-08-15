import { useContext, useMemo } from "react";

import type { IAuthUser } from "../features/UserInfoPage/types";
import type { FeatureFlag } from "../utils/featureFlags";
import AuthUserContext from "./contexts/AuthUserContext";
import { userHasFeatures } from "./userHasFeatures";

const useAuthUserHasFeatures = (flags: FeatureFlag[]) => {
  const { toggles } = useContext<IAuthUser>(AuthUserContext);
  return useMemo(() => userHasFeatures(toggles, flags), [toggles, flags]);
};

export default useAuthUserHasFeatures;
