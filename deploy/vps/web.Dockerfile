# Builds the React site and serves it with Caddy (automatic HTTPS).
FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY frontend/package.json frontend/yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000
COPY frontend/ ./
ARG DOMAIN
ARG REACT_APP_LOGO_URL=
ENV REACT_APP_BACKEND_URL=https://${DOMAIN} REACT_APP_PUBLIC_WEB_URL=https://${DOMAIN} \
    REACT_APP_LOGO_URL=${REACT_APP_LOGO_URL} CI=false GENERATE_SOURCEMAP=false
RUN rm -f .env && yarn build

FROM caddy:2-alpine
COPY deploy/vps/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/build /srv
