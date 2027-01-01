// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Tipos de elemento que pertencem a um módulo de domínio (src/modules/<modulo>). */
const DO_MODULO = ['modulo-publico', 'modulo'];

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'dist/**', 'coverage/**', 'node_modules/**', 'jest.config.ts', 'test/transformador-entidades.js'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      "prettier/prettier": ["error", { endOfLine: "auto" }],
    },
  },

  // ---------------------------------------------------------------------------
  // Fronteiras do monólito modular (.claude/rules/monolito-modular.md). A área interna (src/interno) fica fora do shared
  // e dos módulos.
  // ---------------------------------------------------------------------------
  {
    files: ['src/**/*.ts', 'test/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: { project: 'tsconfig.json' },
        node: true,
      },
      'boundaries/include': ['src/**/*', 'test/**/*'],
      // A ordem importa: vale o primeiro que casar. Na v7 do plugin o padrão é uma PASTA (casa tudo dentro dela).
      'boundaries/elements': [
        { type: 'teste', pattern: 'test', partialMatch: false },
        { type: 'shared', pattern: 'src/shared', partialMatch: false },
        { type: 'interno', pattern: 'src/interno', partialMatch: false },
        { type: 'modulo-publico', pattern: 'src/modules/*/public', partialMatch: false, capture: ['modulo'] },
        { type: 'modulo', pattern: 'src/modules/*', partialMatch: false, capture: ['modulo'] },
        { type: 'app', pattern: 'src', partialMatch: false },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          message:
            'Fronteira do monólito modular: {{ from.element.types.[0] }} não pode importar {{ to.element.types.[0] }}. ' +
            'Entre módulos, use só a pasta public/ (Facade); o shared nunca importa módulo. Ver .claude/rules/monolito-modular.md, seção 3.',
          policies: [
            // Testes enxergam tudo (precisam instanciar o interior dos módulos).
            { from: { element: { type: 'teste' } }, allow: { to: { element: { types: ['teste', 'shared', 'interno', 'app', ...DO_MODULO] } } } },
            // shared: o próprio shared e a área interna (login do painel). Nunca um módulo.
            { from: { element: { type: 'shared' } }, allow: { to: { element: { types: ['shared', 'interno'] } } } },
            // Área interna: ela mesma e o shared (estado do banco).
            { from: { element: { type: 'interno' } }, allow: { to: { element: { types: ['interno', 'shared'] } } } },
            // app (main, app.module, app.controller): módulos só pela definição e pela public/.
            { from: { element: { type: 'app' } }, allow: { to: { element: { types: ['app', 'shared', 'interno', 'modulo-publico'] } } } },
            { from: { element: { type: 'app' } }, allow: { to: { element: { type: 'modulo', fileInternalPath: '*.module.ts' } } } },
            // Módulo: o próprio módulo inteiro + shared + a public/ de qualquer módulo.
            {
              from: { element: { types: DO_MODULO } },
              allow: { to: { element: { types: DO_MODULO, captured: { modulo: '{{ from.element.captured.modulo }}' } } } },
            },
            { from: { element: { types: DO_MODULO } }, allow: { to: { element: { types: ['shared', 'modulo-publico'] } } } },
            // A definição do módulo (<modulo>.module.ts) importa a definição de outro, para o imports: [...] do Nest (a
            // Facade só existe no contexto de quem a exporta). Só module → module: o resto passa pela public/.
            {
              from: { element: { type: 'modulo', fileInternalPath: '*.module.ts' } },
              allow: { to: { element: { type: 'modulo', fileInternalPath: '*.module.ts' } } },
            },
          ],
        },
      ],
    },
  },
);
