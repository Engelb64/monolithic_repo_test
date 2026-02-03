import classNames from "classnames";

import { cn } from "../../lib/utils";
import * as Icons from "./icons";

export type IconNames = keyof typeof Icons;

type Size = "xsmall" | "small" | "medium" | "large";

export type IconProps = {
  name: IconNames;
  background?: string | null;
  className?: string;
  color?: string;
  customSize?: { container: string; icon: number };
  size?: Size;
};

const sizeMapping: {
  [key in Size | `${Size}_bg`]: { icon: number; container?: string };
} = {
  // No background
  xsmall: { icon: 16 },
  small: { icon: 20 },
  medium: { icon: 24 },
  large: { icon: 32 },
  // With background
  xsmall_bg: { container: "h-4 w-4", icon: 12 },
  small_bg: { container: "h-5 w-5", icon: 14 },
  medium_bg: { container: "h-6 w-6", icon: 16 },
  large_bg: { container: "h-8 w-8", icon: 24 },
};

export const Icon = ({
  name,
  background = null,
  color = "success-600",
  size = "large",
  className,
  customSize,
}: IconProps) => {
  // eslint-disable-next-line import/namespace
  const LucideIcon = Icons[name];
  const hasBackground = Boolean(background);
  const sizeKey = hasBackground ? `${size}_bg` : size;
  const { container, icon } = customSize ?? sizeMapping[sizeKey] ?? sizeMapping.large!;
  const colorClass = `text-${color}`;
  const backgroundClass = hasBackground ? `bg-${background}` : "";

  return (
    <div
      data-testid="icon-container"
      className={classNames(
        "inline-flex items-center justify-center rounded-full",
        container,
        backgroundClass,
        className,
      )}
    >
      <LucideIcon className={cn(colorClass, "fill-none stroke-current")} size={icon} />
    </div>
  );
};
