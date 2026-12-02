// ESLint 9 (configuração "flat"), no mesmo formato que o Next 15 gera em projetos novos.
// Substitui o antigo .eslintrc.json (ESLint 8), com as mesmas regras e os mesmos arquivos ignorados.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const __dirname = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory: __dirname });

const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'next-env.d.ts',
      'apps/conviterocha/**',
      'public/espelho/**',
      'public/assets/js/**',
      'public/vendor/**',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
];

export default config;
