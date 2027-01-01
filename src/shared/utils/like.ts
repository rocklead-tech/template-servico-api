/** Escapa os curingas do LIKE/ILIKE (`%`, `_` e a própria `\`) para o texto digitado valer ao pé da letra. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, '\\$&');
}
