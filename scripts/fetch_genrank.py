#!/usr/bin/env python3
"""Fetch GenRank API v2 weekly history for every place question used by Pint.

Reads question slugs from .Trends' verified places snapshot (read-only), then
calls:
  GET /runs?language=ko&weeks=4
  GET /questions/{slug}/history?language=ko   (current vs previous week movement)

GENRANK_API_KEY comes from the environment (vault-injected). Raw responses are
cached under _build/raw (git-ignored, never contains keys).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_build", "raw")
HIST = os.path.join(RAW, "history")
BASE = "https://www.genrank.com/api/v2"
UA = "PintMap/1.0 (https://pint-map.helpaboutflux.workers.dev)"
SRC_SNAP = "/workspace/work/dot-trends/src/snapshot.json"


def get(path, dest, key, force=False):
    if os.path.exists(dest) and not force:
        try:
            return json.load(open(dest, encoding="utf-8")), True
        except Exception:
            pass
    last = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(BASE + path, headers={
                "Authorization": "Bearer " + key,
                "Accept": "application/json",
                "User-Agent": UA,
            })
            with urllib.request.urlopen(req, timeout=40) as res:
                data = json.loads(res.read().decode("utf-8"))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
            return data, False
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                wait = 12 + 8 * attempt
                try:
                    wait = max(wait, int(float(e.headers.get("Retry-After", "12"))) + 2)
                except Exception:
                    pass
                print(f"  429 {path} wait {wait}s", flush=True)
                time.sleep(min(wait, 45))
                continue
            if e.code in (503, 502, 500):
                time.sleep(3 * (attempt + 1))
                continue
            return {"error": f"HTTP_{e.code}"}, False
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2.0 * (attempt + 1))
    print(f"  FAIL {path}: {last}", flush=True)
    return {"error": str(last)}, False


def main():
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY is not set")
    force = "--force" in sys.argv
    snap = json.load(open(SRC_SNAP, encoding="utf-8"))
    slugs = sorted(snap["places"]["questions"].keys())
    print(f"question slugs: {len(slugs)}", flush=True)

    runs, cached = get("/runs?language=ko&weeks=4", os.path.join(RAW, "runs.json"), key, force=True)
    done_runs = sorted([r for r in runs.get("runs", []) if r.get("language") == "ko" and r.get("status") == "completed"],
                       key=lambda r: str(r.get("week_start")), reverse=True)
    print("runs:", [(r.get("week_start"), r.get("status")) for r in done_runs[:4]], flush=True)

    ok = 0
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 999
    fetched = 0
    for i, slug in enumerate(slugs):
        dest = os.path.join(HIST, slug + ".json")
        data, was = get(f"/questions/{slug}/history?language=ko", dest, key, force)
        if data.get("points") is not None:
            ok += 1
            weeks = sorted({p.get("week_start") for p in data.get("points", [])})
            print(f"[{i+1}/{len(slugs)}] {'cache' if was else 'fetch'} {slug} ents={len(data.get('entities', []))} pts={len(data.get('points', []))} weeks={weeks[-2:] if weeks else []}", flush=True)
        else:
            print(f"[{i+1}/{len(slugs)}] FAIL {slug} {str(data)[:120]}", flush=True)
        if not was:
            fetched += 1
            time.sleep(2.0)
            if fetched >= limit:
                print("reached limit", flush=True)
                break
    print(f"done ok={ok}/{len(slugs)}", flush=True)


if __name__ == "__main__":
    main()
