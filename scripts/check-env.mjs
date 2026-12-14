// Impide levantar servicios locales con un .env ausente o con valores de ejemplo CAMBIAR.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));

if (!existsSync(envFile)) {
  console.error('No existe .env. Créelo con secretos aleatorios: pnpm setup:env');
  process.exit(1);
}

const placeholders = readFileSync(envFile, 'utf8')
  .split('\n')
  .filter((line) => /^[A-Z0-9_]+=CAMBIAR$/.test(line.trim()))
  .map((line) => line.split('=')[0]);

if (placeholders.length > 0) {
  console.error(`.env todavía tiene valores de ejemplo en: ${placeholders.join(', ')}`);
  console.error('Bórrelo y ejecute "pnpm setup:env" para generar secretos aleatorios.');
  process.exit(1);
}
