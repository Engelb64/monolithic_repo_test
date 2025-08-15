import ddPlugin from "dd-trace/esbuild.js";
import * as esbuild from "esbuild";
import { copy } from "esbuild-plugin-copy";

await esbuild.build({
  logLevel: "info",
  entryPoints: ["src/lambda.ts"],
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: "node",
  outfile: "dist/index.js",
  plugins: [
    ddPlugin,
    copy({
      resolveFrom: "cwd",
      assets: [
        {
          from: ["./node_modules/saml/lib/*.template"],
          to: ["./dist/"],
        },
        {
          from: ["./node_modules/samlp/templates/*.ejs"],
          to: ["./dist/templates/"],
        },
      ],
      watch: true,
    }),
  ],
  external: ["dd-trace", "datadog-lambda-js"],
});
