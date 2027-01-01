import { Injectable } from '@nestjs/common';
import { Aplicativo } from '../../model/aplicativo';

/** Uma linha que um módulo acrescenta embaixo de cada aplicativo na tela de aplicativos do painel. */
export interface DetalheAplicativo {
  /** Texto de ajuda. */
  texto: string;
  /** Valor mostrado em `<code>` (ex.: a URL). */
  codigo?: string;
  /** Botão com POST. */
  acao?: { url: string; rotulo: string; confirmar?: string };
}

/**
 * Registro do painel no `shared`: cada módulo acrescenta o que é dele na tela de aplicativos sem que o `shared` o
 * conheça (o `shared` nunca importa módulo). O módulo registra no `onModuleInit` do `<modulo>.module.ts`.
 * O menu da área interna é montado no `main.ts`, com o `MENU_<MODULO>` exportado por cada `<modulo>.module.ts`.
 */
@Injectable()
export class RegistroPainel {
  private readonly detalhes: ((app: Aplicativo) => DetalheAplicativo | DetalheAplicativo[] | null)[] = [];

  registrarDetalheAplicativo(fn: (app: Aplicativo) => DetalheAplicativo | DetalheAplicativo[] | null): void {
    this.detalhes.push(fn);
  }

  detalhesDoAplicativo(app: Aplicativo): DetalheAplicativo[] {
    return this.detalhes.flatMap((fn) => fn(app) ?? []);
  }
}

/** Grupo do menu da área interna (o mesmo formato do `registrarAreaInterna`). */
export interface GrupoMenu {
  titulo: string;
  itens: { titulo: string; url: string }[];
}

/** Itens do núcleo no menu (aplicativos, parâmetros). */
export const MENU_SHARED: GrupoMenu = {
  titulo: 'Núcleo (todos os módulos)',
  itens: [
    { titulo: 'Aplicativos e chaves', url: 'paginas/aplicativos' },
    { titulo: 'Parâmetros globais', url: 'paginas/parametros' },
  ],
};
