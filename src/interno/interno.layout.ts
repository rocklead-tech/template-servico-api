/**
 * Layout e CSS das páginas internas — mesmo visual do menu interno dos backends RockLead
 * (static/index.hbs: topo branco, menu lateral escuro, cartões e selos).
 *
 * Arquivo IDÊNTICO em mecna-backend e servico-autenticacao (src/interno/).
 * HTML gerado em TypeScript (sem .hbs) para não depender de cópia de assets no build/Docker.
 */

/** Escapa texto para HTML. Use em TODO dado dinâmico. */
export function esc(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const CSS_BASE = `
:root { --fundo:#f3f5f8; --cartao:#fff; --texto:#1f2937; --suave:#6b7280; --borda:#e3e7ee; --menu:#172033; --menu-texto:#c9d3e3;
        --destaque:#2563eb; --ok:#15803d; --ok-claro:#e7f6ec; --erro:#b91c1c; --erro-claro:#fdecec; --aviso:#a16207; --aviso-claro:#fef6e0; }
* { box-sizing: border-box; }
html, body { height: 100%; }
body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: var(--texto); background: var(--fundo); font-size: 14px; }
a { color: var(--destaque); text-decoration: none; }
a:hover { text-decoration: underline; }
.mono, code, pre { font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: 12.5px; }
h1 { margin: 0 0 4px; font-size: 20px; }
h3 { margin: 0 0 10px; font-size: 14px; }
.subtitulo { margin: 0 0 18px; color: var(--suave); }
.pagina { padding: 22px 26px 40px; }
.grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; margin-bottom: 16px; }
.cartao { background: var(--cartao); border: 1px solid var(--borda); border-radius: 10px; padding: 16px 18px; margin-bottom: 16px; }
.grade .cartao { margin-bottom: 0; }
.cartao p { margin: 0; line-height: 1.5; }
.chaves { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 0; }
.chaves dt { color: var(--suave); }
.chaves dd { margin: 0; word-break: break-all; }
.selo { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; background: #eef1f6; color: #334155; white-space: nowrap; }
.selo.ok { background: var(--ok-claro); color: var(--ok); }
.selo.erro { background: var(--erro-claro); color: var(--erro); }
.selo.aviso { background: var(--aviso-claro); color: var(--aviso); }
.tabela { width: 100%; border-collapse: collapse; background: var(--cartao); }
.tabela th { text-align: left; font-weight: 600; color: var(--suave); font-size: 12px; text-transform: uppercase; letter-spacing: .4px; border-bottom: 1px solid var(--borda); padding: 8px 10px; }
.tabela td { border-bottom: 1px solid var(--borda); padding: 7px 10px; vertical-align: top; word-break: break-word; }
.tabela tr:last-child td { border-bottom: 0; }
.barra { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
.barra .espaco { flex: 1; }
input[type=text], input[type=password], input[type=search], select { padding: 7px 10px; border: 1px solid #c3ccd6; border-radius: 6px; font-size: 13px; background: #fff; }
input:focus, select:focus { outline: none; border-color: var(--destaque); }
.botao { display: inline-block; padding: 7px 14px; border: 1px solid var(--destaque); border-radius: 6px; background: var(--destaque); color: #fff; font-size: 13px; cursor: pointer; }
.botao:hover { filter: brightness(.95); text-decoration: none; }
.botao.secundario { background: #fff; color: var(--destaque); }
.botao.perigo { background: var(--erro); border-color: var(--erro); }
.alerta { padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; border: 1px solid; }
.alerta.ok { background: var(--ok-claro); color: var(--ok); border-color: #bfe5cb; }
.alerta.erro { background: var(--erro-claro); color: var(--erro); border-color: #f3c4c4; }
.alerta.aviso { background: var(--aviso-claro); color: var(--aviso); border-color: #f1dfa6; }
pre.bloco { margin: 0; padding: 12px; background: #0f172a; color: #e2e8f0; border-radius: 8px; overflow: auto; max-height: 70vh; white-space: pre-wrap; word-break: break-word; }
.vazio { color: var(--suave); font-style: italic; }
`;

/** Página interna (abre no quadro do menu): sem menu próprio, só título e conteúdo. */
export function paginaInterna(titulo: string, subtitulo: string, corpo: string, script = ''): string {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(titulo)}</title><style>${CSS_BASE}</style></head>
<body><div class="pagina"><h1>${esc(titulo)}</h1><p class="subtitulo">${subtitulo}</p>${corpo}</div>${script ? `<script>${script}</script>` : ''}</body></html>`;
}

export function formatarBytes(bytes: number | null | undefined): string {
  if (bytes == null || !isFinite(bytes)) return '—';
  const un = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < un.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${un[i]}`;
}

export function formatarDuracao(segundos: number): string {
  const s = Math.floor(segundos);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return [d ? `${d}d` : '', h ? `${h}h` : '', `${m}min`].filter(Boolean).join(' ');
}
