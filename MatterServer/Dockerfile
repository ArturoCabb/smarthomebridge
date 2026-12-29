# --- base: Node + la misma version de pnpm que usas en desarrollo ---
FROM node:24-slim AS base
RUN npm install -g pnpm@11.12.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# --- build: compila TypeScript (necesita las devDependencies) ---
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
RUN pnpm exec tsc

# --- deps: solo dependencias de produccion ---
FROM base AS deps
RUN pnpm install --frozen-lockfile --prod

# --- imagen final ---
FROM node:24-slim
ENV NODE_ENV=production
# matter.js guarda aqui la vinculacion con Apple Home: montalo como volumen
ENV MATTER_STORAGE_PATH=/data
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=build /app/dist ./dist
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
# Las variables (LG_TOKEN, MATTER_*) se pasan al ejecutar, no van dentro de la imagen
CMD ["node", "--enable-source-maps", "dist/index.js"]
