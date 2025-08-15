import react from "@vitejs/plugin-react-swc";
import browserslistToEsbuild from "browserslist-to-esbuild";
import { defineConfig, type TransformResult } from "vite";
import checker from "vite-plugin-checker";
import { AntdResolve, createStyleImportPlugin } from "vite-plugin-style-import";
import svgrPlugin from "vite-plugin-svgr";
import viteTsconfigPaths from "vite-tsconfig-paths";

import themes from "@core/ui-legacy/themes";

// https://stackoverflow.com/questions/75346495/error-in-vite4-x-ant3-x-react16-unknown-theme-type-undefined-name-un
const antDesignIconsFix = () => ({
  name: "@ant-design-icons-fix",
  transform: (code: string, id: string): TransformResult => {
    if (id.includes("@ant-design/icons/lib/dist.js")) {
      return {
        code: code.replace(", dist as default", ""),
        map: null,
      };
    }
    return {
      code,
      map: null,
    };
  },
});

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
    rollupOptions: {
      plugins: [antDesignIconsFix()],
    },
  },
  // By default VITE_ is used as a prefix for environment variables
  envPrefix: "REACT_APP_",
  plugins: [
    react({ plugins: [["@swc/plugin-styled-components", {}]] }),
    createStyleImportPlugin({
      resolves: [AntdResolve()],
    }),
    svgrPlugin(),
    viteTsconfigPaths(),
    checker({ typescript: true }),
  ],
  css: {
    preprocessorOptions: {
      less: {
        modifyVars: themes(),
        javascriptEnabled: true,
      },
    },
  },
}));
