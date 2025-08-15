import { Card, Skeleton, type CardProps } from "@core/ui";

type OverviewStatSkeletonProps = {
  size: CardProps["size"];
};

const OverviewStatSkeleton = ({ size }: OverviewStatSkeletonProps) => {
  return (
    <Card size={size}>
      <div className="flex h-[8.25rem] items-start gap-4 p-4">
        <Skeleton className="size-12 rounded-full" />
        <div className="flex w-2/3 flex-col items-start">
          <Skeleton className="mb-2 h-6 w-1/3" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="mt-2 h-4 w-1/4" />
        </div>
      </div>
    </Card>
  );
};

export default OverviewStatSkeleton;
