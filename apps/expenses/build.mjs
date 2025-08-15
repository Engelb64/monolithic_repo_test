import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";
import { globSync } from "glob";

await esbuild.build({
  logLevel: "info",
  entryPoints: [
    "src/service/lambda.ts",
    ...globSync("src/bulk-actions/cmd/*/main.ts"),
    ...globSync("src/expense-type-recommender/*/main.ts"),
  ],
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  plugins: [ddPlugin],
  outdir: "dist",
  entryNames: "[dir]/index",
  external: ["dd-trace", "datadog-lambda-js"],
});
