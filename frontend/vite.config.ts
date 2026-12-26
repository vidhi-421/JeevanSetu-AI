import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";

const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "JeevanSetu AI — Flood Intelligence & Rescue Coordination",
        short_name: "JeevanSetu AI",
        description: "Human-centric flood intelligence and responsible emergency coordination for India.",
        theme_color: "#142D38",
        background_color: "#F4F7F7",
        display: "standalone",
        start_url: "/",
        scope: "/",
        lang: "en-IN",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname === "/api/v1/assistant/safety",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "verified-safety" },
          },
          {
            urlPattern: ({ url }) => url.hostname === "tile.openstreetmap.org",
            handler: "CacheFirst",
            options: { cacheName: "map-tiles", expiration: { maxEntries: 200, maxAgeSeconds: 7 * 86400 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "fonts" },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    host: true,
    port: Number(process.env.PORT ?? 5173),
    strictPort: !!process.env.FIGMA,
    allowedHosts: true,
    proxy: { "/api": { target: backend, changeOrigin: true } },
  },
  preview: { proxy: { "/api": { target: backend, changeOrigin: true } } },
});
