ARG BASE_IMAGE=harbor.wildberries.ru/devops/ci/base-images/python:3.12-alpine3.21
ARG NODE_BUILD_IMAGE=node:26.13.0-alpine

FROM ${NODE_BUILD_IMAGE} AS frontend-builder
ARG NPM_REGISTRY=https://registry.npmjs.org
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --registry "${NPM_REGISTRY}" --no-audit --no-fund
COPY frontend/vite.pilot.config.ts frontend/vite.offline.config.ts ./
COPY frontend/pilot ./pilot
COPY frontend/src ./src
COPY app/static/css /src/app/static/css
COPY docs/css /src/docs/css
RUN npm run build:pilot

FROM ${BASE_IMAGE} AS builder
ARG PYTHON_PACKAGE_INDEX
WORKDIR /src
COPY requirements.txt ./
RUN if [ -n "${PYTHON_PACKAGE_INDEX}" ]; then export PIP_INDEX_URL="${PYTHON_PACKAGE_INDEX}"; fi \
    && apk add --no-cache gcc musl-dev libpq-dev=17.12-r0 \
    && python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir --timeout 60 --retries 10 -r requirements.txt "psycopg[c]"

FROM ${BASE_IMAGE}
RUN apk add --no-cache libpq=17.12-r0 \
    && (id -u appuser >/dev/null 2>&1 || adduser -S -D appuser) \
    && mkdir -p /app \
    && chown appuser /app

WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
COPY --from=frontend-builder /src/frontend/dist-pilot ./frontend/dist-pilot
COPY app ./app
COPY docs/css/supporthub.css ./docs/css/

ENV PATH="/opt/venv/bin:${PATH}" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    VAULT_CONFIG_FILE="/vault/secrets/env"
EXPOSE 8000
USER appuser
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-proxy-headers", "--no-access-log"]
