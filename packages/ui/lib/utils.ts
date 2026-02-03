import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge, validators } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      shadow: [validators.isAny],
    },
  },
});

// eslint-disable-next-line function-name/starts-with-verb
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
