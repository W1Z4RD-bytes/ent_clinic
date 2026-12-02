import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Preview build: relative paths and its own folder
  ...(mode === 'demo' && { base: './', build: { outDir: 'dist-demo', assetsInlineLimit: 100000 } }),
  // Staff preview: the staff side on sample data, in its own folder
  ...(mode === 'staff-demo' && { base: './', build: { outDir: 'dist-staff-demo', assetsInlineLimit: 100000 } }),
  server: {
    // During development, /api calls are forwarded to the Express server
    proxy: { '/api': 'http://localhost:5000' },
  },
}));
