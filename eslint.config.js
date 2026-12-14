// @ts-check
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/**', '**/coverage/**', '**/node_modules/**']),

  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  security.configs.recommended,

  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.node },
    },
    rules: {
      // Reglas de seguridad del plan (docs/PLANIFICACION.md §7.2 y §8.2).
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'pg',
              message: 'Use @sto/db: es la única puerta de entrada a la base de datos (§8.2).',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message:
            'Prohibido (§7.2): use el componente de texto enriquecido que sanea con DOMPurify.',
        },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Demasiados falsos positivos con índices tipados; la validación de entradas la hace Zod.
      'security/detect-object-injection': 'off',
      // Fastify y las dobles de prueba usan funciones async sin await de forma legítima.
      '@typescript-eslint/require-await': 'off',
    },
  },

  {
    // Pruebas, scripts y configuración de herramientas: rutas y patrones fijos, sin datos de usuarios.
    files: ['**/*.test.ts', 'scripts/**', '**/vite.config.ts'],
    rules: {
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-non-literal-regexp': 'off',
    },
  },

  {
    files: ['packages/db/**'],
    rules: { 'no-restricted-imports': 'off' },
  },

  {
    files: ['apps/web/src/**'],
    languageOptions: { globals: { ...globals.browser } },
    ...reactHooks.configs.flat['recommended-latest'],
  },

  {
    files: ['**/*.js', '**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
