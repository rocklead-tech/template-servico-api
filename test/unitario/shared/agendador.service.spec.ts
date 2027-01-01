import { AgendadorService } from '@shared/business/service/agendador.service';
import { definirPendentesParaTeste } from '@shared/database/estado-banco';
import { mockDe } from '../../util/mock';
import { silenciarLogs } from '../../util/silenciar';

describe('AgendadorService', () => {
  let logs: ReturnType<typeof silenciarLogs>;
  beforeEach(() => (logs = silenciarLogs()));
  afterEach(() => {
    jest.useRealTimers();
    definirPendentesParaTeste([]);
  });

  it('liga as rotinas de todos os módulos na subida e para tudo ao desligar', async () => {
    jest.useFakeTimers();
    const agendador = new AgendadorService();
    const a = jest.fn().mockResolvedValue(1);
    const b = jest.fn().mockResolvedValue(1);
    agendador.registrar('modulo.x', 1000, a);
    agendador.registrar('modulo.y', 5000, b);
    await jest.advanceTimersByTimeAsync(5000);
    expect(a).not.toHaveBeenCalled(); // antes da subida não roda
    agendador.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(5000);
    expect(a).toHaveBeenCalledTimes(5);
    expect(b).toHaveBeenCalledTimes(1);
    expect(agendador.situacao()).toEqual([
      expect.objectContaining({ nome: 'modulo.x', intervaloMs: 1000, rodando: false, ultimaExecucao: expect.any(Date), ultimoErro: null }),
      expect.objectContaining({ nome: 'modulo.y', intervaloMs: 5000 }),
    ]);
    agendador.onModuleDestroy();
    a.mockClear();
    await jest.advanceTimersByTimeAsync(5000);
    expect(a).not.toHaveBeenCalled();
  });

  it('rotina registrada depois da subida já é agendada; nome repetido lança', async () => {
    jest.useFakeTimers();
    const agendador = new AgendadorService();
    agendador.onApplicationBootstrap();
    const c = jest.fn().mockResolvedValue(1);
    agendador.registrar('x.c', 100, c);
    await jest.advanceTimersByTimeAsync(100);
    expect(c).toHaveBeenCalledTimes(1);
    expect(() => agendador.registrar('x.c', 100, c)).toThrow('duas vezes');
    agendador.onModuleDestroy();
  });

  it('banco sem as tabelas: não agenda nada (aviso no log)', async () => {
    jest.useFakeTimers();
    definirPendentesParaTeste(['1798000000000-schema']);
    const agendador = new AgendadorService();
    const a = jest.fn().mockResolvedValue(1);
    agendador.registrar('modulo.x', 100, a);
    agendador.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(500);
    expect(a).not.toHaveBeenCalled();
    expect(logs.warn).toHaveBeenCalled();
  });

  it('executar: não roda duas vezes ao mesmo tempo e registra a falha sem lançar (uma rotina não derruba a outra)', async () => {
    const agendador = new AgendadorService();
    let soltar!: () => void;
    const lenta = jest.fn(() => new Promise<void>((r) => (soltar = r)));
    agendador.registrar('x', 1000, lenta);
    const primeira = agendador.executar('x', lenta);
    await agendador.executar('x', lenta);
    expect(lenta).toHaveBeenCalledTimes(1);
    expect(agendador.situacao()[0].rodando).toBe(true);
    soltar();
    await primeira;
    const terceira = agendador.executar('x', lenta);
    expect(lenta).toHaveBeenCalledTimes(2);
    soltar();
    await terceira;

    agendador.registrar('y', 1000, async () => Promise.reject(new Error('caiu')));
    await expect(agendador.executar('y', async () => Promise.reject(new Error('caiu')))).resolves.toBeUndefined();
    expect(logs.error).toHaveBeenCalledWith(expect.stringContaining('caiu'));
    expect(agendador.situacao().find((s) => s.nome === 'y')).toMatchObject({ ultimoErro: 'caiu' });
    expect(agendador.situacao().find((s) => s.nome === 'x')).toMatchObject({ ultimoErro: null });
  });
});
