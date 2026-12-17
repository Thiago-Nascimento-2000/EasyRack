FROM node:24-alpine AS base
RUN npm install -g pnpm@11.25.0
WORKDIR /app
COPY package.json pnpm-lock.yaml ./

FROM base AS build
RUN pnpm install --ignore-scripts --frozen-lockfile
COPY src ./src
COPY public ./public
COPY server ./server
COPY tests ./tests
COPY tsconfig.json build.mjs ./
RUN pnpm check && pnpm build && pnpm test

FROM base AS deps
RUN pnpm install --ignore-scripts --prod --frozen-lockfile

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY --from=build /app/server ./server
COPY --from=build /app/src/model.ts ./src/model.ts
COPY package.json .
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 4173
CMD ["node", "server/app.mjs"]
