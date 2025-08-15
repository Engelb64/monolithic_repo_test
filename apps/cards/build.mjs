import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";
import { globSync } from "glob";

await esbuild.build({
  logLevel: "info",
  entryPoints: ["src/service/lambda.ts", ...globSync("src/handlers/**/main.ts")],
  entryNames: "[dir]/index",
  outdir: "dist",
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  plugins: [ddPlugin],
  external: ["dd-trace", "datadog-lambda-js"],
});
