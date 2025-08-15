import { Fragment, type FC } from "react";
import { useHistory } from "react-router-dom";

import { constructRoute, TRAVEL_POLICY_GROUP } from "../../utils/routes";
import { Clickable, DividerStyled, SmallTitle } from "./styledComponents";
import type { TravelPolicyRecord } from "./types";

type TravelPoliciesListI = {
  travelPolicyGroups: TravelPolicyRecord[];
};

export const TravelPoliciesList: FC<TravelPoliciesListI> = ({ travelPolicyGroups }) => {
  const history = useHistory();
  const onGroupClick = (policy: TravelPolicyRecord) =>
    history.push(constructRoute(TRAVEL_POLICY_GROUP, { id: policy.ID }), {
      ...policy,
    });

  return (
    <>
      {travelPolicyGroups?.map((pol: TravelPolicyRecord, i: number) => (
        <Fragment key={pol.ID}>
          {i !== 0 && <DividerStyled />}
          <Clickable onClick={() => onGroupClick(pol)}>
            <SmallTitle>{pol.name}</SmallTitle>
          </Clickable>
        </Fragment>
      ))}
    </>
  );
};
