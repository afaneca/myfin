import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import version from 'vite-plugin-package-version';

// The deploy workflow sets VITE_BUILD_COMMIT so the deployed app reports exactly which
// commit it runs. Local builds and Docker images report only the package version.
const buildCommit = (process.env.VITE_BUILD_COMMIT ?? '').trim().slice(0, 7);
const buildDate = buildCommit ? new Date().toISOString().slice(0, 10) : '';

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(buildCommit),
    'import.meta.env.VITE_BUILD_DATE': JSON.stringify(buildDate),
  },
  optimizeDeps: {
    include: [
      '@emotion/react',
      '@emotion/styled',
      '@mui/material/Tooltip',
      '@mui/material/Grid',
    ],
  },
  plugins: [
    react({
      jsxImportSource: '@emotion/react',
      babel: {
        plugins: ['@emotion/babel-plugin'],
      },
    }),
    version(),
  ],
});
