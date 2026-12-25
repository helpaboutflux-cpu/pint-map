#!/usr/bin/env python3
"""Resolve Kakao place IDs (+ basic Local API fields) for Pint's verified places.

Uses the Velo Maps JavaScript app key (already built for front-end SDK use)
with the same KA web origin the app is registered under. Results are cached in
_build/kakao_match.json (git-ignored). Writes only public place fields; no
secret values are stored or printed.
"""
import difflib
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "_build", "kakao_match.json")
SRC = "/workspace/work/dot-trends/src/snapshot.json"
APP_KEY = "8485d7b6686ff4d131d8a85285714656"  # Kakao Developers Velo Maps JavaScript key (public SDK key)
KA = "sdk/1.4.0 os/web origin/https://helpaboutflux-cpu.github.io"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def norm(s):
    s = re.sub(r"\([^)]*\)", "", str(s or ""))
    s = re.sub(r"\s+", "", s).lower()
    return s


def clean_query(name):
    q = re.sub(r"\([^)]*\)", " ", str(name or ""))
    q = re.sub(r"\s+", " ", q).strip()
    return q


def hav(a, b, c, d):
    R = 6371.0
    p = math.radians
    h = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(min(1.0, h)))


def search(query, x, y):
    params = {"query": query, "x": x, "y": y, "sort": "distance", "size": 5}
    u = "https://dapi.kakao.com/v2/local/search/keyword.json?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(u, headers={
        "Authorization": "KakaoAK " + APP_KEY, "KA": KA, "User-Agent": UA, "Accept": "application/json",
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.loads(r.read().decode("utf-8")), dict(r.headers)
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(4 * (attempt + 1))
                continue
            return {"error": f"HTTP_{e.code}", "documents": []}, dict(e.headers)
        except Exception as e:  # noqa: BLE001
            time.sleep(2 * (attempt + 1))
            last = e
    return {"error": "FAILED", "documents": []}, {}


def pick(place, docs):
    pn = norm(place["name"])
    best = None
    prec = place.get("prec", "neighborhood")
    max_km = {"exact": 0.5, "neighborhood": 1.2, "city": 8.0}.get(prec, 1.2)
    for d in docs or []:
        try:
            lat = float(d["y"]); lon = float(d["x"])
        except Exception:
            continue
        km = hav(place["lat"], place["lon"], lat, lon)
        cn = norm(d.get("place_name", ""))
        if not cn:
            continue
        sim = difflib.SequenceMatcher(None, pn, cn).ratio()
        exact = pn == cn
        contained = pn in cn or cn in pn
        if not contained and sim < 0.72:
            continue
        if km > max_km and not (sim >= 0.9 and km <= max_km * 2.2):
            continue
        rank = (0 if exact else (1 if contained else 2), round(km, 2), -sim)
        if best is None or rank < best[0]:
            best = (rank, d, km, sim, exact)
    return best


def main():
    snap = json.load(open(SRC, encoding="utf-8"))
    places = snap["places"]["places"]
    cache = {}
    if os.path.exists(OUT):
        try:
            cache = json.load(open(OUT, encoding="utf-8"))
        except Exception:
            cache = {}
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 99999
    start = time.time()
    matched = 0
    tried = 0
    for pid, e in cache.items():
        if e: matched += 1
    for i, p in enumerate(places):
        pid = p["id"]
        if pid in cache:
            if cache[pid]:
                matched += 1
            continue
        q = clean_query(p["name"])
        res, hdr = search(q, p["lon"], p["lat"])
        docs = res.get("documents") or []
        best = pick(p, docs)
        used = q
        if best is None and q != p["name"]:
            res2, hdr = search(p["name"], p["lon"], p["lat"])
            best = pick(p, res2.get("documents") or [])
            used = p["name"]
        entry = None
        if best is not None:
            _, d, km, sim, exact = best
            entry = {
                "exact": exact,
                "id": str(d.get("id")), "place_name": d.get("place_name", ""),
                "phone": d.get("phone", ""), "roadAddress": d.get("road_address_name", ""),
                "address": d.get("address_name", ""), "category": d.get("category_name", ""),
                "placeUrl": "https://place.map.kakao.com/" + str(d.get("id")),
                "lat": float(d.get("y")), "lon": float(d.get("x")),
                "distanceM": int(round(km * 1000)), "sim": round(sim, 3), "query": used,
            }
            matched += 1
        cache[pid] = entry
        tried += 1
        if tried >= limit:
            break
        if tried % 10 == 0:
            with open(OUT, "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False)
            print(f"[{i+1}/{len(places)}] tried={tried} matched={matched} elapsed={int(time.time()-start)}s", flush=True)
        time.sleep(0.11)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)
    print(f"done total={len(places)} tried={tried} matched={matched} unmatched={len(places)-matched}", flush=True)


if __name__ == "__main__":
    main()
