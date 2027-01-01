import { SetMetadata } from '@nestjs/common';

export const IS_PUBLICO_KEY = 'isPublico';

/**
 * Marca um endpoint como público: não exige a chave de integração (ChaveIntegracaoGuard).
 * Use em health check e ping.
 */
export const Publico = () => SetMetadata(IS_PUBLICO_KEY, true);
