import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import nudge from '@nudge/source/vite';

export default defineConfig({
  plugins: [nudge(), react()],
  server: { port: 5184, strictPort: true },
});
