# ---- Build ----
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json .npmrc ./
RUN npm ci

COPY . .
# Fronteiras do monólito modular (o "teste da arquitetura", .claude/rules/monolito-modular.md): import de dentro de
# outro módulo, ou do shared para um módulo, barra a imagem.
RUN npm run lint:fronteiras
# Testes unitários + cobertura ANTES do build: teste falhando ou cobertura abaixo da trava (jest.config.ts: 90% por módulo e no núcleo) barra a
# imagem, e o deploy não publica. O relatório (coverage/) vai na imagem e aparece na área interna, em /cobertura/.
RUN npm run test:cov
RUN npm run build

# ---- Production ----
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
# Servidor em UTC (instantes em timestamptz; os logs ficam em UTC). O main.ts também força TZ=UTC.
ENV TZ=UTC

COPY package*.json .npmrc ./
RUN npm ci --omit=dev

COPY --from=builder /app/coverage ./coverage
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/paginas ./paginas
COPY --from=builder /app/static ./static
# O .env.example vira .env (defaults). Precedência: painel do Railway > .env > defaults do código. Parâmetros:
# aplicativo → global (painel) → ambiente → padrão.
COPY --from=builder /app/.env.example ./.env

RUN mkdir -p logs

EXPOSE 3030

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3030}/health" >/dev/null || exit 1

CMD ["node", "dist/main.js"]
