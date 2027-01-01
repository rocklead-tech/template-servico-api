import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

/**
 * Passa um corpo (ou query) pelo mesmo caminho do `ValidationPipe` global do `main.ts` (`transform: true`,
 * `whitelist: true`): converte para a classe do Request, aplicando os `@Transform`, e valida. Devolve a instância
 * convertida e os campos recusados (vazio = válido).
 *
 *   const { campos, request } = await validarRequest(ProdutoRequest, { codigo: 'A', nome: 'x', preco: 1 });
 *   expect(campos).toEqual(['nome']);
 */
export async function validarRequest<T extends object>(
  classe: ClassConstructor<T>,
  corpo: object,
): Promise<{ request: T; campos: string[] }> {
  const request = plainToInstance(classe, corpo);
  const erros = await validate(request, { whitelist: true });
  return { request, campos: erros.map((e) => e.property) };
}
