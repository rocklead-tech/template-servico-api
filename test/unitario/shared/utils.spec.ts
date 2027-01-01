// O catálogo é um registro: os parâmetros de teste entram ao importar o arquivo abaixo.
import '../../util/catalogo';
import { gerarChave, hashChave, mesmoHash, prefixoChave } from '@shared/utils/chave-integracao';
import { criarRetorno, criarRetornoLista, criarRetornoVazio } from '@shared/utils/retorno';
import {
  aceitaEscopo, CATALOGO_PARAMETROS, DefinicaoParametro, GRUPOS_PARAMETROS, mascararSegredo, normalizarValor,
  PARAMETROS_POR_CHAVE, registrarParametros, validarParametro,
} from '@shared/utils/parametros';
import { APLICATIVOS_DO_AMBIENTE, variavelDaChave } from '@shared/utils/aplicativos-do-ambiente';
import { dataParaInstanteUtc, ehDataCalendario, FUSO_PAINEL, hojeNoFuso, somarDiasAData } from '@shared/utils/data';

describe('chave de integração', () => {
  it('gera "tpl_" + 32 caracteres, diferentes a cada vez', () => {
    const a = gerarChave();
    expect(a).toMatch(/^tpl_[A-Za-z0-9_-]{32}$/);
    expect(gerarChave()).not.toBe(a);
  });

  it('hash SHA-256 em hex e prefixo de 8 caracteres', () => {
    expect(hashChave('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(prefixoChave('tpl_AbCdEfGh')).toBe('tpl_AbCd');
  });

  it('mesmoHash: igual, diferente, vazio e tamanhos diferentes', () => {
    const h = hashChave('x');
    expect(mesmoHash(h, hashChave('x'))).toBe(true);
    expect(mesmoHash(h, hashChave('y'))).toBe(false);
    expect(mesmoHash(null, h)).toBe(false);
    expect(mesmoHash(h, 'abc')).toBe(false);
  });
});

describe('aplicativos do ambiente', () => {
  it('só o Template, com a variável dele', () => {
    expect(APLICATIVOS_DO_AMBIENTE.map((a) => a.variavel)).toEqual(['CHAVE_APLICATIVO_TEMPLATE']);
    expect(variavelDaChave('7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930')).toBe('CHAVE_APLICATIVO_TEMPLATE');
    expect(variavelDaChave('outro')).toBeNull();
  });
});

describe('retorno', () => {
  it('envelopa um item, uma lista, a lista paginada e o vazio', () => {
    expect(criarRetorno({ a: 1 }, 'ok')).toEqual({ dados: [{ a: 1 }], paginacao: {}, mensagem: 'ok' });
    expect(criarRetorno([1, 2])).toEqual({ dados: [1, 2], paginacao: {}, mensagem: '' });
    const pag = { pagina: 1, limite: 10, total: 1, totalPaginas: 1 };
    expect(criarRetorno([1], '', pag).paginacao).toBe(pag);
    expect(criarRetornoLista([1], 21, 2, 10, 'x')).toEqual({ dados: [1], paginacao: { pagina: 2, limite: 10, total: 21, totalPaginas: 3 }, mensagem: 'x' });
    expect(criarRetornoLista([], 0, 1, 10)).toMatchObject({ mensagem: '', paginacao: { totalPaginas: 0 } });
    expect(criarRetornoVazio('nada')).toEqual({ dados: [], paginacao: {}, mensagem: 'nada' });
    expect(criarRetornoVazio()).toEqual({ dados: [], paginacao: {}, mensagem: '' });
  });
});

describe('datas de calendário', () => {
  it('ehDataCalendario: só data que existe', () => {
    expect(ehDataCalendario('2026-12-20')).toBe(true);
    expect(ehDataCalendario('2028-02-29')).toBe(true);
    expect(ehDataCalendario('2026-02-30')).toBe(false);
    expect(ehDataCalendario('2026-13-01')).toBe(false);
    expect(ehDataCalendario('20/12/2026')).toBe(false);
    expect(ehDataCalendario(20261220)).toBe(false);
    expect(ehDataCalendario(null)).toBe(false);
  });

  it('dataParaInstanteUtc: meia-noite UTC, ou null', () => {
    expect(dataParaInstanteUtc('2026-12-20')?.toISOString()).toBe('2026-12-20T00:00:00.000Z');
    expect(dataParaInstanteUtc('2026-02-31')).toBeNull();
  });

  it('somarDiasAData: soma, subtrai, vira mês e ano; data inválida volta como veio', () => {
    expect(somarDiasAData('2026-12-20', 1)).toBe('2026-12-21');
    expect(somarDiasAData('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDiasAData('2026-12-20', -29)).toBe('2026-11-21');
    expect(somarDiasAData('lixo', 5)).toBe('lixo');
  });

  it('hojeNoFuso: o dia no fuso de Brasília, não o do UTC (02:00 UTC ainda é o dia anterior aqui)', () => {
    const agora = new Date('2026-12-21T02:00:00.000Z');
    expect(FUSO_PAINEL).toBe('America/Sao_Paulo');
    expect(hojeNoFuso(undefined, agora)).toBe('2026-12-20');
    expect(hojeNoFuso('UTC', agora)).toBe('2026-12-21');
    expect(hojeNoFuso(undefined, new Date('2026-12-21T03:00:00.000Z'))).toBe('2026-12-21');
  });

  it('hojeNoFuso sem a data: devolve uma data de calendário', () => {
    expect(ehDataCalendario(hojeNoFuso())).toBe(true);
  });
});

describe('catálogo de parâmetros', () => {
  const def = (chave: string) => PARAMETROS_POR_CHAVE.get(chave)!;

  it('toda chave é única, tem um grupo que existe e o padrão no formato', () => {
    const grupos = new Set(GRUPOS_PARAMETROS.map((g) => g.id));
    expect(PARAMETROS_POR_CHAVE.size).toBe(CATALOGO_PARAMETROS.length);
    for (const p of CATALOGO_PARAMETROS) {
      expect(grupos.has(p.grupo)).toBe(true);
      if (p.padrao) expect(validarParametro(p, p.padrao)).toEqual({ valor: p.padrao });
    }
  });

  it('registro: núcleo + testes, grupos na ordem da tela; chave ou grupo repetido e grupo que não existe lançam', () => {
    expect(GRUPOS_PARAMETROS.map((g) => g.id)).toEqual(['teste', 'servicos']);
    expect(def('TESTE_URL').grupo).toBe('teste');
    expect(def('API_PUBLIC_URL').grupo).toBe('servicos');
    expect(() => registrarParametros([{ id: 'teste', titulo: 'x', descricao: 'x', ordem: 1 }], [])).toThrow('repetido');
    expect(() => registrarParametros([], [{ ...def('TESTE_URL') }])).toThrow('duas vezes');
    expect(() => registrarParametros([], [{ ...def('TESTE_URL'), chave: 'NOVA_X', grupo: 'nao-existe' }])).toThrow('não existe');
  });

  it('escopo: global, aplicativo e ambos', () => {
    expect(aceitaEscopo(def('TESTE_GLOBAL'), null)).toBe(true);
    expect(aceitaEscopo(def('TESTE_GLOBAL'), 1)).toBe(false);
    expect(aceitaEscopo(def('TESTE_SEGREDO'), null)).toBe(false);
    expect(aceitaEscopo(def('TESTE_SEGREDO'), 1)).toBe(true);
    expect(aceitaEscopo(def('TESTE_AMBOS'), null)).toBe(true);
    expect(aceitaEscopo(def('TESTE_AMBOS'), 1)).toBe(true);
  });

  it.each([[null], [undefined], [''], ['   '], ['undefined'], ['NULL'], [' null ']])('normalizarValor(%p) = null', (v) => {
    expect(normalizarValor(v)).toBeNull();
  });

  it('normalizarValor faz trim e converte para texto', () => {
    expect(normalizarValor('  a b ')).toBe('a b');
    expect(normalizarValor(10)).toBe('10');
  });

  it('inteiro: formato, mínimo e máximo', () => {
    const d = def('TESTE_CARENCIA');
    expect(validarParametro(d, ' 07 ')).toEqual({ valor: '7' });
    expect(validarParametro(d, '1.5')).toEqual({ erro: `${d.rotulo}: use um número inteiro.` });
    expect(validarParametro(d, '-1')).toEqual({ erro: `${d.rotulo}: o mínimo é 0.` });
    expect(validarParametro(d, '31')).toEqual({ erro: `${d.rotulo}: o máximo é 30.` });
    const semLimite: DefinicaoParametro = { ...d, min: undefined, max: undefined };
    expect(validarParametro(semLimite, '-3')).toEqual({ valor: '-3' });
  });

  it('opções: só as da lista', () => {
    const d = def('TESTE_OPCOES');
    expect(validarParametro(d, 'recebedor')).toEqual({ valor: 'recebedor' });
    expect(validarParametro(d, 'ninguem')).toEqual({ erro: `${d.rotulo}: escolha uma das opções da lista.` });
    expect(validarParametro({ ...d, opcoes: undefined }, 'pagador')).toHaveProperty('erro');
  });

  it('segredo: sem espaços, sem a máscara e até 2000 caracteres', () => {
    const d = def('TESTE_SEGREDO');
    expect(validarParametro(d, ' APP_USR-1 ')).toEqual({ valor: 'APP_USR-1' });
    expect(validarParametro(d, 'APP USR')).toHaveProperty('erro', `${d.rotulo}: não pode ter espaços no meio.`);
    expect(validarParametro(d, '••••1234')).toHaveProperty('erro', `${d.rotulo}: digite o valor novo (não a máscara).`);
    expect(validarParametro(d, 'x'.repeat(2001))).toHaveProperty('erro', `${d.rotulo}: valor longo demais.`);
  });

  it('texto: tamanho e formato (com e sem mensagem própria)', () => {
    const taxa = def('TESTE_TAXA');
    expect(validarParametro(taxa, '1,50')).toEqual({ valor: '1,50' });
    expect(validarParametro(taxa, 'muito')).toHaveProperty('erro');
    const url = def('TESTE_URL');
    expect(validarParametro(url, 'https://x.com/a')).toEqual({ valor: 'https://x.com/a' });
    expect(validarParametro(url, 'x.com')).toEqual({ erro: `${url.rotulo}: ${url.mensagemFormato}` });
    expect(validarParametro({ ...url, mensagemFormato: undefined }, 'x.com')).toEqual({ erro: `${url.rotulo}: formato inválido.` });
    expect(validarParametro(def('TESTE_ROTULO'), 'x'.repeat(501))).toEqual({ erro: `${def('TESTE_ROTULO').rotulo}: use no máximo 500 caracteres.` });
    expect(validarParametro(def('TESTE_ROTULO'), '')).toEqual({ valor: null });
  });

  it('máscara do segredo: só o final, e nada para valor curto ou vazio', () => {
    expect(mascararSegredo('APP_USR-abcd1234')).toBe('••••••••1234');
    expect(mascararSegredo('curto')).toBe('••••••••');
    expect(mascararSegredo(null)).toBeNull();
  });
});
