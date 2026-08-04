#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if ! grep -q '^CLOUDFLARE_TUNNEL_TOKEN=..' .env; then
  cat <<'EOF'
1. Cloudflare Zero Trust → Networks → Tunnels → Create tunnel → Cloudflared.
2. Add public hostname (for example scope.yourdomain.com) → HTTP → app:3000.
3. Copy only the token after `--token` into CLOUDFLARE_TUNNEL_TOKEN in .env.
EOF
  exit 1
fi
docker compose --profile tunnel up -d tunnel
docker compose ps
