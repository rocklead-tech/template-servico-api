import { ListarProdutosRequest } from '@modules/produto/controller/request/listar-produtos.request';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { validarRequest } from '../../util/validacao';

/** A query chega sempre como texto: os números vêm como '2', não 2. */
const validar = (query: Record<string, unknown>) => validarRequest(ListarProdutosRequest, query);

describe('ListarProdutosRequest (query do GET /api/produtos)', () => {
  it('query vazia: página 1 e limite 10 (padrões do contrato), sem filtros', async () => {
    const { request, campos } = await validar({});

    expect(campos).toEqual([]);
    expect(request).toMatchObject({ pagina: 1, limite: 10 });
    expect(request.busca).toBeUndefined();
    expect(request.situacao).toBeUndefined();
  });

  it('todos os filtros válidos: a página e o limite viram número e a busca chega aparada', async () => {
    const { request, campos } = await validar({ busca: '  caneca  ', situacao: 'INATIVO', pagina: '3', limite: '25' });

    expect(campos).toEqual([]);
    expect(request).toMatchObject({ busca: 'caneca', situacao: SituacaoProduto.INATIVO, pagina: 3, limite: 25 });
  });

  describe('busca: opcional, até 120 caracteres', () => {
    it('com 120 caracteres é aceita', async () => {
      await expect(validar({ busca: 'a'.repeat(120) })).resolves.toMatchObject({ campos: [] });
    });

    it('com 121 caracteres é recusada', async () => {
      await expect(validar({ busca: 'a'.repeat(121) })).resolves.toMatchObject({ campos: ['busca'] });
    });
  });

  describe('situacao: opcional, ATIVO ou INATIVO', () => {
    it.each([['ATIVO'], ['INATIVO']])('%p é aceita', async (situacao) => {
      await expect(validar({ situacao })).resolves.toMatchObject({ campos: [] });
    });

    it.each([['TODOS'], ['ativo']])('%p é recusada', async (situacao) => {
      await expect(validar({ situacao })).resolves.toMatchObject({ campos: ['situacao'] });
    });
  });

  describe('pagina: inteiro de 1 a 1000000', () => {
    it.each([['1'], [' 2 '], ['1000000']])('%p é aceita', async (pagina) => {
      await expect(validar({ pagina })).resolves.toMatchObject({ campos: [] });
    });

    it.each([
      ['texto', 'abc'],
      ['decimal', '1.5'],
      ['zero', '0'],
      ['negativa', '-1'],
      ['acima do máximo', '1000001'],
    ])('%s é recusada', async (_caso, pagina) => {
      await expect(validar({ pagina })).resolves.toMatchObject({ campos: ['pagina'] });
    });
  });

  describe('limite: inteiro de 1 a 100', () => {
    it.each([['1'], ['100']])('%p é aceito', async (limite) => {
      await expect(validar({ limite })).resolves.toMatchObject({ campos: [] });
    });

    it.each([
      ['texto', 'dez'],
      ['zero', '0'],
      ['acima do máximo', '101'],
    ])('%s é recusado', async (_caso, limite) => {
      await expect(validar({ limite })).resolves.toMatchObject({ campos: ['limite'] });
    });
  });
});
