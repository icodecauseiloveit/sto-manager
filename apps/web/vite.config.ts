import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Desarrollo con HTTPS real (docs/PLANIFICACION.md §12.1): sin él, las cookies __Host-
 * y las cabeceras de seguridad no se comportarían como en producción.
 * Los certificados los genera "pnpm certs" con mkcert y nunca se suben al repositorio.
 */
const CERT_DIR = fileURLToPath(new URL('../../infra/local/certs/', import.meta.url));
const CERT_FILE = `${CERT_DIR}sto.localhost.pem`;
const KEY_FILE = `${CERT_DIR}sto.localhost-key.pem`;

function devCertificate(): { cert: Buffer; key: Buffer } {
  if (!existsSync(CERT_FILE) || !existsSync(KEY_FILE)) {
    throw new Error(
      'Faltan los certificados locales en infra/local/certs. Ejecute "pnpm certs" (requiere mkcert; vea el README).',
    );
  }
  return { cert: readFileSync(CERT_FILE), key: readFileSync(KEY_FILE) };
}

export default defineConfig(({ command }) => {
  const isDevServer = command === 'serve' && process.env['VITEST'] === undefined;

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5443,
      strictPort: true,
      allowedHosts: ['sto.localhost'],
      ...(isDevServer ? { https: devCertificate() } : {}),
      proxy: {
        '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false, xfwd: true },
      },
    },
    build: {
      target: 'es2023',
      sourcemap: false,
      // Nada se incrusta como data: URI; la CSP solo permite fuentes y scripts del mismo origen.
      assetsInlineLimit: 0,
    },
  };
});
