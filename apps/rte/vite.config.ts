import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import react from "@vitejs/plugin-react-swc";
import browserslistToEsbuild from "browserslist-to-esbuild";
import { defineConfig, type PluginOption, type TransformResult, type ViteDevServer } from "vite";
import checker from "vite-plugin-checker";
import { AntdResolve, createStyleImportPlugin } from "vite-plugin-style-import";
import svgrPlugin from "vite-plugin-svgr";
import viteTsconfigPaths from "vite-tsconfig-paths";

import themes from "@core/ui-legacy/themes";

const getThemes = themes as () => Record<string, string>;

// https://stackoverflow.com/questions/75346495/error-in-vite4-x-ant3-x-react16-unknown-theme-type-undefined-name-un
const getAntDesignIconsFix = () => ({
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

const blockRawImportPlugin: PluginOption = {
  name: "block-raw-import-outside-root",
  enforce: "pre",
  configureServer: (server: ViteDevServer) => {
    server.middlewares.use(
      (req: IncomingMessage, res: ServerResponse, next: (err?: Error) => void) => {
        const url = req.url ?? "";
        if (!url.includes("?import&raw")) {
          next();
          return;
        }

        let pathname = "";
        try {
          const [rawPathname = ""] = url.split("?");
          pathname = decodeURIComponent(rawPathname);
        } catch {
          res.statusCode = 400;
          res.end("Invalid request");
          return;
        }

        const normalizedPath = pathname.replace(/^[\\/]+/, "");
        const root = path.resolve(server.config.root);
        const abs = path.resolve(server.config.root, normalizedPath);
        const isTraversal = url.includes("..") || url.toLowerCase().includes("%2e");
        const insideRoot =
          abs === root ||
          abs.startsWith(root + path.sep) ||
          abs.startsWith(`${root}/`) ||
          abs.startsWith(`${root}\\`);

        if (isTraversal || !insideRoot) {
          res.statusCode = 403;
          res.end("Blocked raw import");
          return;
        }

        res.statusCode = 403;
        res.end("Blocked raw import");
      },
    );
  },
};

// https://vitejs.dev/config/
export default defineConfig(() => ({
  // open chrome on start
  server: {
    port: 3000,
    open: true,
    host: "localhost",
    strictPort: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    host: "localhost",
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
      plugins: [getAntDesignIconsFix()],
    },
  },
  // By default VITE_ is used as a prefix for environment variables
  envPrefix: "REACT_APP_",
  plugins: [
    blockRawImportPlugin,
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
        modifyVars: getThemes(),
        javascriptEnabled: true,
      },
    },
  },
}));
