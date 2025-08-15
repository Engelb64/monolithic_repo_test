import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";

await esbuild.build({
  logLevel: "info",
  entryPoints: ["src/lambda.ts"],
  outfile: "dist/index.js",
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  plugins: [ddPlugin],
  external: ["dd-trace", "datadog-lambda-js"],
});
