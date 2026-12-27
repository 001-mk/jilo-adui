import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Shown in the admin panel's "About this project" panel.
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          // Only split libraries that never import each other: manual chunks with circular imports crash at startup
          // ("Cannot access … before initialization"). The UI kit's Radix primitives are left to Rollup.
          if (id.includes('/three/build/three.core.js')) return 'model-core'
          if (id.includes('/three/build/three.module.js')) return 'model-renderer'
          if (id.includes('recharts') || id.includes('d3-')) return 'charts'
          // The editor core is independent of the entry point that registers plugins.
          if (id.includes('/jodit/esm/langs/')) return 'editor-locales'
          if (id.includes('/jodit/esm/') && !id.includes('/plugins/') && !id.endsWith('/esm/index.js')) return 'editor-core'
          if (id.includes('jodit')) return 'editors'
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run)[\\/]/.test(id)) return 'react'
        },
      },
    },
  },
})
