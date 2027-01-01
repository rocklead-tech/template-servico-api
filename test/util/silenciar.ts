import { Logger } from '@nestjs/common';

/** Cala o Logger do Nest no teste (as mensagens de log não são o que se testa). Chame no beforeEach. */
export function silenciarLogs(): { log: jest.SpyInstance; warn: jest.SpyInstance; error: jest.SpyInstance } {
  return {
    log: jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined),
    warn: jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
    error: jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
  };
}
