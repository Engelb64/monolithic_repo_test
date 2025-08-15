import type { Config } from "tailwindcss";

import sharedConfig from "@core/tailwind-config";

const config: Pick<Config, "prefix" | "presets" | "content"> = {
  content: ["../../packages/ui/components/**/*.{ts,tsx}", "./src/**/*.{ts,tsx,js,jsx}"],
  prefix: "",
  presets: [sharedConfig],
};

export default config;
