import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

const tanstackStartVirtualImports = [
  "#tanstack-router-entry",
  "#tanstack-start-entry",
  "#tanstack-start-plugin-adapters",
  "tanstack-start-manifest:v",
  "tanstack-start-injected-head-scripts:v",
];

export default defineConfig({
  environments: {
    tanstack_start_app: {
      optimizeDeps: {
        noDiscovery: true,
        include: [],
        exclude: [
          "@tanstack/react-start/server-entry",
          "@tanstack/react-start/server",
          "@tanstack/react-start-server",
          "@tanstack/start-server-core",
          ...tanstackStartVirtualImports,
        ],
      },
    },
  },
  plugins: [
    // Use a custom server entry to keep the SSR error wrapper in place.
    tanstackStart({
      server: { entry: "src/server.ts" },
      router: {
        routesDirectory: "routes",
        generatedRouteTree: "routeTree.gen.ts",
      },
    }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
    cloudflare(),
  ],
});
