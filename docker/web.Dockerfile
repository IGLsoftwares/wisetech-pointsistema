# =============================================================================
# WiseTech Point — front-end (React) servido pelo Caddy, com HTTPS automático
# e proxy reverso para a API.
# =============================================================================
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM caddy:2-alpine
COPY docker/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80 443
