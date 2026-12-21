import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';

const mobilePreview=process.env.VERCEL_ENV==='preview'||process.env.RUNCOACH_MOBILE_PREVIEW==='1';
export default defineConfig({
  plugins:[react()],
  server:{proxy:{'/api':'http://localhost:8787'}},
  // Explicitly exclude the demo entry from production builds.
  build:mobilePreview?{rollupOptions:{input:{main:resolve('index.html'),mobilePreview:resolve('mobile-preview.html')}}}:undefined
});
