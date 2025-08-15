import react from "@vitejs/plugin-react-swc";
import browserslistToEsbuild from "browserslist-to-esbuild";
import { defineConfig } from "vite";
import svgrPlugin from "vite-plugin-svgr";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  // open chrome on start
  server: {
    port: 3000,
    open: true,
    host: true,
  },
  build: {
    sourcemap: true,
    // changes default outDir from dist to build
    outDir: "build",
    // Uses browserslist in package.json to create equivalent build targets for vite
    target: browserslistToEsbuild(),
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
  },
  // By default VITE_ is used as a prefix for environment variables
  envPrefix: "REACT_APP_",
  plugins: [react({ plugins: [["@swc/plugin-styled-components", {}]] }), svgrPlugin()],
}));
