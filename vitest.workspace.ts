import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  // You can use a list of glob patterns to define your workspaces.
  // Vitest expects a list of config files or directories where
  // there are either tests or a config file.
  "packages/*/",
  "apps/*/",
]);
