import { BaseException } from './base.exception';

/** 503: o provedor está fora do ar ou recusou (o projeto mostra "indisponível agora"). */
export class ServicoIndisponivelException extends BaseException {
  constructor(mensagem: string, code = 'PROVEDOR_INDISPONIVEL') {
    super(mensagem, 503, code);
  }
}
