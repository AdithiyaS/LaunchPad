# syntax=docker/dockerfile:1.7
# Build context: repository root. Base images are pinned to digests by Renovate (renovate.json).

FROM node:22-alpine AS build
WORKDIR /app
COPY apps/readiness-board/package.json apps/readiness-board/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY apps/readiness-board/ ./
RUN npm run build

# Unprivileged nginx: runs as uid 101 and listens on 8080, no root needed.
FROM nginxinc/nginx-unprivileged:mainline-alpine AS runtime
# Apply Alpine security fixes released after the base image was built (Trivy blocks fixable CRITICALs).
USER root
RUN apk upgrade --no-cache
COPY --chown=101:101 apps/readiness-board/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html
# Values are substituted into the template at container start (envsubst), so one image serves every environment.
ENV API_UPSTREAM=http://readiness-api:8080 \
    APP_ENV=local \
    APP_VERSION=dev \
    DD_RUM_APPLICATION_ID="" \
    DD_RUM_CLIENT_TOKEN="" \
    DD_SITE=datadoghq.com \
    NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|APP_ENV|APP_VERSION|DD_RUM_APPLICATION_ID|DD_RUM_CLIENT_TOKEN|DD_SITE)$"
USER 101
EXPOSE 8080
