import { Injectable } from '@nestjs/common';
import { ProdutoService } from '../business/service/produto.service';
import { ProdutoDto } from './dtos/produto.dto';

/**
 * ÚNICA porta do módulo `produto` para os outros módulos (o `@Module` exporta só esta classe). Precisa de outra coisa
 * do módulo? Crie um método aqui, com DTO e teste; nunca exporte o service ou o repository.
 *
 * EXEMPLO do template: nenhum módulo de verdade pode depender dela, porque o `produto` é apagado no projeto novo.
 */
@Injectable()
export class ProdutoFacade {
  constructor(private readonly produtos: ProdutoService) {}

  /** `null` quando não existe, foi excluído ou é de outro aplicativo. */
  buscar(aplicativoId: number, id: number): Promise<ProdutoDto | null> {
    return this.produtos.buscarDto(aplicativoId, id);
  }

  /** Em lote (para listas). Os ids que não existem ficam de fora. */
  buscarVarios(aplicativoId: number, ids: number[]): Promise<ProdutoDto[]> {
    return this.produtos.buscarVariosDto(aplicativoId, ids);
  }
}
