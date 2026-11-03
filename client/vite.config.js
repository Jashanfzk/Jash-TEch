import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Forward API calls to the Express server while running `npm run dev` in client/
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
