import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const komariOrigin = (env.KOMARI_ORIGIN || "http://127.0.0.1:25774").replace(/\/+$/, "");

  const apiProxy: Record<string, ProxyOptions> = {
    "/api": {
      target: komariOrigin,
      changeOrigin: true,
      ws: true,
      configure: (proxy) => {
        // Komari validates Origin === Host (OriginMatchesHost) on HTTP and WebSocket routes.
        proxy.on("proxyReq", (proxyReq) => {
          proxyReq.setHeader("origin", komariOrigin);
        });
        proxy.on("proxyReqWs", (proxyReq) => {
          proxyReq.setHeader("origin", komariOrigin);
        });
      },
    },
  };

  return {
    base: "./",
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: apiProxy,
      watch: {
        ignored: ["**/.local/**", "**/release/**"],
      },
    },
    preview: {
      host: "127.0.0.1",
      port: 4173,
      proxy: apiProxy,
    },
    build: {
      outDir: "dist",
      assetsDir: "assets",
      emptyOutDir: true,
    },
  };
});
