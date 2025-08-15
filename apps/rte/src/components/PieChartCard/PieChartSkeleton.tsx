import { Card, Skeleton, type CardProps } from "@core/ui";

type SkeletonProps = {
  size: CardProps["size"];
  title: string;
};

const PieChartSkeleton = ({ size, title }: SkeletonProps) => {
  return (
    <Card size={size} title={title}>
      <div className="flex flex-col items-center">
        <div className="flex w-fit items-center justify-center">
          <div className="flex h-[18.5rem] w-2/3 items-center justify-center">
            <Skeleton className="size-40 rounded-full bg-gray-300" />
          </div>
          <div className="ml-4 w-full">
            <div className="space-y-4">
              <Skeleton className="h-6 w-32 bg-gray-300" />
              <Skeleton className="h-6 w-32 bg-gray-300" />
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default PieChartSkeleton;
