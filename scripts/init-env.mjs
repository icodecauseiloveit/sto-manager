// Crea .env a partir de .env.example y reemplaza cada CAMBIAR por un secreto aleatorio
// de 32 bytes (docs/PLANIFICACION.md §10.3). Nunca imprime los valores generados.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const example = `${root}.env.example`;
const target = `${root}.env`;

let replaced = 0;
const content = readFileSync(example, 'utf8').replace(/^([A-Z0-9_]+)=CAMBIAR$/gm, (_line, key) => {
  replaced += 1;
  return `${key}=${randomBytes(32).toString('base64')}`;
});

// "wx" crea el archivo solo si no existe, en una sola operación: nunca sobrescribe un .env.
try {
  writeFileSync(target, content, { mode: 0o600, flag: 'wx' });
} catch (error) {
  if (error?.code !== 'EEXIST') throw error;
  console.error('Ya existe .env y no se sobrescribe.');
  console.error(
    'Si quiere regenerarlo, bórrelo a mano; recuerde que las contraseñas de la base local cambiarían',
  );
  console.error('y tendría que recrear el volumen de Docker ("pnpm db:down" y borrar el volumen).');
  process.exit(1);
}
console.log(`Se creó .env con ${replaced} secretos aleatorios (permisos 600).`);
console.log('No lo comparta ni lo suba al repositorio: .gitignore ya lo excluye.');
