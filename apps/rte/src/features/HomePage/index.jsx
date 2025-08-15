import PropTypes from "prop-types";
import { Redirect, Switch } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { userHasFeatures } from "../../common/userHasFeatures";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import FeatureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";

const HomePage = (props) => {
  const { authUser } = props;
  const { toggles } = authUser;
  const shouldRedirectToExpenseHub = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.expenses.read],
  });

  const isSP = useIsUserEntitledTo({
    roles: [RoleCode.SP],
  });

  const isApprover = useIsUserEntitledTo({
    roles: [RoleCode.EA],
  });

  const virtualMultiCardEnabled = userHasFeatures(toggles, [FeatureFlags.VIRTUAL_MULTI_CARD]);
  let redirectTo = Routes.HOME;
  if (isSP) {
    redirectTo = virtualMultiCardEnabled ? Routes.SPEND_EXPENSES : Routes.MYCARD_OVERVIEW;
  }
  if (isApprover) {
    redirectTo = Routes.MY_APPROVALS;
  }
  if (shouldRedirectToExpenseHub) {
    redirectTo = Routes.EXPENSE_HUB;
  }

  return (
    <Switch>
      <Redirect exact from={Routes.HOME} to={redirectTo} />
    </Switch>
  );
};

HomePage.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(HomePage);
