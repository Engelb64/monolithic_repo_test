import { useEffect, useMemo, type FC, type ReactElement } from "react";
import { useLazyQuery } from "react-apollo";
import { useHistory } from "react-router-dom";

import { Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import ComponentError from "../../components/ComponentError";
import { GET_POLICY_GROUPS } from "../../services/graphql/queries";
import FeatureFlags from "../../utils/featureFlags";
import { NEW_TRAVEL_POLICY_GROUP } from "../../utils/routes";
import type { IAuthUser } from "../UserInfoPage/types";
import {
  AddBtn,
  AddIcon,
  Content,
  Description,
  Head,
  PolicySection,
  Subtitle,
  Title,
  Wrapper,
} from "./styledComponents";
import { TravelPoliciesList } from "./TravelPoliciesList";

type TravelPolicy = {
  authUser: IAuthUser;
};

const TravelPolicy: FC<TravelPolicy> = ({ authUser }): ReactElement => {
  const { loading: pageCtxLoading, context } = useConditionBuilderContext(null, null, true);
  const [getPolicies, { data, loading, error }] = useLazyQuery(GET_POLICY_GROUPS);

  const isContextReady = !!context && !!Object.keys(context).length;
  useEffect(() => {
    if (isContextReady) {
      getPolicies();
    }
  }, [getPolicies, isContextReady]);

  const history = useHistory();
  const onNewPolicyClick = () => history.push(NEW_TRAVEL_POLICY_GROUP);

  const iframeNewPolicyEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FeatureFlags.SPOTNANA_IFRAME_NEW_POLICY]),
    [authUser.toggles],
  );

  if (error) return <ComponentError size="large" />;

  return (
    <Wrapper>
      <Content>
        <Head>
          <Title>Travel Policy</Title>
          {iframeNewPolicyEnabled ? (
            <AddBtn
              id="add-new-policy-btn"
              key="add-new-policy-btn"
              data-testid="add-new-policy-btn"
              type="primary"
              size="default"
              htmlType="button"
              onClick={onNewPolicyClick}
            >
              <AddIcon type="plus" />
              New policy group
            </AddBtn>
          ) : null}
        </Head>
        <Description>
          <span>Create and edit your travel policy to use for travel bookings.</span> Only one
          policy can be applied per booking.
        </Description>
        <Spin spinning={loading || pageCtxLoading}>
          <PolicySection>
            <Subtitle>Policy groups</Subtitle>
            <TravelPoliciesList travelPolicyGroups={data?.travelPolicyGroups} />
          </PolicySection>
        </Spin>
      </Content>
    </Wrapper>
  );
};

export default withAuthUser(TravelPolicy);
