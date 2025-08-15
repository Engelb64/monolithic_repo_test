import { useMemo } from "react";

import { Card, HoverCard, HoverCardContent, HoverCardTrigger, Text } from "@core/ui";

import NoDataFound from "../NoDataFound";
import { PlatformInfo } from "./PlatformInfo";
import { formatPercentage, TopListCardIconOrText } from "./TopListHelpers";
import TopListSkeleton from "./TopListSkeleton";

type SpentData = {
  name: string;
  offPlatform: number;
  onPlatform: number;
  total: number;
  bgColor?: string;
  bookingType?: string;
  logo?: string;
};

type TopListProps = {
  data: SpentData[];
  isLoading: boolean;
  title: string;
};

export const TopListCard = ({ title, data, isLoading }: TopListProps) => {
  const sortedData = useMemo(() => {
    return [...data].sort((firstObject, secondObject) => secondObject.total - firstObject.total);
  }, [data]);

  if (isLoading) {
    return <TopListSkeleton title={title} />;
  }

  if (!data.length) {
    return (
      <Card size="medium" title={title}>
        <div className="w-ful flex h-[18.5rem] justify-center">
          <NoDataFound />
        </div>
      </Card>
    );
  }

  return (
    <Card size="medium" title={title} customPadding="pt-[.625rem]">
      <ul className="mt-1 max-h-[16.5rem] list-none">
        {sortedData.map(({ name, total, onPlatform, bgColor, offPlatform, logo, bookingType }) => {
          const defaultBgColor = bookingType ? "#FFFFFF" : "#001C3D";
          const totalInDollars = Math.ceil(total / 100);
          return (
            <li key={name} className="mb-4 flex items-center justify-between last:mb-0">
              <div className="flex items-center">
                <div
                  className="mr-[.625rem] flex size-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: bgColor ?? defaultBgColor }}
                >
                  <TopListCardIconOrText logo={logo} bookingType={bookingType} name={name} />
                </div>
                <Text color="text-500">{name}</Text>
              </div>
              <HoverCard>
                <HoverCardTrigger>
                  <div className="text-right">
                    <Text
                      weight="bold"
                      color="text-500"
                    >{`$${totalInDollars.toLocaleString()}`}</Text>
                    <Text variant="medium" color="text-400">
                      {formatPercentage(onPlatform, total)} On Platform
                    </Text>
                  </div>
                </HoverCardTrigger>
                <HoverCardContent
                  align="end"
                  side="top"
                  sideOffset={6}
                  className="rounded-md bg-white p-2 shadow-md"
                >
                  <div className="min-w-[15.6875rem] grow p-2">
                    <PlatformInfo
                      label="On Platform"
                      amount={Math.ceil(onPlatform / 100)}
                      percentage={formatPercentage(onPlatform, total)}
                      colorClass="bg-secondary-400"
                    />
                    <PlatformInfo
                      label="Off Platform"
                      amount={Math.ceil(offPlatform / 100)}
                      percentage={formatPercentage(offPlatform, total)}
                      colorClass="bg-secondary-300"
                    />
                  </div>
                </HoverCardContent>
              </HoverCard>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
