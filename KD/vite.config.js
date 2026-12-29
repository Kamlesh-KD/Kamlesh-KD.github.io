import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
 
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        earth2: path.resolve(__dirname, "earth2/index.html"),
      },
    },
  },
  server: {
    host: true, 
    port: 3000, 
  },
  optimizeDeps: {
    include: ['react-icons'],
  },
});