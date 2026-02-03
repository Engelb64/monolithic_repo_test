import { forwardRef, type HTMLAttributes } from "react";

import { cn } from "../../lib/utils";
import { Text } from "../Text";

const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, role, title, ...props }, ref) => (
    <div
      role={role ?? "region"}
      aria-label={props["aria-label"] || title}
      ref={ref}
      className={cn("rounded-lg border text-card-foreground", className)}
      {...props}
    />
  ),
);

const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex flex-col space-y-1.5 p-4", className)} {...props} />
  ),
);

const CardTitle = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => <Text ref={ref} weight="bold" {...props} />,
);

const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn("p-6", className)} {...props} />,
);

export { Card, CardHeader, CardTitle, CardContent };
