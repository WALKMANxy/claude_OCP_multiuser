import { builtinModules } from "node:module"
import { defineConfig } from "vite"

const nodeBuiltins = new Set([
  ...builtinModules,
  ...builtinModules.map((mod) => `node:${mod}`),
])

export default defineConfig({
  build: {
    target: "node20",
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    minify: false,
    lib: {
      entry: "src/cli.ts",
      formats: ["es"],
      fileName: () => "cli.mjs",
    },
    rollupOptions: {
      external: (id) => nodeBuiltins.has(id) || id.startsWith("node:"),
      output: {
        entryFileNames: "cli.mjs",
        format: "es",
      },
    },
  },
  ssr: {
    target: "node",
    noExternal: true,
  },
})
