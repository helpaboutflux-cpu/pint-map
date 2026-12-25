#!/usr/bin/env python3
"""Probe & fetch GenRank API v2 regional place questions for Pint's city expansion.

For every candidate region (17 new regions) we check whether GenRank runs regional
place questions (`places-cafes--{region}`, `places-dining--{region}`,
`places-study-cafes--{region}`, `places-campsites--{region}`). Existing questions
are cached under _build/raw/results_exp/ and _build/raw/history_exp/ (git-ignored).

GENRANK_API_KEY comes from the environment only. No secret is written anywhere.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "_build", "raw", "results_exp")
HIST = os.path.join(ROOT, "_build", "raw", "history_exp")
PLAN = os.path.join(ROOT, "_build", "regions_plan.json")
BASE = "https://www.genrank.com/api/v2"
UA = "PintMap/1.0 (https://pint-map.helpaboutflux.workers.dev)"

CATS = ["places-cafes", "places-dining", "places-study-cafes", "places-campsites"]

# key = Pint city slug · region = GenRank region slug (None → no regional questions)
CANDIDATES = [
    {"key": "gimpo", "name": "김포", "fullName": "경기도 김포시", "region": "gg-gimpo", "group": "metro", "radiusKm": 24,
     "aliases": ["김포시", "구래", "장기", "운양", "사우", "풍무", "김포공항"], "center": [37.6153, 126.7156]},
    {"key": "goyang", "name": "고양·일산", "fullName": "경기도 고양시", "region": "gg-ilsan", "group": "metro", "radiusKm": 28,
     "aliases": ["고양", "일산", "고양시", "일산서구", "일산동구", "덕양구", "호수공원"], "center": [37.6584, 126.8320]},
    {"key": "seongnam", "name": "성남·분당", "fullName": "경기도 성남시 분당구", "region": "gg-bundang", "group": "metro", "radiusKm": 22,
     "aliases": ["성남", "분당", "성남시", "분당구", "판교", "야탑", "서현"], "center": [37.3595, 127.1052]},
    {"key": "yongin", "name": "용인", "fullName": "경기도 용인시", "region": "gg-yongin", "group": "metro", "radiusKm": 32,
     "aliases": ["용인시", "수지", "기흥", "죽전", "동백", "에버랜드"], "center": [37.2411, 127.1776]},
    {"key": "bucheon", "name": "부천", "fullName": "경기도 부천시", "region": "gg-bucheon", "group": "metro", "radiusKm": 16,
     "aliases": ["부천시", "상동", "역곡", "중동", "원종"], "center": [37.5034, 126.7660]},
    {"key": "hwaseong", "name": "화성·동탄", "fullName": "경기도 화성시", "region": "gg-dongtan", "group": "metro", "radiusKm": 32,
     "aliases": ["화성", "동탄", "화성시", "동탄신도시", "향남"], "center": [37.2040, 127.0720]},
    {"key": "hanam", "name": "하남", "fullName": "경기도 하남시", "region": "gg-hanam", "group": "metro", "radiusKm": 18,
     "aliases": ["하남시", "미사", "하남 스타필드", "위례"], "center": [37.5393, 127.2148]},
    {"key": "paju", "name": "파주", "fullName": "경기도 파주시", "region": "gg-paju", "group": "metro", "radiusKm": 32,
     "aliases": ["파주시", "운정", "헤이리", "문산", "금촌"], "center": [37.7600, 126.7800]},
    {"key": "anyang", "name": "안양·평촌", "fullName": "경기도 안양시 동안구", "region": "gg-anyang", "group": "metro", "radiusKm": 14,
     "aliases": ["안양시", "평촌", "동안구", "인덕원", "범계"], "center": [37.3943, 126.9567]},
    {"key": "namyangju", "name": "남양주·다산", "fullName": "경기도 남양주시", "region": "gg-namyangju", "group": "metro", "radiusKm": 30,
     "aliases": ["남양주시", "별내", "다산", "진접", "화도"], "center": [37.6360, 127.2165]},
    {"key": "ulsan", "name": "울산", "fullName": "울산광역시", "region": "ulsan", "group": "local", "radiusKm": 42,
     "aliases": ["울산광역시", "삼산", "태화강", "간절곶"], "center": [35.5396, 129.3114]},
    {"key": "changwon", "name": "창원", "fullName": "경상남도 창원시", "region": "changwon", "group": "local", "radiusKm": 38,
     "aliases": ["창원시", "마산", "진해", "상남동"], "center": [35.2280, 128.6811]},
    {"key": "cheongju", "name": "청주", "fullName": "충청북도 청주시", "region": "cheongju", "group": "local", "radiusKm": 32,
     "aliases": ["청주시", "성안길", "충대"], "center": [36.6424, 127.4890]},
    {"key": "cheonan", "name": "천안", "fullName": "충청남도 천안시", "region": "cheonan", "group": "local", "radiusKm": 32,
     "aliases": ["천안시", "신부동", "불당", "야우리"], "center": [36.8151, 127.1139]},
    {"key": "pohang", "name": "포항", "fullName": "경상북도 포항시", "region": "pohang", "group": "local", "radiusKm": 36,
     "aliases": ["포항시", "영일대", "구룡포", "죽도시장"], "center": [36.0190, 129.3435]},
    {"key": "chuncheon", "name": "춘천", "fullName": "강원특별자치도 춘천시", "region": "chuncheon", "group": "local", "radiusKm": 32,
     "aliases": ["춘천시", "소양강", "남산면", "닭갈비"], "center": [37.8813, 127.7298]},
    {"key": "sokcho", "name": "속초", "fullName": "강원특별자치도 속초시", "region": None, "group": "local", "radiusKm": 16,
     "aliases": ["속초시", "영랑호", "청초호", "설악산"], "center": [38.2070, 128.5918]},
]


def get(path, dest, force=False):
    if os.path.exists(dest) and not force:
        try:
            d = json.load(open(dest, encoding="utf-8"))
            if "error" not in d:
                return d, True
        except Exception:
            pass
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY is not set")
    last = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(BASE + path, headers={
                "Authorization": "Bearer " + key, "Accept": "application/json", "User-Agent": UA,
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
                wait = 14 + 10 * attempt
                try:
                    wait = max(wait, int(float(e.headers.get("Retry-After", "14"))) + 2)
                except Exception:
                    pass
                print(f"  429 {path} wait {wait}s", flush=True)
                time.sleep(min(wait, 50))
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
    force = "--force" in sys.argv
    plan = {}
    fetched = 0
    for c in CANDIDATES:
        key = c["key"]
        entry = {"key": key, "name": c["name"], "fullName": c["fullName"], "region": c["region"], "group": c["group"],
                 "radiusKm": c["radiusKm"], "aliases": c["aliases"], "center": c["center"], "questions": {}}
        if c["region"]:
            for cat in CATS:
                slug = f"{cat}--{c['region']}"
                h, was = get(f"/questions/{slug}/history?language=ko", os.path.join(HIST, slug + ".json"), force)
                if not was:
                    fetched += 1
                    time.sleep(1.3)
                pts = h.get("points")
                if not pts:
                    print(f"  - {slug}: none ({str(h.get('error') or h.get('code') or 'empty')[:40]})", flush=True)
                    continue
                weeks = sorted({p.get("week_start") for p in pts if p.get("week_start")})
                ents = len(h.get("entities", []))
                r, was2 = get(f"/questions/{slug}/results?language=ko", os.path.join(RES, slug + ".json"), force)
                if not was2:
                    fetched += 1
                    time.sleep(1.3)
                ok_models = sum(1 for x in r.get("responses", []) if x.get("status") == "ok")
                entry["questions"][cat] = {
                    "slug": slug, "text": (r.get("question") or {}).get("text", ""), "week_start": r.get("week_start"),
                    "entities": ents, "okModels": ok_models, "points": len(pts), "weeks": weeks[-3:],
                }
                print(f"  + {slug}: {entry['questions'][cat]['text']} ents={ents} ok={ok_models}/{len(r.get('responses', []))} pts={len(pts)} weeks={weeks[-2:]}", flush=True)
        plan[key] = entry
    os.makedirs(os.path.dirname(PLAN), exist_ok=True)
    with open(PLAN, "w", encoding="utf-8") as f:
        json.dump(plan, f, ensure_ascii=False, indent=1)
    print("plan written:", PLAN, "fetched:", fetched)
    for k, v in plan.items():
        print(f"  {k:10s} {v['name']:8s} region={str(v['region']):14s} Q={len(v['questions'])}")


if __name__ == "__main__":
    main()
