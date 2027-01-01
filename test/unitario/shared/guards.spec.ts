import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChaveIntegracaoGuard } from '@shared/guard/chave-integracao.guard';
import { LimiteIpGuard } from '@shared/guard/limite-ip.guard';
import { ipDoRequest } from '@shared/utils/ip-request';
import { AplicativoService } from '@shared/business/service/aplicativo.service';
import { mockDe } from '../../util/mock';

function contexto(request: Record<string, unknown>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => 'h', getClass: () => 'c' } as unknown as ExecutionContext;
}

describe('ChaveIntegracaoGuard', () => {
  function criar(publico: boolean) {
    const aplicativos = mockDe<AplicativoService>();
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(publico) } as unknown as Reflector;
    return { guard: new ChaveIntegracaoGuard(reflector, aplicativos as unknown as AplicativoService), aplicativos };
  }

  it('rota /api com chave: autentica e põe o aplicativo no request (o tenant)', async () => {
    const { guard, aplicativos } = criar(false);
    aplicativos.autenticar.mockResolvedValue({ id: 7 });
    const req: Record<string, unknown> = { url: '/api/exemplo', headers: { 'x-api-key': 'k' } };
    await expect(guard.canActivate(contexto(req))).resolves.toBe(true);
    expect(aplicativos.autenticar).toHaveBeenCalledWith('k');
    expect(req.aplicativo).toEqual({ id: 7 });
  });

  it('chave errada: o erro do service (401) sobe', async () => {
    const { guard, aplicativos } = criar(false);
    aplicativos.autenticar.mockRejectedValue(new Error('401'));
    await expect(guard.canActivate(contexto({ url: '/api/x', headers: {} }))).rejects.toThrow('401');
  });

  it('rota fora de /api (painel, health) e rota pública não pedem chave', async () => {
    const painel = criar(false);
    await expect(painel.guard.canActivate(contexto({ url: '/paginas/exemplo', headers: {} }))).resolves.toBe(true);
    expect(painel.aplicativos.autenticar).not.toHaveBeenCalled();
    const publica = criar(true);
    await expect(publica.guard.canActivate(contexto({ url: '/api', headers: {} }))).resolves.toBe(true);
    expect(publica.aplicativos.autenticar).not.toHaveBeenCalled();
  });
});

describe('IP do request e LimiteIpGuard', () => {
  const req = (headers: Record<string, string>, ip?: string) => ({ headers, ip }) as never;

  it('atrás do proxy: o último valor do X-Forwarded-For; sem ele, o ip da conexão; sem nada, null', () => {
    expect(ipDoRequest(req({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2 ,3.3.3.3' }))).toBe('3.3.3.3');
    expect(ipDoRequest(req({}, '9.9.9.9'))).toBe('9.9.9.9');
    expect(ipDoRequest(req({}))).toBeNull();
    expect(ipDoRequest(req({ 'x-forwarded-for': 'a'.repeat(100) }))).toHaveLength(60);
  });

  it('o rastreador do limite é o IP real (ou "desconhecido")', async () => {
    const guard = new LimiteIpGuard({} as never, {} as never, new Reflector());
    const tracker = (r: unknown) => (guard as unknown as { getTracker(r: unknown): Promise<string> }).getTracker(r);
    await expect(tracker({ headers: { 'x-forwarded-for': '1.1.1.1, 4.4.4.4' } })).resolves.toBe('4.4.4.4');
    await expect(tracker({ headers: {} })).resolves.toBe('desconhecido');
  });
});
