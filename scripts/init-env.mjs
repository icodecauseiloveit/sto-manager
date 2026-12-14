// Crea .env a partir de .env.example y reemplaza cada CAMBIAR por un secreto aleatorio
// de 32 bytes (docs/PLANIFICACION.md §10.3). Nunca imprime los valores generados.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const example = `${root}.env.example`;
const target = `${root}.env`;

if (existsSync(target)) {
  console.error('Ya existe .env y no se sobrescribe.');
  console.error(
    'Si quiere regenerarlo, bórrelo a mano; recuerde que las contraseñas de la base local cambiarían',
  );
  console.error('y tendría que recrear el volumen de Docker ("pnpm db:down" y borrar el volumen).');
  process.exit(1);
}

let replaced = 0;
const content = readFileSync(example, 'utf8').replace(/^([A-Z0-9_]+)=CAMBIAR$/gm, (_line, key) => {
  replaced += 1;
  return `${key}=${randomBytes(32).toString('base64')}`;
});

// "wx": falla si el archivo apareció entre la verificación y la escritura.
writeFileSync(target, content, { mode: 0o600, flag: 'wx' });
console.log(`Se creó .env con ${replaced} secretos aleatorios (permisos 600).`);
console.log('No lo comparta ni lo suba al repositorio: .gitignore ya lo excluye.');
