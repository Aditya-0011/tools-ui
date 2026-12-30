import { createLogger, defineConfig, loadEnv } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

import { checkEnv } from "./env.config.ts";

export default defineConfig(({ command, mode }) => {
  const isDev = command === "serve";
  const { errors } = checkEnv(loadEnv(mode, process.cwd(), "VITE_"));
  if (errors.length > 0) {
    const message = `Invalid environment variables:\n  - ${errors.join("\n  - ")}`;
    if (command === "build") throw new Error(message);
    createLogger().warn(message);
  }
  return {
    plugins: [
      tailwindcss(),
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      babel({ presets: [reactCompilerPreset()] }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    worker: { format: "es" },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "react",
                test: /node_modules\/(react|react-dom|scheduler)\//,
              },
              {
                name: "tanstack-router",
                test: /node_modules\/@tanstack\/(react-router|router-core|history)\//,
              },
              {
                name: "react-query",
                test: /node_modules\/@tanstack\/(query-core|react-query)\//,
              },
              {
                name: "preload-helper",
                test: /vite\/preload-helper/,
              },
              {
                name: "lucide-react",
                test: /node_modules\/lucide-react\/(?!dynamic\.mjs|dist\/esm\/(icons\/|DynamicIcon|dynamicIconImports))/,
              },
              {
                name: "lucide-dynamic",
                test: /node_modules\/lucide-react\/(dynamic\.mjs|dist\/esm\/(DynamicIcon|dynamicIconImports)\.mjs)/,
              },
              {
                name: "luxon",
                test: /node_modules\/luxon\//,
              },
              {
                name: "zod",
                test: /node_modules\/zod\//,
              },
            ],
          },
        },
      },
    },
    server: {
      port: isDev ? 5174 : 5173,
    },
  };
});
