import { defineConfig } from "astro/config";
import react from "@astrojs/react";

// File-backed albums can change while the local editor and Astro run together.
// The production build still enumerates and prerenders only published routes.
let isDev = false;
export default defineConfig({
  site: process.env.SITE_URL,
  base: process.env.BASE_PATH || "/",
  output: "static",
  trailingSlash: "ignore",
  integrations: [react(), {
    name: "local-album-preview",
    hooks: {
      "astro:config:setup": ({ command }) => { isDev = command === "dev"; },
      "astro:route:setup": ({ route }) => {
        if (isDev && ["src/pages/media/[file].ts", "src/pages/photos/view/[id].astro", "src/pages/camera-library.json.ts", "src/pages/schedule-calendar.json.ts", "src/pages/camera-thumbnails/[id].webp.ts"].includes(route.component)) {
          route.prerender = false;
        }
      }
    }
  }],
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 4321 },
  vite: {
    preview: {
      proxy: {
        "/api/notebook": { target: "http://127.0.0.1:4310", changeOrigin: true }
      }
    },
    server: {
      proxy: {
        "/api": { target: "http://127.0.0.1:4310", changeOrigin: true }
      }
    }
  }
});
