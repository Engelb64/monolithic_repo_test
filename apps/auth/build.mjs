import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";

await esbuild.build({
  logLevel: "info",
  entryPoints: ["src/authorizer/main.ts", "src/pretokengeneration/main.ts"],
  entryNames: "[dir]/index",
  outdir: "dist",
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  plugins: [ddPlugin],
  external: ["dd-trace", "datadog-lambda-js"],
});
