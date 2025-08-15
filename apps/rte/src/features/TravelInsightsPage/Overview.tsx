import { OverviewStat } from "../../components/OverviewStat";
import { PieChartCard } from "../../components/PieChartCard";
import { SpendByMonth } from "../../components/SpendByMonthCard";
import { TopListCard } from "../../components/TopListCard";
import type { TravelInsights } from "../../services/rest/travelInsights/travelInsights";
import { mapSegmentData } from "./utils";

export const Overview = ({ data, isLoading }: { isLoading: boolean; data?: TravelInsights }) => {
  const renderSkeleton = isLoading;
  const {
    airfareSpent,
    carSpent,
    hotelSpent,
    policyCompliance,
    totalSpent,
    spentByMonth,
    spentByPlatform,
    spentByTraveler,
    spentByVendor,
    totalTravelers,
  } = data || {};
  return (
    <>
      <OverviewStat
        size="large"
        title="Total"
        iconName="DollarSign"
        percentage={totalSpent?.percentChange ?? 0}
        total={totalSpent?.currentPeriod?.total ?? 0}
        type="money"
        isLoading={renderSkeleton}
      />
      <OverviewStat
        size="large"
        title="# of Travelers"
        iconName="UsersRound"
        percentage={totalTravelers?.percentChange ?? 0}
        total={totalTravelers?.currentPeriod?.total ?? 0}
        isLoading={renderSkeleton}
      />
      <SpendByMonth data={spentByMonth ?? []} isLoading={renderSkeleton} />
      <PieChartCard
        total={totalSpent?.currentPeriod?.total ?? 0}
        title="Total On Platform vs Off Platform"
        isLoading={renderSkeleton}
        size="large"
        data={[
          {
            id: "onPlat",
            label: "On Platform",
            value: spentByPlatform?.find(({ label }) => label === "On Platform")?.value ?? 0, // TODO: magic string
            color: "#33A38D",
          },
          {
            id: "offPlat",
            label: "Off Platform",
            value: spentByPlatform?.find(({ label }) => label === "Off Platform")?.value ?? 0,
            color: "#91C4B7",
          },
        ]}
      />
      <OverviewStat
        size="medium"
        title="Airfare"
        iconName="Plane"
        percentage={airfareSpent?.percentChange ?? 0}
        total={airfareSpent?.currentPeriod?.total ?? 0}
        type="money"
        isLoading={renderSkeleton}
      />
      <OverviewStat
        size="medium"
        title="Hotel"
        iconName="BedDouble"
        percentage={hotelSpent?.percentChange ?? 0}
        total={hotelSpent?.currentPeriod?.total ?? 0}
        type="money"
        isLoading={renderSkeleton}
      />
      <OverviewStat
        size="medium"
        title="Car"
        iconName="CarFront"
        percentage={carSpent?.percentChange ?? 0}
        total={carSpent?.currentPeriod?.total ?? 0}
        type="money"
        isLoading={renderSkeleton}
      />
      <TopListCard
        title="Top 10 Travelers"
        isLoading={renderSkeleton}
        data={mapSegmentData(spentByTraveler ?? {})}
      />
      <PieChartCard
        total={policyCompliance?.find(({ label }) => label === "Total")?.value ?? 0}
        title="Policy Compliance"
        size="medium"
        isLoading={renderSkeleton}
        data={[
          {
            id: "onPlat",
            label: "Compliant",
            value: policyCompliance?.find(({ label }) => label === "Compliant")?.value ?? 0,
            color: "#E1A209",
          },
          {
            id: "offPlat",
            label: "Not Compliant",
            value: policyCompliance?.find(({ label }) => label === "Not compliant")?.value ?? 0,
            color: "#FEE29F",
          },
        ]}
      />
      <TopListCard
        title="Top 10 Vendors"
        isLoading={renderSkeleton}
        data={mapSegmentData(spentByVendor ?? {})}
      />
    </>
  );
};
