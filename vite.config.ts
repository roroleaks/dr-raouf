// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Lovable serves uploaded images from /__l5e/ on its own hosting. Other hosts do not
// have them, so a Vercel build forwards that path to the Lovable site.
const vercelImages: { preset?: string; vercel: object } = {
  vercel: {
    config: {
      version: 3,
      routes: [{ src: "^/__l5e/(.*)$", dest: "https://dr-raouf.lovable.app/__l5e/$1" }],
    },
  },
};

export default defineConfig({
  nitro: vercelImages,
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
