// @ts-check
// Só as fronteiras do monólito modular (o "teste da arquitetura"): roda no Dockerfile antes dos testes e barra a imagem.
// O lint geral (eslint.config.mjs, estilo e tipos) não barra o build.
import tseslint from 'typescript-eslint';
import geral from './eslint.config.mjs';

const fronteiras = geral.find((c) => c.plugins && 'boundaries' in c.plugins);
if (!fronteiras) throw new Error('Bloco das fronteiras não encontrado em eslint.config.mjs');

export default [
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  // Os eslint-disable do código são de regras do lint geral, que aqui não rodam.
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  // O plugin do typescript-eslint só para os comentários eslint-disable do código acharem as regras.
  { files: ['**/*.ts'], plugins: { '@typescript-eslint': tseslint.plugin }, languageOptions: { parser: tseslint.parser, sourceType: 'module' } },
  fronteiras,
];
