import { ResponsivePie } from "@nivo/pie";

import { Card } from "@core/ui";

import NoDataFound from "../NoDataFound";
import { CustomTooltip } from "../SpendByMonthCard/SpendByMonthHelpers";
import { CustomLegend, getDataWithPercentage, type PieChartCardProps } from "./PieChartHelpers";
import PieChartSkeleton from "./PieChartSkeleton";

export const PieChartCard = ({ data, total, size, title, isLoading }: PieChartCardProps) => {
  if (isLoading) {
    return <PieChartSkeleton size={size} title={title} />;
  }
  const totalInDollars = Math.ceil(total / 100);
  const dataWithPercentage = getDataWithPercentage(data, total);
  const adjustedMargin =
    size === "medium"
      ? { top: 20, right: 15, bottom: 20, left: 15 }
      : { top: 20, right: 0, bottom: 20, left: 100 };

  return (
    <Card size={size} title={title}>
      <div className="flex flex-col items-center">
        <div className="flex w-full items-center justify-center">
          {total ? (
            <>
              <div
                className="flex h-[18.5rem] w-[55%] justify-center [&&_svg]:overflow-visible"
                role="img"
                aria-label={`${title} pie chart showing spending breakdown by category`}
              >
                <ResponsivePie
                  data={dataWithPercentage.map(({ label, value, color }) => ({
                    id: label,
                    value: Math.ceil(value / 100),
                    color,
                  }))}
                  margin={adjustedMargin}
                  innerRadius={0.8}
                  activeOuterRadiusOffset={8}
                  colors={({ data: dataObj }) => dataObj.color}
                  enableArcLabels={false}
                  enableArcLinkLabels={false}
                  legends={[]}
                  layers={[
                    "arcs",
                    ({ centerX, centerY }) => (
                      <text
                        x={centerX}
                        y={centerY}
                        textAnchor="middle"
                        dominantBaseline="central"
                        aria-label={`Total: $${totalInDollars.toLocaleString()}`}
                        style={{
                          fontSize: "clamp(1.25rem, 1.75rem, 2rem)",
                          fontWeight: "600",
                          fontFamily:
                            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                        }}
                      >
                        ${totalInDollars.toLocaleString()}
                      </text>
                    ),
                  ]}
                  tooltip={({ datum: { id, value } }) => <CustomTooltip id={id} value={value} />}
                />
              </div>
              <div className="ml-2 flex w-[45%]">
                <CustomLegend data={dataWithPercentage} />
              </div>
              {/* Accessible live region for screen readers */}
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="sr-only"
                id="pie-chart-announcements"
              />
            </>
          ) : (
            <div className="flex h-[18.5rem] w-full">
              <NoDataFound />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
