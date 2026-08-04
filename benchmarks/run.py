#!/usr/bin/env python3
"""Run a bounded Metal benchmark and optionally publish the signed result."""

import argparse
import datetime as dt
import hashlib
import json
import re
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def command(*args: str) -> str:
    return subprocess.run(args, check=True, text=True, capture_output=True).stdout


def env_file() -> dict[str, str]:
    values = {}
    target = ROOT / ".env"
    if target.exists():
        for line in target.read_text().splitlines():
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                values[key] = value.strip().strip('"')
    return values


def hardware() -> dict:
    report = json.loads(command("system_profiler", "SPHardwareDataType", "SPDisplaysDataType", "-json"))
    host = report["SPHardwareDataType"][0]
    gpu = report["SPDisplaysDataType"][0]
    return {
        "chip": host["chip_type"],
        "memory_gb": int(host["physical_memory"].split()[0]),
        "cpu_cores": int(re.search(r"\d+", host["number_processors"]).group()),
        "gpu_cores": int(gpu["sppci_cores"]),
        "os_version": command("sw_vers", "-productVersion").strip(),
    }


def publish(payload: dict) -> None:
    settings = env_file()
    token = settings.get("BENCHMARK_INGEST_TOKEN")
    if not token:
        raise SystemExit("BENCHMARK_INGEST_TOKEN is missing from .env")
    port = settings.get("LOCAL_PORT", "3187")
    url = settings.get("BENCHMARK_INGEST_URL", f"http://127.0.0.1:{port}/internal/benchmarks")
    request = urllib.request.Request(
        url, data=json.dumps(payload).encode(), method="POST",
        headers={"authorization": f"Bearer {token}", "content-type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        if response.status not in (200, 201):
            raise RuntimeError(f"publish failed: HTTP {response.status}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("model", nargs="?")
    parser.add_argument("--cycle", action="store_true", help="pick one curated model by UTC day")
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    manifest = json.loads((ROOT / "benchmarks/models.json").read_text())
    if args.cycle and args.model:
        raise SystemExit("Choose a model or --cycle, not both")
    model = list(manifest)[dt.date.today().toordinal() % len(manifest)] if args.cycle else (args.model or next(iter(manifest)))
    if model not in manifest:
        raise SystemExit(f"Unknown model: {model}")
    spec = manifest[model]

    speed = json.loads(command("llama-bench", "-hf", spec["repo"], "-p", "512", "-n", "128", "-r", "3", "-o", "json"))
    model_path = speed[0]["model_filename"]
    prompt = "Return only valid JSON. Calculate 47+58. Use keys sum and language; language is Korean."
    raw_answer = command(
        "llama-cli", "-m", model_path, "-p", prompt, "-n", "80", "--temp", "0",
        "--no-display-prompt", "--single-turn", "--simple-io", "--log-disable",
    )
    match = re.search(r"```json\s*(\{.*?\})\s*```", raw_answer, re.S)
    if not match:
        match = re.search(r"(\{[^{}]*\})", raw_answer, re.S)
    answer = json.loads(match.group(1)) if match else None
    measured_at = dt.datetime.now(dt.timezone.utc).isoformat()
    safe_speed = [{key: value for key, value in item.items() if key != "model_filename"} for item in speed]
    payload = {
        "schema_version": 1,
        "run_id": "",
        "measured_at": measured_at,
        "hardware": hardware(),
        "model": {
            "slug": model, "name": spec["name"], "repo": spec["repo"], "quant": spec["quant"],
            "params": int(speed[0]["model_n_params"]), "bytes": int(speed[0]["model_size"]),
            "context_limit": spec["context_limit"], "kv_bytes_per_token": spec["kv_bytes_per_token"],
        },
        "metrics": {
            "prompt_tps": speed[0]["avg_ts"], "generation_tps": speed[1]["avg_ts"],
            "prompt_stddev": speed[0]["stddev_ts"], "generation_stddev": speed[1]["stddev_ts"],
        },
        "checks": {
            "strict_json": raw_answer.strip().startswith("{") and raw_answer.strip().endswith("}"),
            "task_correct": answer == {"sum": 105, "language": "Korean"},
        },
        "raw": {"llama_bench": safe_speed, "answer": answer},
    }
    identity = json.dumps({key: payload[key] for key in ("measured_at", "hardware", "model", "metrics")}, sort_keys=True)
    payload["run_id"] = hashlib.sha256(identity.encode()).hexdigest()
    if payload["metrics"]["generation_tps"] <= 0:
        raise RuntimeError("benchmark returned an invalid generation speed")
    target_dir = ROOT / "work/bench-results"
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / f"{dt.datetime.now().strftime('%Y%m%d-%H%M%S')}-{model}.json"
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    if args.publish:
        publish(payload)
    print(target)


if __name__ == "__main__":
    main()
