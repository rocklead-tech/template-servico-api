/**
 * Projetos cuja chave de integração vem do **ambiente**. A variável daqui tem o **mesmo valor** da chave que o projeto
 * cliente usa:
 *
 * | Variável aqui | Igual a (no projeto cliente) |
 * |---|---|
 * | `CHAVE_APLICATIVO_TEMPLATE` | `SERVICO_TEMPLATE_API_KEY` do backend (BFF) |
 *
 * Na subida, a chave é gravada (só o hash) no aplicativo. Para trocar: mude nos dois ambientes e reinicie. Projetos que
 * não entram aqui têm a chave gerada no painel.
 */
export const APLICATIVOS_DO_AMBIENTE: { variavel: string; uuid: string; nome: string }[] = [
  { variavel: 'CHAVE_APLICATIVO_TEMPLATE', uuid: '7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930', nome: 'Template' },
];

export function variavelDaChave(uuid: string): string | null {
  return APLICATIVOS_DO_AMBIENTE.find((a) => a.uuid === uuid)?.variavel ?? null;
}
