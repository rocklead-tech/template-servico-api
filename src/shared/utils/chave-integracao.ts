import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Chave de integração dos aplicativos (cabeçalho X-Api-Key). Só o hash é guardado; a chave aparece uma vez, quando é
 * gerada no painel. Formato: "tpl_" + 32 caracteres aleatórios.
 */
export function gerarChave(): string {
  return `tpl_${randomBytes(24).toString('base64url')}`;
}

export function hashChave(chave: string): string {
  return createHash('sha256').update(chave).digest('hex');
}

export function prefixoChave(chave: string): string {
  return chave.slice(0, 8);
}

/** Comparação em tempo constante de dois hashes hex. */
export function mesmoHash(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
