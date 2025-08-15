import { Text, type CardProps } from "@core/ui";

export type PieChartCardData = {
  color: string;
  id: string;
  label: string;
  value: number;
};

export type PieChartCardProps = {
  data: PieChartCardData[];
  isLoading: boolean;
  size: CardProps["size"];
  title: string;
  total: number;
};

export type LegendItem = {
  color: string;
  id: string;
  label: string;
  percentage: string;
  value: number;
};

export const CustomLegend = ({ data }: { data: LegendItem[] }) => (
  <div className="flex flex-col gap-2">
    {data.map((item: LegendItem) => {
      const { label, value, percentage, color } = item;
      const valueInDollars = Math.ceil(value / 100);
      return (
        <div key={label} className="flex items-center">
          <span
            className="mr-2 inline-block size-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center">
              <Text className="mr-2 whitespace-nowrap">{label}</Text>
              <span className="bg-neutrals-250 mr-2 inline-block h-3 w-px" />
              <Text className="mr-[0.375rem] whitespace-nowrap" weight="bold">
                ${valueInDollars.toLocaleString()}
              </Text>
              <div className="bg-text-500 mr-[0.375rem] size-[0.3rem] rounded-full" />
              <Text className="mr-1 whitespace-nowrap">{percentage}%</Text>
            </div>
          </div>
        </div>
      );
    })}
  </div>
);

export const getDataWithPercentage = (data: PieChartCardData[], total: number): LegendItem[] => {
  return data.map((item) => ({
    ...item,
    percentage: ((item.value / total) * 100).toFixed(1),
  }));
};
