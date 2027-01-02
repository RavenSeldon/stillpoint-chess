import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    // TypeScript emits the individually testable core modules into dist/assets first.
    emptyOutDir: false,
    // Keep the offline cache tied to this build, even after incremental builds.
    manifest: true,
    target: "es2022",
  },
});
