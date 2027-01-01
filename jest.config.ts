import type { Config } from 'jest';

/**
 * Testes do servico-template (pasta test/, fora de src/), monólito modular (`.claude/rules/monolito-modular.md`).
 *
 * - Um "project" do Jest por módulo (`shared` e os de `src/modules`): `npm test` roda tudo; `npm run test:shared` e
 *   `test:<modulo>` rodam um só (`--selectProjects`). `test:modulo` roda o "o módulo sobe".
 * - test/unitario/<modulo>/*.spec.ts: regras dos services, converters, facades e utils, com repositories e adapters
 *   mockados (test/util/mock.ts).
 * - test/modulo/: "o módulo sobe" (o AppModule resolve a injeção de dependências de tudo, sem banco).
 * - Cobertura: services, converters, facades, parâmetros e utils do núcleo e de cada módulo. Ficam fora: repositories,
 *   adapters, controllers, DTOs, models, módulos, main, área interna e painel.
 * - REGRA: trava de 90% nas quatro medidas, **global e por módulo** (uma entrada por pasta de módulo; o `global` vale
 *   para o que não cai numa pasta listada: o shared). Módulo novo entra aqui e nasce com testes. Nunca baixe a trava
 *   nem tire arquivo da cobertura para passar. Abaixo disso `npm run test:cov` falha, e o build do Docker também.
 * - O relatório HTML (coverage/) vai na imagem e é servido em /cobertura/, atrás do login interno.
 */
const MAPA_ALIASES = {
  '^@modules/(.*)$': '<rootDir>/src/modules/$1',
  '^@shared/(.*)$': '<rootDir>/src/shared/$1',
};

const base = {
  rootDir: '.',
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: MAPA_ALIASES,
  transform: {
    // Entidades (model/ do shared e de cada módulo) com os metadados de decorator que o TypeORM usa.
    '/src/(shared|modules/[^/]+)/model/.+\\.ts$': '<rootDir>/test/transformador-entidades.js',
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/tsconfig.json' }],
  },
  testEnvironment: 'node',
  clearMocks: true,
  restoreMocks: true,
};

const projeto = (nome: string, pasta: string) => ({ ...base, displayName: nome, testMatch: [`<rootDir>/test/${pasta}/**/*.spec.ts`] });

const TRAVA = { statements: 90, branches: 90, functions: 90, lines: 90 };

const config: Config = {
  rootDir: '.',
  projects: [
    projeto('shared', 'unitario/shared'),
    projeto('produto', 'unitario/produto'), // exemplo do template
    // "O módulo sobe": o Nest precisa dos metadados de decorator em todo o código (injeção pelo construtor).
    {
      ...base,
      displayName: 'modulo',
      testMatch: ['<rootDir>/test/modulo/**/*.spec.ts'],
      transform: { '^.+\\.ts$': '<rootDir>/test/transformador-entidades.js' },
      // Fora da cobertura: com os metadados de decorator o mesmo arquivo ganha outros branches, e o relatório juntaria
      // os dois (um service bem testado pareceria sem teste). A cobertura vem só dos unitários.
      coveragePathIgnorePatterns: ['<rootDir>/src/'],
    },
  ],
  collectCoverageFrom: [
    'src/shared/business/service/**/*.service.ts',
    'src/shared/business/converter/**/*.ts',
    'src/shared/utils/**/*.ts',
    'src/modules/*/business/service/**/*.service.ts',
    'src/modules/*/business/converter/**/*.ts',
    'src/modules/*/utils/**/*.ts',
    'src/modules/*/*.parametros.ts',
    'src/modules/*/public/*.facade.ts',
    // Só lê o cabeçalho do proxy (sem regra).
    '!src/shared/utils/ip-request.ts',
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text-summary', 'html', 'json-summary'],
  coverageThreshold: {
    global: TRAVA,
    './src/modules/produto/': TRAVA, // exemplo do template
  },
};

export default config;
