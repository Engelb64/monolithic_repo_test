import type { Config } from "tailwindcss";

import sharedConfig from "@core/tailwind-config";

const config: Pick<Config, "prefix" | "presets" | "content"> = {
  content: ["./components/**/*.{ts,tsx}"],
  prefix: "",
  presets: [sharedConfig],
};

export default config;
