import { Body, Controller, Get, Param, ParseIntPipe, Post, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AplicativoService } from '../../business/service/aplicativo.service';
import { RegistroPainel } from './registro-painel';
import { mensagemDoErro } from './painel-erro';
import './painel.util';

/** Painel: aplicativos, chaves de integração, e o que cada módulo registra. Protegido pelo login interno (PainelInterceptor). */
@ApiExcludeController()
@Controller('paginas/aplicativos')
export class PainelAplicativosController {
  constructor(
    private readonly aplicativos: AplicativoService,
    private readonly registro: RegistroPainel,
  ) {}

  @Get()
  async listar(@Res() reply: FastifyReply) {
    return reply.view('shared/aplicativos/lista', { aplicativos: await this.listarComOrigem() });
  }

  @Post()
  async criar(@Body() corpo: Record<string, string>, @Res() reply: FastifyReply) {
    try {
      await this.aplicativos.criar({ nome: corpo.nome, uuid: corpo.uuid });
      return reply.status(302).redirect('/paginas/aplicativos');
    } catch (e) {
      return reply.view('shared/aplicativos/lista', { aplicativos: await this.listarComOrigem(), erro: mensagemDoErro(e), form: corpo });
    }
  }

  /** Gera (ou troca) a chave e mostra UMA vez. */
  @Post(':id/chave')
  async gerarChave(@Param('id', ParseIntPipe) id: number, @Res() reply: FastifyReply) {
    const { aplicativo, chave } = await this.aplicativos.gerarChave(id);
    return reply.view('shared/aplicativos/chave', { aplicativo, chave });
  }

  /** A lista com a variável de ambiente de onde vem a chave (projetos do ecossistema) e o que cada módulo acrescenta (RegistroPainel). */
  private async listarComOrigem() {
    return (await this.aplicativos.listar()).map((a) => ({ ...a, chaveNoAmbiente: this.aplicativos.chaveNoAmbiente(a), detalhes: this.registro.detalhesDoAplicativo(a) }));
  }
}
