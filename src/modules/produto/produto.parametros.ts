import { registrarParametros } from '@shared/utils/parametros';

/**
 * EXEMPLO do template: modelo de `<modulo>.parametros.ts`. Apague junto com o módulo `produto` no projeto novo.
 * Parâmetros do módulo no painel `/paginas/parametros` (global e por aplicativo).
 */
registrarParametros(
  [{ id: 'produto', titulo: 'Produtos', ordem: 100, descricao: 'Regras do cadastro de produtos (exemplo do template).' }],
  [
    {
      chave: 'PRODUTO_LIMITE_POR_APLICATIVO',
      grupo: 'produto',
      escopo: 'ambos',
      tipo: 'inteiro',
      padrao: '0',
      min: 0,
      max: 1000000,
      rotulo: 'Limite de produtos por aplicativo',
      unidade: 'produtos',
      descricao: 'Máximo de produtos (não excluídos) que um aplicativo pode cadastrar. 0 = sem limite.',
    },
  ],
);
