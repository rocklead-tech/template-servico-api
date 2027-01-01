import { Logger } from '@nestjs/common';
import { definirPendentesParaTeste } from '@shared/database/estado-banco';
// O catálogo é um registro: os parâmetros de teste entram ao importar o arquivo abaixo.
import '../../util/catalogo';
import { VariaveisAmbienteService } from '@shared/business/service/variaveis-ambiente.service';
import { ParametroTemplateRepository } from '@shared/business/repository/parametro-template.repository';
import { ParametroTemplate } from '@shared/model/parametro-template';
import { erro, mockDe } from '../../util/mock';
import { silenciarLogs } from '../../util/silenciar';

const linha = (aplicativoId: number | null, chave: string, valor: string | null) => ({ aplicativoId, chave, valor }) as ParametroTemplate;

function criar(linhas: ParametroTemplate[] = [], ambiente: Record<string, unknown> = {}) {
  const repo = mockDe<ParametroTemplateRepository>();
  repo.listarTodos.mockResolvedValue(linhas);
  const config = { get: jest.fn((c: string) => ambiente[c]) };
  const transacao = { executar: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn('tx')) };
  const service = new VariaveisAmbienteService(repo as unknown as ParametroTemplateRepository, config as never, transacao as never);
  return { service, repo, config, transacao };
}

describe('VariaveisAmbienteService', () => {
  let logs: ReturnType<typeof silenciarLogs>;
  beforeEach(() => (logs = silenciarLogs()));

  describe('precedência: aplicativo → global → ambiente → padrão', () => {
    it('o do aplicativo vence o global, e o global vale para quem não tem o próprio', async () => {
      const { service } = criar([linha(1, 'TESTE_AMBOS', '24'), linha(null, 'TESTE_AMBOS', '48')]);
      await service.onModuleInit();
      expect(service.get('TESTE_AMBOS', 1)).toBe('24');
      expect(service.get('TESTE_AMBOS', 2)).toBe('48');
      expect(service.get('TESTE_AMBOS')).toBe('48');
    });

    it('sem banco: ambiente (com trim), e depois o padrão do catálogo', async () => {
      const { service } = criar([], { TESTE_GLOBAL: ' 9 ' });
      await service.onModuleInit();
      expect(service.inteiro('TESTE_GLOBAL', 1)).toBe(9);
      expect(service.inteiro('TESTE_CARENCIA', 1)).toBe(3);
      expect(service.get('TESTE_SEGREDO', 1)).toBeNull();
    });

    it('escopo global: o valor do aplicativo é ignorado; escopo aplicativo: nem global nem ambiente', async () => {
      const { service } = criar(
        [linha(1, 'TESTE_GLOBAL', '30'), linha(null, 'TESTE_GLOBAL', '9'), linha(null, 'TESTE_SEGREDO', 'global')],
        { TESTE_SEGREDO: 'do-ambiente' },
      );
      await service.onModuleInit();
      expect(service.get('TESTE_GLOBAL', 1)).toBe('9');
      expect(service.get('TESTE_SEGREDO', 1)).toBeNull();
    });

    it('chave fora do catálogo: só o ambiente', async () => {
      const { service } = criar([linha(null, 'OUTRA', 'banco')], { OUTRA: ' amb ' });
      await service.onModuleInit();
      expect(service.get('OUTRA')).toBe('amb');
      expect(service.get('NAO_EXISTE')).toBeNull();
    });

    it('valor fora do formato (banco ou ambiente) é ignorado, com aviso uma vez só', async () => {
      const { service } = criar([linha(null, 'TESTE_GLOBAL', 'muitas'), linha(null, 'TESTE_GLOBAL', 'muitas')], { TESTE_AMBOS: 'abc' });
      await service.onModuleInit();
      expect(service.get('TESTE_GLOBAL')).toBe('7');
      expect(service.get('TESTE_AMBOS')).toBe('168');
      expect(service.get('TESTE_AMBOS')).toBe('168');
      expect(logs.warn).toHaveBeenCalledTimes(2);
    });

    it('vazio, "null" e "undefined" contam como sem valor', async () => {
      const { service } = criar([linha(1, 'TESTE_AMBOS', null)], { TESTE_AMBOS: 'undefined' });
      await service.onModuleInit();
      expect(service.get('TESTE_AMBOS', 1)).toBe('168');
    });
  });

  describe('cache', () => {
    it('falha ao ler o banco: mantém o que tinha e registra o erro', async () => {
      const { service, repo } = criar([linha(null, 'TESTE_GLOBAL', '9')]);
      await service.onModuleInit();
      repo.listarTodos.mockRejectedValueOnce(new Error('fora do ar'));
      await service.recarregar();
      expect(service.get('TESTE_GLOBAL')).toBe('9');
      expect(logs.error).toHaveBeenCalledWith(expect.stringContaining('fora do ar'));
    });

    it('recarregamentos ao mesmo tempo usam a mesma leitura', async () => {
      const { service, repo } = criar();
      await Promise.all([service.recarregar(), service.recarregar()]);
      expect(repo.listarTodos).toHaveBeenCalledTimes(1);
    });

    it('depois de 1 minuto, a leitura recarrega em segundo plano', async () => {
      const agora = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      const { service, repo } = criar();
      await service.onModuleInit();
      service.get('TESTE_GLOBAL');
      expect(repo.listarTodos).toHaveBeenCalledTimes(1);
      agora.mockReturnValue(1_000_000 + 61_000);
      service.get('TESTE_GLOBAL');
      expect(repo.listarTodos).toHaveBeenCalledTimes(2);
    });
  });

  describe('listar', () => {
    it('só as linhas do nível pedido, com a origem do valor', async () => {
      const { service } = criar([linha(1, 'TESTE_AMBOS', '24'), linha(null, 'TESTE_AMBOS', '48'), linha(2, 'TESTE_AMBOS', '72')]);
      const grupos = await service.listar(1);
      const validade = grupos.flatMap((g) => g.parametros).find((p) => p.chave === 'TESTE_AMBOS')!;
      expect(validade).toMatchObject({ valor: '24', origem: 'aplicativo' });
      const globais = await service.listar(null);
      expect(globais.flatMap((g) => g.parametros).find((p) => p.chave === 'TESTE_AMBOS')).toMatchObject({ valor: '48', origem: 'global' });
    });
  });

  describe('validar e salvar', () => {
    it('recusa chave desconhecida, fora do escopo, repetida e valor inválido, tudo junto', () => {
      const { service } = criar();
      let mensagem = '';
      try {
        service.validar(null, [
          { chave: 'NAO_EXISTE', valor: '1' },
          { chave: 'TESTE_SEGREDO', valor: 'x' },
          { chave: 'TESTE_GLOBAL', valor: '3' },
          { chave: 'TESTE_GLOBAL', valor: '4' },
          { chave: 'TESTE_AMBOS', valor: '0' },
        ]);
      } catch (e) {
        mensagem = (e as { response: { mensagem: string } }).response.mensagem;
      }
      expect(mensagem).toContain('Parâmetro desconhecido: NAO_EXISTE.');
      expect(mensagem).toContain('Parâmetro desconhecido: TESTE_SEGREDO.');
      expect(mensagem).toContain('Inteiro global: enviado mais de uma vez.');
      expect(mensagem).toContain('o mínimo é 1');
    });

    it('nada para salvar', () => {
      const { service } = criar();
      expect(() => service.validar(1, [])).toThrow(expect.objectContaining(erro('Nada para salvar', 422)));
    });

    it('valor vazio apaga (null) e o valor válido é normalizado', () => {
      const { service } = criar();
      const r = service.validar(1, [{ chave: 'TESTE_URL', valor: '  ' }, { chave: 'TESTE_CARENCIA', valor: ' 3 ' }]);
      expect([...r]).toEqual([['TESTE_URL', null], ['TESTE_CARENCIA', '3']]);
    });

    it('grava numa transação, com o autor, e devolve a lista do nível', async () => {
      const { service, repo, transacao } = criar();
      const grupos = await service.salvar(1, [{ chave: 'TESTE_CARENCIA', valor: '3' }], ' ana@x.com ');
      expect(transacao.executar).toHaveBeenCalled();
      expect(repo.salvar).toHaveBeenCalledWith(1, 'TESTE_CARENCIA', '3', 'ana@x.com', 'tx');
      expect(grupos.length).toBeGreaterThan(0);
      expect(logs.log).toHaveBeenCalledWith(expect.not.stringContaining('3,'));
    });

    it('autor vazio vira "desconhecido"; global aparece no log', async () => {
      const { service, repo } = criar();
      await service.salvar(null, [{ chave: 'TESTE_GLOBAL', valor: '30' }], '');
      expect(repo.salvar).toHaveBeenCalledWith(null, 'TESTE_GLOBAL', '30', 'desconhecido', 'tx');
      expect(logs.log).toHaveBeenCalledWith(expect.stringContaining('globais'));
    });

    it('com erro, nada é gravado', async () => {
      const { service, repo } = criar();
      await expect(service.salvar(1, [{ chave: 'TESTE_CARENCIA', valor: 'x' }], 'ana')).rejects.toMatchObject(erro('número inteiro', 422));
      expect(repo.salvar).not.toHaveBeenCalled();
    });
  });
});

describe('VariaveisAmbienteService com migration pendente (podeLerTabela)', () => {
  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));
  afterEach(() => {
    jest.restoreAllMocks();
    definirPendentesParaTeste([]);
  });

  it('pendente e a tabela de parâmetros existe: lê o banco e o valor do banco vale', async () => {
    definirPendentesParaTeste(['1800000000000-nova'], ['tb_parametros_template']);
    const { service, repo } = criar([linha(null, 'TESTE_GLOBAL', '5')], { TESTE_GLOBAL: '9' });
    await service.recarregar();
    expect(repo.listarTodos).toHaveBeenCalledTimes(1);
    expect(service.get('TESTE_GLOBAL')).toBe('5');
  });

  it('pendente e sem a tabela (banco novo): não chama o repository e vale o ambiente', async () => {
    definirPendentesParaTeste(['1795435200000-schema']);
    const { service, repo } = criar([linha(null, 'TESTE_GLOBAL', '5')], { TESTE_GLOBAL: '9' });
    await service.recarregar();
    expect(repo.listarTodos).not.toHaveBeenCalled();
    expect(service.get('TESTE_GLOBAL')).toBe('9');
  });
});
