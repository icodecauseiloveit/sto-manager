// Valida que el mensaje de commit siga Conventional Commits (docs/PLANIFICACION.md §11.2).
// Ejemplos válidos: "feat(api): agrega la ruta de salud", "fix!: corrige la sesión".
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Uso: commit-msg.mjs <archivo-del-mensaje>');
  process.exit(1);
}

const header = readFileSync(file, 'utf8').split('\n')[0]?.trim() ?? '';
const TYPES = 'feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|security';
const pattern = new RegExp(`^(${TYPES})(\\([a-z0-9-]+\\))?!?: \\S.{0,99}$`);
const exempt = /^(Merge |Revert "|fixup! |squash! )/;

if (!exempt.test(header) && !pattern.test(header)) {
  console.error(`Mensaje de commit no válido: "${header}"`);
  console.error(
    `Use "tipo(ámbito opcional): descripción", con tipo en: ${TYPES.replaceAll('|', ', ')}.`,
  );
  process.exit(1);
}
