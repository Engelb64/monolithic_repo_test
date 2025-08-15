import { useMemo } from "react";

import { Card, Skeleton } from "@core/ui";

type SkeletonProps = {
  title: string;
};

const generateUniqueKey = () => {
  return `${Date.now()}-${Math.random().toString()}`;
};
const TopListSkeleton = ({ title }: SkeletonProps) => {
  const skeletonItems = useMemo(() => Array.from({ length: 5 }, generateUniqueKey), []);
  return (
    <Card size="medium" title={title} customPadding="pt-[.625rem] overflow-y-auto">
      <ul className="max-h-[17.5rem] list-none">
        {skeletonItems.map((key) => (
          <li key={key} className="mb-4 flex items-center justify-between">
            <div className="flex items-center">
              <Skeleton className="mr-[.625rem] size-8 rounded-full bg-gray-300" />
              <Skeleton className="h-6 w-32 bg-gray-300" />
            </div>
            <div className="text-right">
              <Skeleton className="h-6 w-16 bg-gray-300" />
              <Skeleton className="mt-1 h-4 w-24 bg-gray-300" />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default TopListSkeleton;
