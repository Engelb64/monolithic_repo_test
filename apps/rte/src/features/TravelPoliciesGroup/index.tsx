import { useMemo, type FC, type ReactElement } from "react";
import { capitalize } from "lodash";
import { useHistory, useLocation } from "react-router-dom";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { userHasFeatures } from "../../common/userHasFeatures";
import PageTitle from "../../components/PageTitle";
import FeatureFlags from "../../utils/featureFlags";
import { NEW_TRAVEL_POLICY_GROUP, TRAVEL_POLICY } from "../../utils/routes";
import { Wrapper } from "../TravelPolicy/styledComponents";
import type { TravelPolicyRecord } from "../TravelPolicy/types";
import type { IAuthUser } from "../UserInfoPage/types";
import { TmcNames } from "./constants";
import { ExternalPolicy } from "./ExternalPolicy";
import { SpotnanaPolicy } from "./SpotnanaPolicy";
import { Content, Description, StyledTabs } from "./styledComponents";

const { TabPane } = StyledTabs;

type TravelPolicyGroup = {
  authUser: IAuthUser;
};

const TravelPolicyGroup: FC<TravelPolicyGroup> = ({ authUser }): ReactElement => {
  const location = useLocation();
  const history = useHistory();
  const historyState = location.state as TravelPolicyRecord;

  const isNewPolicyGroup = NEW_TRAVEL_POLICY_GROUP === location.pathname;

  if (!historyState && !isNewPolicyGroup) {
    history.goBack();
  }

  const goBack = () => history.push(TRAVEL_POLICY);

  const iframeSpotnanaEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FeatureFlags.SPOTNANA_IFRAME]),
    [authUser.toggles],
  );

  const getTabs = () => [
    iframeSpotnanaEnabled && (
      <TabPane
        key={`${TmcNames.Spotnana}_bookings`}
        tab={`${capitalize(TmcNames.Spotnana)} bookings`}
      >
        <SpotnanaPolicy policyID={historyState.ID} authUser={authUser} goBack={goBack} />
      </TabPane>
    ),
    <TabPane key="extrnal_bookings" tab="External bookings">
      <ExternalPolicy policy={historyState} />
    </TabPane>,
  ];

  return (
    <Wrapper>
      <Content>
        <PageTitle goBack={goBack} goBackTitle="Travel Policy" layoutV2>
          {isNewPolicyGroup ? "New Policy Group" : `${historyState?.name} Travel Policy`}
        </PageTitle>
        <Description>
          {isNewPolicyGroup ? (
            <>
              <span>Create a policy group with</span> {capitalize(TmcNames.Spotnana)}{" "}
              <span>below. Once it is saved within </span>
              {capitalize(TmcNames.Spotnana)}
              <span>, it will appear among the policy groups at</span> Center.
            </>
          ) : (
            <span>
              See and edit policy that is applied if the booking is made through{" "}
              {capitalize(TmcNames.Spotnana)}. External bookings will have expense policy applied to
              them once the transaction comes through.
            </span>
          )}
        </Description>
        {isNewPolicyGroup ? (
          <SpotnanaPolicy policyID="new" authUser={authUser} goBack={goBack} />
        ) : (
          /* @ts-ignore */
          <StyledTabs animated={false} destroyInactiveTabPane>
            {getTabs()}
          </StyledTabs>
        )}
      </Content>
    </Wrapper>
  );
};

export default withAuthUser(TravelPolicyGroup);
