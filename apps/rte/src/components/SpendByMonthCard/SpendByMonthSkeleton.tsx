import { Card, Skeleton } from "@core/ui";

const SpendByMonthSkeleton = () => {
  return (
    <Card size="large" title="Spend by Month">
      <div className="flex h-[21.5rem] w-full items-end justify-around">
        <Skeleton className="h-2/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-3/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-4/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-3/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-2/5 w-1/6 bg-gray-300" />
      </div>
    </Card>
  );
};

export default SpendByMonthSkeleton;
