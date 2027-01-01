import { MSG_URL, registrarParametros, URL } from '@shared/utils/parametros';

/**
 * O catálogo é um registro: o núcleo só tem o endereço deste serviço, então os testes das regras genéricas (escopo,
 * precedência, tipos e validação) registram aqui parâmetros de teste, um de cada tipo e escopo. Importe este arquivo
 * no teste que precisa do catálogo.
 */
registrarParametros(
  [{ id: 'teste', titulo: 'Parâmetros de teste', descricao: 'Só existem nos testes.', ordem: 10 }],
  [
    { chave: 'TESTE_AMBOS', grupo: 'teste', escopo: 'ambos', rotulo: 'Inteiro (ambos)', descricao: 'x', tipo: 'inteiro', padrao: '168', min: 1 },
    { chave: 'TESTE_GLOBAL', grupo: 'teste', escopo: 'global', rotulo: 'Inteiro global', descricao: 'x', tipo: 'inteiro', padrao: '7', min: 1 },
    { chave: 'TESTE_CARENCIA', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Inteiro com limites', descricao: 'x', tipo: 'inteiro', padrao: '3', min: 0, max: 30 },
    { chave: 'TESTE_SEGREDO', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Segredo', descricao: 'x', tipo: 'segredo' },
    {
      chave: 'TESTE_OPCOES', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Opções', descricao: 'x', tipo: 'opcoes',
      opcoes: [{ valor: 'pagador', rotulo: 'Pagador' }, { valor: 'recebedor', rotulo: 'Recebedor' }],
    },
    { chave: 'TESTE_TAXA', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Texto com formato', descricao: 'x', tipo: 'texto', formato: /^\d+([.,]\d+)?%?$/ },
    { chave: 'TESTE_URL', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Endereço', descricao: 'x', tipo: 'texto', formato: URL, mensagemFormato: MSG_URL },
    { chave: 'TESTE_ROTULO', grupo: 'teste', escopo: 'aplicativo', rotulo: 'Texto livre', descricao: 'x', tipo: 'texto' },
  ],
);
