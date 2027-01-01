import { ProdutoService } from '@modules/produto/business/service/produto.service';
import { ProdutoFacade } from '@modules/produto/public/produto.facade';
import { mockDe, testarRepasses } from '../../util/mock';
import { APLICATIVO_ID } from './fabricas';

/**
 * A Facade é a única porta do módulo: só repassa ao service, que já tem as regras testadas (ids inválidos, repetidos,
 * de outro aplicativo). Aqui confere que cada método chega ao método certo com os mesmos argumentos.
 */
testarRepasses(
  'ProdutoFacade',
  () => {
    const service = mockDe<ProdutoService>();
    return { service: new ProdutoFacade(service as unknown as ProdutoService), alvo: service };
  },
  [
    ['buscar', [APLICATIVO_ID, 7], 'buscarDto'],
    ['buscarVarios', [APLICATIVO_ID, [7, 8]], 'buscarVariosDto'],
  ],
);
