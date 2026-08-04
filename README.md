# BenchMac

BenchMac answers one expensive question before someone wastes an afternoon: “Will this local AI model actually run on my Mac?” Pick a released Apple Silicon Mac, its real memory configuration, an LLM, quantization, and context size; the bilingual calculator returns memory fit and a practical llama.cpp speed range. Free model pages earn through clearly marked hardware/cloud affiliate links, tasteful ads once traffic qualifies, and benchmark sponsorships.

## What is real

- The catalog covers 40 released M1–M5 Mac configurations and 23 popular local models.
- Memory uses model weights, KV cache, runtime overhead, and a 20% macOS reserve.
- Speed uses chip memory bandwidth, GPU cores, and cooling, calibrated by repeated `llama.cpp` Metal runs.
- The public Docker app can only read stored results. It cannot start a benchmark or download a model.
- A signed, rate-limited ingestion endpoint accepts only a strict schema and parameterized SQL writes.

Mac names and released memory tiers are maintained against [Apple’s Mac comparison](https://www.apple.com/mac/compare/) and technical-specification pages. GGUF model metadata follows the [Hugging Face GGUF format documentation](https://huggingface.co/docs/hub/gguf).

## One-time Mac setup

```bash
chmod +x scripts/*.sh
./scripts/setup-mac.sh
```

The first run creates `.env`. Set `PUBLIC_URL`, rerun the script, then install the daily benchmark:

```bash
./scripts/install-schedule.sh
```

Local preview: `http://127.0.0.1:3187`

## HTTPS without router changes

Create a Cloudflare Tunnel, point its public hostname to `http://app:3000`, and put the generated tunnel token in `.env`. Then run:

```bash
./scripts/setup-tunnel.sh
```

The origin port remains bound to `127.0.0.1`; only the outbound Cloudflare connection is public.

## Run a benchmark manually

```bash
python3 benchmarks/run.py qwen-2-5-1-5b-instruct --publish
python3 benchmarks/run.py --cycle --publish
```

Only models in `benchmarks/models.json` are accepted by the host runner.

## Operations

```bash
docker compose ps
docker compose logs --tail=100 app growth tunnel
docker compose exec db pg_dump -U scopesane scopesane > backup.sql
docker compose pull && docker compose up -d --build
```

Bluesky and Mastodon distribution stays off unless their official API credentials are present. The worker publishes only a new measured result; it does not scrape communities or impersonate users.
