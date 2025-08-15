import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";

await esbuild.build({
  logLevel: "info",
  entryPoints: ["src/lambda.ts"],
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  plugins: [ddPlugin],
  outfile: "dist/index.js",
  external: ["dd-trace", "datadog-lambda-js"],
});
