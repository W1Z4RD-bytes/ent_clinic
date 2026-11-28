import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // During development, /api calls are forwarded to the Express server
    proxy: { '/api': 'http://localhost:5000' },
  },
});
