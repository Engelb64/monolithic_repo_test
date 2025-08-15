import { OverviewStat } from "../../components/OverviewStat";
import { PieChartCard } from "../../components/PieChartCard";
import { SpendByMonth } from "../../components/SpendByMonthCard";
import { TopListCard } from "../../components/TopListCard";
import type { TravelInsights } from "../../services/rest/travelInsights/travelInsights";
import { mapSegmentData } from "./utils";

export const Hotel = ({ data, isLoading }: { isLoading: boolean; data?: TravelInsights }) => {
  const renderSkeleton = isLoading;
  const {
    totalSpent,
    totalTravelers,
    averageCost,
    numberOfBookings,
    spentByMonth,
    spentByPlatform,
    spentByTraveler,
    spentByVendor,
    policyCompliance,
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
        size="large"
        isLoading={renderSkeleton}
        data={[
          {
            id: "onPlat",
            label: "On Platform",
            value: spentByPlatform?.find(({ label }) => label === "On Platform")?.value ?? 0,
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
        size="large"
        title="Number of bookings"
        iconName="BedDouble"
        percentage={numberOfBookings?.percentChange ?? 0}
        total={numberOfBookings?.currentPeriod?.total ?? 0}
        isLoading={renderSkeleton}
      />
      <OverviewStat
        size="large"
        title="Avg. Cost per Night"
        iconName="Moon"
        percentage={averageCost?.percentChange ?? 0}
        total={averageCost?.currentPeriod?.total ?? 0}
        type="money"
        isLoading={renderSkeleton}
      />
      <TopListCard
        title="Top 10 Travelers"
        isLoading={renderSkeleton}
        data={mapSegmentData(spentByTraveler ?? {})}
      />
      <PieChartCard
        isLoading={renderSkeleton}
        total={totalSpent?.currentPeriod?.total ?? 0}
        title="Policy Compliance"
        size="medium"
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
        isLoading={renderSkeleton}
        title="Top 10 Vendors"
        data={mapSegmentData(spentByVendor ?? {})}
      />
    </>
  );
};
