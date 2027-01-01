/**
 * Mocks dos testes unitários: repositories, adapters e services de outros domínios viram objetos em que QUALQUER
 * método acessado é um `jest.fn()` (criado na hora). O teste só configura o que importa:
 *
 *   const repo = mockDe<ClienteRepository>();
 *   repo.buscarPorIdEEmpresa.mockResolvedValue(cliente);
 *   const service = new ClienteService(repo, empresaService, ...);
 */
export type Mockado<T> = { [K in keyof T]: T[K] extends (...args: any[]) => any ? jest.Mock : T[K] } & Record<string, any>;

export function mockDe<T = any>(base: Record<string, unknown> = {}): Mockado<T> {
  const alvo: Record<string | symbol, unknown> = { ...base };
  return new Proxy(alvo, {
    get(t, p) {
      // Não é uma Promise: `await mock` devolve o próprio objeto.
      if (p === 'then') return undefined;
      if (!(p in t)) t[p] = jest.fn();
      return t[p];
    },
  }) as Mockado<T>;
}

/**
 * Métodos que só repassam ao repository (ou a outro service): confere, numa tabela, que cada um chama o alvo com os
 * mesmos argumentos e devolve o que ele devolveu.
 *   [nomeNoService, argumentos, nomeNoAlvo?]  (sem o 3º, o nome é o mesmo)
 */
export function testarRepasses(titulo: string, criar: () => { service: any; alvo: Mockado<any> }, casos: [string, unknown[], string?][]) {
  describe(titulo, () => {
    // Sempre 3 colunas: com menos, o jest entenderia o último parâmetro como o callback `done`.
    it.each(casos.map(([m, a, t]) => [m, a, t ?? m] as [string, unknown[], string]))('%s repassa', async (metodo, args, metodoAlvo) => {
      const { service, alvo } = criar();
      const retorno = { repassado: metodo };
      alvo[metodoAlvo].mockResolvedValue(retorno);
      await expect(Promise.resolve(service[metodo](...args))).resolves.toBe(retorno);
      expect(alvo[metodoAlvo]).toHaveBeenCalledWith(...args);
    });
  });
}

/**
 * Exceção do projeto (BaseException → HttpException do Nest) com esta mensagem: a mensagem fica em `response.mensagem`.
 *   await expect(service.x()).rejects.toMatchObject(erro('já existe'));
 *   await expect(...).rejects.toMatchObject(erro('já usa', 422));
 */
export function erro(trecho: string, status?: number) {
  return {
    response: expect.objectContaining({ mensagem: expect.stringContaining(trecho) }),
    ...(status ? { status } : {}),
  };
}

/**
 * Exceção do projeto com este `code` (o que o consumidor usa para tratar o erro sem ler o texto) e este status.
 *   await expect(service.criar(...)).rejects.toMatchObject(erroComCodigo('PRODUTO_CODIGO_EM_USO', 409));
 */
export function erroComCodigo(code: string, status: number): { response: unknown; status: number } {
  const response: unknown = expect.objectContaining({ code, statusCode: status });
  return { response, status };
}
