# --- Construction de l'appli --------------------------------------------------
# Tourne sur la plateforme de la machine qui construit (sans émulation) : le
# résultat de « vite build » est du JavaScript, identique pour amd64 et arm64.
# Sous émulation QEMU, vite build est extrêmement lent, voire bloque.
FROM --platform=$BUILDPLATFORM node:22-slim AS build
# Outils pour compiler better-sqlite3 si aucun binaire précompilé n'est trouvé
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- Dépendances de production (plateforme cible) -----------------------------
# better-sqlite3 est un module natif : il doit être installé pour la plateforme
# de l'image (binaire précompilé, ou compilé avec les outils ci-dessous).
FROM node:22-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# --- Exécution ----------------------------------------------------------------
FROM node:22-slim
ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/data/noscomptes.db \
    MIGRATIONS_DIR=/app/drizzle \
    TZ=Europe/Paris
WORKDIR /app
COPY --from=deps --chown=node:node /app/package.json ./
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/server.js /app/tls.js ./
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
