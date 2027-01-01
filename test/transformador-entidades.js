// Transpila as entidades do TypeORM (src/model) COM metadados de decorator, que o TypeORM usa para deduzir o tipo das
// colunas. O resto do código passa pelo ts-jest com os metadados desligados (test/tsconfig.json). Só transpila (sem
// checagem de tipos): entidade não tem regra e não entra na cobertura. Arquivo próprio porque o ts-jest compartilha a
// configuração entre instâncias e não aceita dois tsconfig no mesmo projeto.
const { createHash } = require('crypto');
const ts = require('typescript');

const OPCOES = {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true,
  esModuleInterop: true, allowSyntheticDefaultImports: true, inlineSourceMap: true, inlineSources: true,
};

module.exports = {
  process(codigo, arquivo) {
    return { code: ts.transpileModule(codigo, { fileName: arquivo, compilerOptions: OPCOES }).outputText };
  },
  getCacheKey(codigo, arquivo) {
    return createHash('sha256').update('entidades-v1').update(ts.version).update(arquivo).update(codigo).digest('hex');
  },
};
