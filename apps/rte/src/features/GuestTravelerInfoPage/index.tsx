import { useMemo } from "react";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { userHasFeatures } from "../../common/userHasFeatures";
import featureFlags from "../../utils/featureFlags";
import DefaultPage from "./DefaultPage";
import type { GuestTravelerInfoPageProps } from "./types";
import VirtualCardsPage from "./VirtualCardsPage";

const GuestTravelerInfoPage = (props: GuestTravelerInfoPageProps) => {
  const { toggles } = props.authUser;

  const isVirtualMultiCardEnabled = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );

  return isVirtualMultiCardEnabled ? <VirtualCardsPage {...props} /> : <DefaultPage {...props} />;
};

export default withAuthUser(GuestTravelerInfoPage);
