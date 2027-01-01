import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AplicativoService } from '../../business/service/aplicativo.service';
import { VariaveisAmbienteService } from '../../business/service/variaveis-ambiente.service';
import { idOpcional, usuarioDoPainel } from './painel.util';
import { mensagemDoErro } from './painel-erro';

/**
 * Painel: parâmetros globais (`/paginas/parametros`) e de um aplicativo (`?aplicativo=<id>`).
 * O formulário manda todos os campos; só vai para o service o que mudou (segredo: só se algo foi digitado; "limpar_X"
 * marcado = tirar o valor deste nível).
 */
@ApiExcludeController()
@Controller('paginas/parametros')
export class PainelParametrosController {
  constructor(
    private readonly variaveis: VariaveisAmbienteService,
    private readonly aplicativos: AplicativoService,
  ) {}

  @Get()
  async ver(@Query('aplicativo') aplicativo: string, @Res() reply: FastifyReply) {
    return this.render(reply, idOpcional(aplicativo));
  }

  @Post()
  async salvar(@Query('aplicativo') aplicativo: string, @Body() corpo: Record<string, string>, @Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const id = idOpcional(aplicativo);
    const grupos = await this.variaveis.listar(id);
    const alteracoes: { chave: string; valor: string | null }[] = [];
    for (const p of grupos.flatMap((g) => g.parametros)) {
      if (corpo[`limpar_${p.chave}`]) {
        alteracoes.push({ chave: p.chave, valor: null });
        continue;
      }
      // Campo que não veio no formulário fica como está (nunca vira "apagar").
      if (!(p.chave in corpo)) continue;
      const novo = String(corpo[p.chave] ?? '').trim();
      if (p.tipo === 'segredo' ? novo !== '' : novo !== (p.valor ?? '')) alteracoes.push({ chave: p.chave, valor: novo || null });
    }
    if (!alteracoes.length) return this.render(reply, id, { aviso: 'Nada mudou.' });
    try {
      await this.variaveis.salvar(id, alteracoes, usuarioDoPainel(req));
      return this.render(reply, id, { sucesso: `Salvo (${alteracoes.length} alteração(ões)). Já está valendo.` });
    } catch (e) {
      return this.render(reply, id, { erro: mensagemDoErro(e) });
    }
  }

  private async render(reply: FastifyReply, aplicativoId: number | null, extra: Record<string, unknown> = {}) {
    const aplicativo = aplicativoId ? await this.aplicativos.buscar(aplicativoId) : null;
    return reply.view('shared/parametros/parametros', { aplicativo, grupos: await this.variaveis.listar(aplicativoId), ...extra });
  }
}
