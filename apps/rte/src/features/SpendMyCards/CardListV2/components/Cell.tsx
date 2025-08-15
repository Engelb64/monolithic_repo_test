import type { ReactNode } from "react";

import { cn } from "@core/ui/lib/utils";

type CellProps = {
  children: ReactNode;
  className?: string;
};

export const Cell = ({ children, className }: CellProps) => {
  return <div className={cn("flex items-center py-[1.125rem]", className)}>{children}</div>;
};
