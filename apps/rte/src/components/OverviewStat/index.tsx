import {
  Card,
  Icon,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type CardProps,
  type IconNames,
} from "@core/ui";

import OverviewStatSkeleton from "./OverviewStatSkeleton";

type OverviewStatProps = {
  iconName: IconNames;
  isLoading: boolean;
  percentage: number;
  size: CardProps["size"];
  title: string;
  total: number | string;
} & (
  | {
      total: number;
      type?: "money";
    }
  | {
      total: string;
      type?: undefined;
    }
);

const getIconNameForPercentage = (percentage: number): IconNames => {
  if (percentage > 0) return "ArrowUp";
  if (percentage < 0) return "ArrowDown";
  return "Minus";
};

export const OverviewStat = ({
  title,
  total,
  percentage,
  iconName,
  size,
  type,
  isLoading,
}: OverviewStatProps) => {
  if (isLoading) {
    return <OverviewStatSkeleton size={size} />;
  }

  const totalInDollars = type === "money" ? Math.ceil((total as number) / 100) : total;
  const totalToLocaleString =
    typeof totalInDollars === "number" ? totalInDollars.toLocaleString() : totalInDollars;
  const percentageIconName = getIconNameForPercentage(percentage);
  const formattedPercentage = Math.abs(percentage).toLocaleString();

  return (
    <Card size={size}>
      <div className="flex h-[6.25rem] items-start gap-4 p-4">
        <Icon name={iconName} background="secondary-200" />
        <div className="flex flex-col items-start">
          <Text className="m-0">{title}</Text>
          <Text variant="h1" weight="bold" className="m-0">
            {`${type === "money" ? "$" : ""}${totalToLocaleString}`}
          </Text>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="m-0 flex items-center gap-1">
                  <Icon
                    size="small"
                    name={percentageIconName}
                    background="neutrals-50"
                    color="text-400"
                  />
                  <Text color="text-400" className="m-0">
                    {formattedPercentage}%
                  </Text>
                </div>
              </TooltipTrigger>
              {percentage === 0 && (
                <TooltipContent>Insufficient prior period data for comparison.</TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </Card>
  );
};
