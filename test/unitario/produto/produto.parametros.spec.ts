import '@modules/produto/produto.parametros';
import { aceitaEscopo, GRUPOS_PARAMETROS, PARAMETROS_POR_CHAVE, validarParametro } from '@shared/utils/parametros';

/** O módulo registra as próprias chaves no catálogo do shared ao ser importado (painel /paginas/parametros). */
describe('produto.parametros', () => {
  const limite = PARAMETROS_POR_CHAVE.get('PRODUTO_LIMITE_POR_APLICATIVO')!;

  it('registra o grupo "produto" e a chave PRODUTO_LIMITE_POR_APLICATIVO nele', () => {
    expect(GRUPOS_PARAMETROS.map((g) => g.id)).toContain('produto');
    expect(limite).toMatchObject({ grupo: 'produto', tipo: 'inteiro', padrao: '0' });
  });

  it('vale global e por aplicativo (escopo ambos)', () => {
    expect(aceitaEscopo(limite, null)).toBe(true);
    expect(aceitaEscopo(limite, 1)).toBe(true);
  });

  it.each([['0'], ['1'], ['1000000']])('aceita %p (0 = sem limite)', (valor) => {
    expect(validarParametro(limite, valor)).toEqual({ valor });
  });

  it.each([
    ['-1', 'o mínimo é 0.'],
    ['1000001', 'o máximo é 1000000.'],
    ['1.5', 'use um número inteiro.'],
  ])('recusa %p: "%s"', (valor, mensagem) => {
    expect(validarParametro(limite, valor)).toEqual({ erro: `${limite.rotulo}: ${mensagem}` });
  });
});
