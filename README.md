# ScopeSane

Free scope-risk checker for freelancers, with a $9 tailored boundary pack.

## Launch

```bash
chmod +x scripts/*.sh
./scripts/setup-mac.sh
```

Edit `.env`, run the setup again, then create the Cloudflare Tunnel:

```bash
./scripts/setup-tunnel.sh
```

Local preview uses `http://127.0.0.1:3187`; the container stays on port 3000.

In Stripe Workbench, add webhook endpoint `https://YOUR_DOMAIN/stripe/webhook` for
`checkout.session.completed`, then place its signing secret in `.env`.

## Operations

```bash
docker compose ps
docker compose logs --tail=100 app growth tunnel
docker compose exec db pg_dump -U scopesane scopesane > backup.sql
docker compose pull && docker compose up -d --build
```

The growth worker publishes one site note daily from relevant Hacker News topics.
Bluesky and Mastodon posting activates only when their optional official API credentials are set.
