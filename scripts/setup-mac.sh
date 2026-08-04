#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v brew >/dev/null; then
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi
if ! command -v docker >/dev/null; then
  brew install --cask docker
  open -a Docker
  echo "Docker Desktop is opening. Finish its first-run prompt, then run this script once more."
  exit 0
fi
if ! command -v llama-bench >/dev/null; then
  brew install llama.cpp
fi
if ! docker info >/dev/null 2>&1; then
  open -a Docker
  echo "Docker is starting. Run this script again when the whale icon settles."
  exit 0
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  db_password="$(openssl rand -hex 32)"
  sed -i '' "s/POSTGRES_PASSWORD=CHANGE_ME/POSTGRES_PASSWORD=${db_password}/" .env
  sed -i '' "s#DATABASE_URL=postgres://scopesane:CHANGE_ME@db#DATABASE_URL=postgres://scopesane:${db_password}@db#" .env
  ingest_token="$(openssl rand -hex 32)"
  sed -i '' "s/BENCHMARK_INGEST_TOKEN=CHANGE_ME/BENCHMARK_INGEST_TOKEN=${ingest_token}/" .env
  echo "Created .env. Add PUBLIC_URL, then rerun."
  exit 0
fi

if grep -q 'CHANGE_ME\|bench.example.com' .env; then
  echo "Edit .env: set PUBLIC_URL."
  exit 1
fi
docker compose up -d --build db app growth
local_port="$(sed -n 's/^LOCAL_PORT=//p' .env)"
curl --retry 20 --retry-delay 2 --fail "http://127.0.0.1:${local_port:-3187}/healthz"
python3 benchmarks/run.py --publish
echo "BenchMac is ready at http://127.0.0.1:${local_port:-3187}"
echo "When CLOUDFLARE_TUNNEL_TOKEN is set: docker compose --profile tunnel up -d"
