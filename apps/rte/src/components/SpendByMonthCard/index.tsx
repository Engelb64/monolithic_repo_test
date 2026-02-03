import { ResponsiveBar } from "@nivo/bar";

import { Card } from "@core/ui";

import NoDataFound from "../NoDataFound";
import {
  calculatePadding,
  CustomTooltip,
  formatData,
  getMaxValue,
  theme,
  type SpendByMonthProps,
} from "./SpendByMonthHelpers";
import SpendByMonthSkeleton from "./SpendByMonthSkeleton";

export const SpendByMonth = ({ data, isLoading }: SpendByMonthProps) => {
  if (isLoading) {
    return <SpendByMonthSkeleton />;
  }

  const formattedData = formatData(data);
  const roundedMaxValue = getMaxValue(data);
  const tickValues = [...new Set([0, roundedMaxValue / 2, roundedMaxValue])];
  const padding = calculatePadding(data.length);

  return (
    <Card size="large" title="Spend by Month">
      <div className="h-[21.5rem] w-[99%]">
        {data && !!data.length ? (
          <>
            <ResponsiveBar
              data={formattedData}
              keys={["total"]}
              indexBy="month"
              margin={{ top: 20, right: 0, bottom: 50, left: 60 }}
              padding={padding}
              valueScale={{ type: "linear" }}
              indexScale={{ type: "band", round: true }}
              colors="#33a38d"
              borderRadius={4}
              maxValue={roundedMaxValue}
              enableLabel={false}
              enableGridY={false}
              axisTop={null}
              axisRight={null}
              axisBottom={{
                tickSize: 8,
                tickPadding: 5,
                legendOffset: 32,
              }}
              axisLeft={{
                tickSize: 0,
                tickValues,
                legendOffset: 20,
                format: (value) => `$${Math.ceil(value / 100 / 1000)}K`,
              }}
              role="application"
              ariaLabel="Spend by Month bar chart showing monthly spending data"
              theme={theme}
              tooltip={({ value, indexValue }) => (
                <CustomTooltip value={Math.ceil(value / 100)} id={indexValue} />
              )}
            />
            {/* Accessible live region for screen readers */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="sr-only"
              id="spend-by-month-announcements"
            />
          </>
        ) : (
          <NoDataFound />
        )}
      </div>
    </Card>
  );
};
