// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const DEV_PORT = 4360;

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // Cerberus Docker image runs Node — not Cloudflare Workers.
  nitro: {
    preset: "node-server",
    // Precompress hashed assets so browsers receive gzip/brotli even when the
    // edge proxy has no `encode` directive.
    compressPublicAssets: true,
  },
  vite: {
    server: {
      host: "127.0.0.1",
      port: DEV_PORT,
      strictPort: true,
    },
  },
});
