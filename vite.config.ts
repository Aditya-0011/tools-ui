import { createLogger, defineConfig, loadEnv } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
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
      react(),
      babel({ presets: [reactCompilerPreset()] }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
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
                name: "react-router",
                test: /node_modules\/react-router\//,
              },
              {
                name: "react-query",
                test: /node_modules\/@tanstack\/(query-core|react-query)\//,
              },
              {
                name: "lucide-react",
                test: /node_modules\/lucide-react\//,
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
