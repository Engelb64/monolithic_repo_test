import { useEffect, useState } from "react";

import { Permissions, RoleCode } from "@core/access-checker";
import { Spin } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useTravelDetails from "../../common/useTravelDetails";
import ComponentError from "../../components/ComponentError";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import Tabs from "./components/Tabs";
import TravelDetailsTable from "./components/TravelDetailsTable";
import { Wrapper } from "./styledComponents";

const TravelDetails = () => {
  const { data, loading, error, refetch } = useTravelDetails();

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.travel.admin],
  });

  const [selectedTab, setSelectedTab] = useState(null);

  useEffect(() => {
    if (!selectedTab && data.length) setSelectedTab(data[0].name);
  }, [selectedTab, data]);

  if (error) return <ComponentError size="large" />;

  const travelDetail = data?.find((el) => el.name === selectedTab);

  return (
    <Wrapper>
      <Wrapper.title>Travel Details</Wrapper.title>
      <Wrapper.description>
        For airfare, lodging, and car rental bookings, Center will provide additional information
        about the booking that may be helpful for travel policy and audit practices. In the case
        that such information is unavailable, use this configuration to customize which travel
        booking details employees will be required to enter before submitting an expense.
      </Wrapper.description>
      <Spin spinning={loading}>
        <Tabs tabs={data} selectedTab={selectedTab} onChange={setSelectedTab} />
        <TravelDetailsTable
          lockedFields={travelDetail?.lockedFields}
          data={travelDetail?.fields}
          refetch={refetch}
          isDisable={!hasAdminAccess}
          travelDetailId={travelDetail?.ID}
        />
      </Spin>
    </Wrapper>
  );
};

export default withAuthUser(TravelDetails);
