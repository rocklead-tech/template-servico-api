import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { VariaveisAmbienteService } from '../business/service/variaveis-ambiente.service';
import { AplicativoAtual, UsuarioDoProjeto } from '../decorator/aplicativo-atual.decorator';
import { Aplicativo } from '../model/aplicativo';
import { SalvarParametrosRequest } from './request/salvar-parametros.request';
import { criarRetorno } from '../utils/retorno';

/**
 * Parâmetros do aplicativo dono da chave (os do núcleo e os de todos os módulos). Para a tela de cada projeto (pelo BFF
 * dele, que confere que é admin e manda quem alterou em X-Usuario-Email/X-Usuario-Sub). Os globais ficam só no painel.
 */
@ApiTags('núcleo · parâmetros')
@ApiHeader({ name: 'X-Api-Key', required: true, description: 'Chave de integração do aplicativo' })
@Controller('api')
export class ParametroController {
  constructor(
    private readonly variaveis: VariaveisAmbienteService,
  ) {}

  @Get('parametros')
  @ApiOperation({ summary: 'Parâmetros do aplicativo, com o valor que vale e a origem (segredos só mascarados)' })
  async parametros(@AplicativoAtual() app: Aplicativo) {
    return criarRetorno(await this.variaveis.listar(app.id));
  }

  @Post('parametros/validar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Confere as alterações sem gravar' })
  validar(@AplicativoAtual() app: Aplicativo, @Body() dados: SalvarParametrosRequest) {
    this.variaveis.validar(app.id, dados.alteracoes);
    return criarRetorno([], 'Alterações válidas.');
  }

  @Put('parametros')
  @ApiOperation({ summary: 'Grava os parâmetros do aplicativo (tudo ou nada)' })
  async salvarParametros(@AplicativoAtual() app: Aplicativo, @Body() dados: SalvarParametrosRequest, @UsuarioDoProjeto() quem: string) {
    return criarRetorno(await this.variaveis.salvar(app.id, dados.alteracoes, quem), 'Parâmetros salvos. Já estão valendo.');
  }
}
