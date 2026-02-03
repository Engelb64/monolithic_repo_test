import type { HTMLAttributes } from "react";

import { cn } from "../../lib/utils";

const Skeleton = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => {
  return (
    <div
      data-testid="skeleton"
      className={cn("animate-pulse rounded-md bg-neutrals-300", className)}
      {...props}
    />
  );
};

export { Skeleton };
