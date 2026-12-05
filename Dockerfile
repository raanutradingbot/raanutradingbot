# RaanuTradingBot — container image for the Oracle box.
#
# Runs alongside PrakashAnalyser in the same docker compose stack, behind the
# same Caddy. It gets its OWN SUBDOMAIN rather than a path prefix: the
# dashboard sets `const API = location.origin` and references its assets at
# absolute roots (/icons/..., /manifest.webmanifest), so serving it under
# /calls would break every asset and every API call.

FROM python:3.11-slim

# curl is for the healthcheck; nothing here compiles, so no build-essential.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Requirements first so a code change does not re-resolve the dependency tree.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Persistent state. trades_log.json, position_peaks.json and the picks caches
# MUST survive a redeploy: a wiped log re-arms the weekly trade limit, resets
# kelly.py's 30-trade sample, and makes every closed trade report as s1. The
# compose file mounts a named volume here.
ENV DATA_DIR=/data
RUN mkdir -p /data
VOLUME ["/data"]

ENV PORT=8000
EXPOSE 8000

# /api/health is token-gated, so the healthcheck uses GET / — it is public,
# serves the dashboard shell, and proves uvicorn is actually answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://localhost:8000/ >/dev/null || exit 1

CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8000}"]
