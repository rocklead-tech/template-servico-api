import { ProdutoRequest } from '@modules/produto/controller/request/produto.request';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { validarRequest } from '../../util/validacao';

/** Corpo válido: cada teste muda só o campo da regra. */
const VALIDO = { codigo: 'CAN-001', nome: 'Caneca', preco: 39.9 };

const validar = (campos: Record<string, unknown>) => validarRequest(ProdutoRequest, { ...VALIDO, ...campos });

describe('ProdutoRequest (corpo do POST e do PUT)', () => {
  it('corpo mínimo válido (sem descrição nem situação) passa', async () => {
    await expect(validarRequest(ProdutoRequest, VALIDO)).resolves.toMatchObject({ campos: [] });
  });

  it('corpo completo válido passa', async () => {
    const { campos } = await validar({ descricao: 'De porcelana', situacao: SituacaoProduto.INATIVO });

    expect(campos).toEqual([]);
  });

  it('campo que não é do contrato é descartado (whitelist)', async () => {
    const { request, campos } = await validar({ aplicativoId: 99 });

    expect(campos).toEqual([]);
    expect(request).not.toHaveProperty('aplicativoId');
  });

  describe('codigo: 1 a 40 caracteres, só letras, números, ponto, traço e sublinhado', () => {
    it.each([['A'], ['a'.repeat(40)], ['can.001_a-b'], ['  CAN-001  ']])('%p é aceito', async (codigo) => {
      await expect(validar({ codigo })).resolves.toMatchObject({ campos: [] });
    });

    it('chega aparado ao service', async () => {
      await expect(validar({ codigo: '  CAN-001  ' })).resolves.toMatchObject({ request: { codigo: 'CAN-001' } });
    });

    it.each([
      ['vazio', ''],
      ['só espaços (vazio depois do trim)', '   '],
      ['com 41 caracteres', 'a'.repeat(41)],
      ['com espaço no meio', 'CAN 001'],
      ['com acento', 'CANEÇA'],
      ['com barra', 'CAN/001'],
      ['número em vez de texto', 123],
      ['ausente', undefined],
    ])('%s é recusado', async (_caso, codigo) => {
      await expect(validar({ codigo })).resolves.toMatchObject({ campos: ['codigo'] });
    });
  });

  describe('nome: 2 a 120 caracteres', () => {
    it.each([['Ca'], ['a'.repeat(120)]])('%p é aceito', async (nome) => {
      await expect(validar({ nome })).resolves.toMatchObject({ campos: [] });
    });

    it('chega aparado ao service', async () => {
      await expect(validar({ nome: '  Caneca  ' })).resolves.toMatchObject({ request: { nome: 'Caneca' } });
    });

    it.each([
      ['com 1 caractere', 'C'],
      ['com 1 caractere e espaços em volta', '  C  '],
      ['com 121 caracteres', 'a'.repeat(121)],
      ['ausente', undefined],
    ])('%s é recusado', async (_caso, nome) => {
      await expect(validar({ nome })).resolves.toMatchObject({ campos: ['nome'] });
    });
  });

  describe('descricao: opcional, texto de até 1000 caracteres', () => {
    it.each([
      ['com 1000 caracteres', 'a'.repeat(1000)],
      ['nula', null],
      ['ausente', undefined],
    ])('%s é aceita', async (_caso, descricao) => {
      await expect(validar({ descricao })).resolves.toMatchObject({ campos: [] });
    });

    it.each([
      ['vazia', ''],
      ['só com espaços', '   '],
    ])('%s vira null (campo em branco)', async (_caso, descricao) => {
      await expect(validar({ descricao })).resolves.toMatchObject({ campos: [], request: { descricao: null } });
    });

    it.each([
      ['com 1001 caracteres', 'a'.repeat(1001)],
      ['número em vez de texto', 10],
    ])('%s é recusada', async (_caso, descricao) => {
      await expect(validar({ descricao })).resolves.toMatchObject({ campos: ['descricao'] });
    });
  });

  describe('preco: número de 0 a 9999999999.99, com até 2 casas', () => {
    it.each([[0], [0.5], [39.9], [39.99], [100], [9_999_999_999.99]])('%p é aceito', async (preco) => {
      await expect(validar({ preco })).resolves.toMatchObject({ campos: [] });
    });

    it.each([
      ['texto (mesmo com número dentro)', '39.90'],
      ['negativo', -1],
      ['com 3 casas', 39.999],
      ['acima do máximo', 10_000_000_000],
      ['NaN', Number.NaN],
      ['nulo', null],
      ['ausente', undefined],
    ])('%s é recusado', async (_caso, preco) => {
      await expect(validar({ preco })).resolves.toMatchObject({ campos: ['preco'] });
    });
  });

  describe('situacao: opcional, ATIVO ou INATIVO', () => {
    it.each([[SituacaoProduto.ATIVO], [SituacaoProduto.INATIVO], [undefined]])('%p é aceita', async (situacao) => {
      await expect(validar({ situacao })).resolves.toMatchObject({ campos: [] });
    });

    it.each([['EXCLUIDO'], ['ativo'], ['']])('%p é recusada', async (situacao) => {
      await expect(validar({ situacao })).resolves.toMatchObject({ campos: ['situacao'] });
    });
  });
});
