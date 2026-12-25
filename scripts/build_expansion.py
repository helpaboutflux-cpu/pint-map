#!/usr/bin/env python3
"""Build Pint's city expansion dataset (_build/expansion.json).

Honest sourcing rules:
  · Regions where GenRank API v2 has regional place questions (places-cafes/dining/
    study-cafes/campsites--{region}): real AI 6-model consensus + weekly movement
    are computed from /results and /history exactly like the original 11 cities.
    source = "genrank".
  · Regions without regional GenRank questions (e.g. 속초): no AI score/rank is
    invented. Real Kakao Local keyword-search places are collected and labelled
    "카카오맵 기준 인기 장소". source = "kakao", score/mentions stay empty.

Kakao Local search uses the public Velo Maps JavaScript app key (same key the
front-end SDK already ships). No secret is used or written.
"""
import collections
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
PLAN = os.path.join(ROOT, "_build", "regions_plan.json")
RES = os.path.join(ROOT, "_build", "raw", "results_exp")
HIST = os.path.join(ROOT, "_build", "raw", "history_exp")
KCACHE = os.path.join(ROOT, "_build", "kakao_exp.json")
POOL = os.path.join(ROOT, "_build", "kakao_pool.json")
OUT = os.path.join(ROOT, "_build", "expansion.json")
SNAP = os.path.join(ROOT, "src", "snapshot.json")

APP_KEY = "8485d7b6686ff4d131d8a85285714656"  # Kakao Developers Velo Maps JavaScript key (public SDK key)
KA = "sdk/1.4.0 os/web origin/https://helpaboutflux-cpu.github.io"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

CATS = ["places-cafes", "places-dining", "places-study-cafes", "places-campsites"]

CAT_META = {
    "places-cafes": ("places-cafes", "카페 및 베이커리", "카페", "cafe"),
    "places-dining": ("places-dining", "식당", "맛집", "dining"),
    "places-study-cafes": ("places-study-cafes", "스터디카페 및 독서실", "스터디카페", "study"),
    "places-campsites": ("places-campsites", "캠핑장 및 글램핑", "캠핑", "camp"),
    "places-travel-attractions": ("places-travel-attractions", "관광 명소", "명소", "attractions"),
    "places-cultural": ("places-cultural", "박물관 및 문화 명소", "문화", "cultural"),
}

TAGS_FOR = {
    "places-dining": ["혼밥", "모임"],
    "places-cafes": ["작업 카페", "데이트"],
    "places-study-cafes": ["작업 카페", "실내"],
    "places-campsites": ["모임"],
    "places-cultural": ["실내", "데이트"],
    "places-travel-attractions": [],
}
TAG_ORDER = ["혼밥", "작업 카페", "실내", "데이트", "모임"]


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


def kakao_get(path, params):
    u = "https://dapi.kakao.com" + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(u, headers={
        "Authorization": "KakaoAK " + APP_KEY, "KA": KA, "User-Agent": UA, "Accept": "application/json",
    })
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (429,) or e.code >= 500:
                time.sleep(3 * (attempt + 1))
                continue
            return {"error": f"HTTP_{e.code}", "documents": []}
        except Exception:  # noqa: BLE001
            time.sleep(1.5 * (attempt + 1))
    return {"error": "FAILED", "documents": []}


class KC:
    def __init__(self):
        self.data = {}
        if os.path.exists(KCACHE):
            try:
                self.data = json.load(open(KCACHE, encoding="utf-8"))
            except Exception:
                self.data = {}
        self.dirty = 0

    def search(self, key, query, x, y, size=5, sort="distance", radius=None):
        if key in self.data:
            return self.data[key]
        params = {"query": query, "size": size, "sort": sort}
        if x is not None and y is not None:
            params["x"] = x
            params["y"] = y
        if radius:
            params["radius"] = radius
        res = kakao_get("/v2/local/search/keyword.json", params)
        self.data[key] = res.get("documents", []) if "error" not in res else []
        self.dirty += 1
        time.sleep(0.09)
        if self.dirty % 25 == 0:
            self.save()
        return self.data[key]

    def save(self):
        os.makedirs(os.path.dirname(KCACHE), exist_ok=True)
        with open(KCACHE, "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False)
        self.dirty = 0


def pick(place_name, lat, lon, docs, max_km):
    pn = norm(place_name)
    best = None
    for d in docs or []:
        try:
            dlat = float(d["y"]); dlon = float(d["x"])
        except Exception:
            continue
        km = hav(lat, lon, dlat, dlon)
        cn = norm(d.get("place_name", ""))
        if not cn:
            continue
        sim = difflib.SequenceMatcher(None, pn, cn).ratio()
        exact = pn == cn
        contained = pn in cn or cn in pn
        if not contained and sim < 0.72:
            continue
        if km > max_km and not (sim >= 0.9 and km <= max_km * 1.6):
            continue
        rank = (0 if exact else (1 if contained else 2), round(km, 2), -sim)
        if best is None or rank < best[0]:
            best = (rank, d, km, sim, exact)
    return best


def dong_of(address):
    m = re.search(r"([가-힣]{1,5}(?:동|읍|면|가))\s", str(address or "") + " ")
    if not m:
        return None
    d = m.group(1)
    if len(d) <= 6 and d not in ("시청앞",):
        return d
    return None


def match_entity(kc, city_key, name, center, radius_km):
    lat, lon = center
    q = clean_query(name)
    docs = kc.search(f"{city_key}:pick:{q}", q, lon, lat, size=8, sort="distance")
    best = pick(name, lat, lon, docs, max(radius_km, 8))
    if best is None:
        docs = kc.search(f"{city_key}:pick2:{q}", q, lon, lat, size=8, sort="accuracy")
        best = pick(name, lat, lon, docs, max(radius_km, 8))
    if best is None:
        return None
    _, d, km, sim, exact = best
    return {
        "id": str(d.get("id")), "place_name": d.get("place_name", ""),
        "phone": d.get("phone", ""), "roadAddress": d.get("road_address_name", ""),
        "address": d.get("address_name", ""), "category": d.get("category_name", ""),
        "placeUrl": "https://place.map.kakao.com/" + str(d.get("id")),
        "lat": float(d["y"]), "lon": float(d["x"]), "distanceM": int(round(km * 1000)),
        "sim": round(sim, 3), "exact": exact,
    }


def kakao_cat(category_name):
    c = str(category_name or "")
    if "스터디카페" in c or "독서실" in c:
        return "places-study-cafes"
    if "카페" in c or "커피" in c or "제과" in c or "베이커리" in c or "디저트" in c or "다방" in c:
        return "places-cafes"
    if "음식점" in c or "주점" in c or "호프" in c or "술집" in c or "바(" in c:
        return "places-dining"
    if "문화" in c or "미술관" in c or "박물관" in c or "공연" in c or "도서관" in c:
        return "places-cultural"
    if "관광" in c or "명소" in c or "공원" in c or "해변" in c or "자연" in c or "유원지" in c or "테마" in c or "종교" in c:
        return "places-travel-attractions"
    return None


def summarize_question(slug, raw):
    """Port of CourseMate summarize_question (consensus over the 6 AI models)."""
    mname = {m["model_id"]: m["name"] for m in raw.get("models", [])}
    stats = collections.OrderedDict()
    for r in raw.get("responses", []):
        ents = r.get("entities", []) or []
        for e in ents:
            k = e["id"]
            if k not in stats:
                stats[k] = {"id": e["id"], "slug": e.get("slug"), "name": e["name"], "mentions": 0, "rank1": 0,
                            "ranks": [], "pickModels": [], "rank1Models": []}
            st = stats[k]
            if e.get("rank") == 1 and r.get("model_id") not in st["rank1Models"]:
                st["rank1"] += 1
                st["rank1Models"].append(mname.get(r.get("model_id"), r.get("model_id")))
        for e in ents:
            st = stats[e["id"]]
            mn = mname.get(r.get("model_id"), r.get("model_id"))
            if mn not in st["pickModels"]:
                st["mentions"] += 1
                st["pickModels"].append(mn)
                st["ranks"].append(e.get("rank") or 99)
    consensus = []
    for st in stats.values():
        mr = sum(st["ranks"]) / len(st["ranks"]) if st["ranks"] else 99
        consensus.append({
            "id": st["id"], "slug": st["slug"], "name": st["name"], "mentions": st["mentions"], "rank1": st["rank1"],
            "meanRank": round(mr, 2), "score": round(st["mentions"] * 10 + st["rank1"] * 15 - mr, 2),
            "pickModels": st["pickModels"], "rank1Models": st["rank1Models"], "bestRank": min(st["ranks"]) if st["ranks"] else None,
        })
    consensus.sort(key=lambda x: (-x["score"], x["meanRank"], x["name"]))
    return consensus


def citations_per_entity(raw):
    buckets = collections.defaultdict(dict)
    meta = {}
    for r in raw.get("responses", []):
        cits = r.get("citations") or []
        seen = set()
        for e in (r.get("entities") or []):
            eid = e["id"]
            if eid in seen or (e.get("rank") or 99) > 8:
                continue
            seen.add(eid)
            for c in cits:
                u = str(c.get("url") or "").strip()
                dom = str(c.get("domain") or "").strip().lower()
                if not u.startswith("http") or "genrank.com" in dom:
                    continue
                b = buckets[eid]
                b[u] = b.get(u, 0) + 1
                meta[u] = {"url": u, "domain": dom or "web", "title": re.sub(r"\s+", " ", str(c.get("title") or dom))[:86]}
    out = {}
    for eid, b in buckets.items():
        arr = []
        for u, cnt in sorted(b.items(), key=lambda kv: -kv[1])[:3]:
            m = dict(meta[u]); m["count"] = cnt; arr.append(m)
        out[eid] = arr
    return out


def load_history_weekly(hist_dir, models, week_cur, week_prev):
    cur_models = {m.get("id") or m.get("model_id") for m in models}
    out = {}
    for fn in sorted(os.listdir(hist_dir)):
        if not fn.endswith(".json"):
            continue
        slug = fn[:-5]
        d = json.load(open(os.path.join(hist_dir, fn), encoding="utf-8"))
        agg = collections.defaultdict(lambda: collections.defaultdict(lambda: {"mentions": 0, "ranks": [], "rank1": 0}))
        for p in d.get("points") or []:
            if p.get("model_id") not in cur_models:
                continue
            w = p.get("week_start")
            if w not in (week_cur, week_prev):
                continue
            eid = str(p.get("entity_id") or "")
            if not eid:
                continue
            if p.get("mentioned"):
                cell = agg[eid][w]
                cell["mentions"] += 1
                rk = p.get("rank")
                if isinstance(rk, (int, float)):
                    cell["ranks"].append(rk)
                    if rk == 1:
                        cell["rank1"] += 1

        def score_of(cell):
            if not cell or not cell["mentions"]:
                return None
            mr = sum(cell["ranks"]) / len(cell["ranks"]) if cell["ranks"] else 99
            return round(cell["mentions"] * 10 + cell["rank1"] * 15 - mr, 2), round(mr, 2)

        cur_rows, prev_rows = {}, {}
        for eid, byw in agg.items():
            sc = score_of(byw.get(week_cur))
            if sc:
                cur_rows[eid] = {"score": sc[0], "meanRank": sc[1], "mentions": byw[week_cur]["mentions"], "rank1": byw[week_cur]["rank1"]}
            sp = score_of(byw.get(week_prev))
            if sp:
                prev_rows[eid] = {"score": sp[0], "meanRank": sp[1], "mentions": byw[week_prev]["mentions"], "rank1": byw[week_prev]["rank1"]}
        cur_order = sorted(cur_rows, key=lambda e: (-cur_rows[e]["score"], cur_rows[e]["meanRank"]))
        prev_order = sorted(prev_rows, key=lambda e: (-prev_rows[e]["score"], prev_rows[e]["meanRank"]))
        cur_rank = {e: i + 1 for i, e in enumerate(cur_order)}
        prev_rank = {e: i + 1 for i, e in enumerate(prev_order)}
        qmap = {}
        for eid, c in cur_rows.items():
            short = eid.split("-")[0]
            pv = prev_rows.get(eid)
            rn, rp = cur_rank.get(eid), prev_rank.get(eid)
            qmap[short] = {
                "q": slug, "delta": round(c["score"] - (pv["score"] if pv else 0), 1),
                "rankNow": rn, "rankPrev": rp, "rankDelta": (rp - rn) if (rp and rn) else None,
                "isNew": pv is None, "mentions": c["mentions"], "prevMentions": (pv["mentions"] if pv else 0),
                "score": c["score"], "prevScore": (pv["score"] if pv else 0), "historySize": len(cur_order),
            }
        out[slug] = qmap
    return out


def slugify(s):
    s = re.sub(r"[^0-9a-zA-Z가-힣\s]", " ", str(s or "")).strip().lower()
    s = re.sub(r"\s+", "-", s)
    return s or "place"


def main():
    plan = json.load(open(PLAN, encoding="utf-8"))
    base = json.load(open(SNAP, encoding="utf-8"))
    week_cur = base["meta"]["week_start"]
    week_prev = base["meta"]["prev_week_start"]
    models = base["meta"]["models"]
    kc = KC()

    hist = load_history_weekly(HIST, models, week_cur, week_prev)

    # Resolve each candidate's center via Kakao (city hall) for accuracy
    for key, c in plan.items():
        if not c.get("region"):
            continue
        q = c["name"].split("·")[0] + "시청"
        docs = kc.search(f"center:{key}", q, None, None, size=3, sort="accuracy")
        if docs:
            try:
                lat = float(docs[0]["y"]); lon = float(docs[0]["x"])
                if hav(lat, lon, c["center"][0], c["center"][1]) < 25:
                    c["center"] = [round(lat, 5), round(lon, 5)]
            except Exception:
                pass

    cities = []
    places = []
    questions_out = {}
    stats = collections.Counter()
    used_slugs = set()
    seen_kids = set()

    for key, c in plan.items():
        qslugs = list(c.get("questions", {}).keys())
        city_places = []
        agg = {}
        for cat, qmeta in c.get("questions", {}).items():
            slug = qmeta["slug"]
            raw = json.load(open(os.path.join(RES, slug + ".json"), encoding="utf-8"))
            consensus = summarize_question(slug, raw)
            cits = citations_per_entity(raw)
            questions_out[slug] = {
                "text": (raw.get("question") or {}).get("text", ""), "cat": cat,
                "catName": CAT_META.get(cat, ("", cat, "", ""))[1], "region": key, "week_start": raw.get("week_start"),
                "domains": [], "cites": [],
            }
            hmap = hist.get(slug, {})
            # Same scope as the original 11 cities (CourseMate snapshot took the top 12
            # consensus places of each question).
            for e in consensus[:12]:
                if e["id"] not in agg:
                    agg[e["id"]] = {"name": e["name"], "slug": e.get("slug") or e["id"], "srcs": [], "cites": []}
                short_id = e["id"].split("-")[0]
                src = {"q": slug, "mentions": e["mentions"], "rank1": e["rank1"], "meanRank": e["meanRank"],
                       "bestRank": e["bestRank"], "models": e["pickModels"], "rank1Models": e["rank1Models"],
                       "score": e["score"], "cat": cat}
                agg[e["id"]]["srcs"].append(src)
                agg[e["id"]]["cites"] = cits.get(e["id"]) or agg[e["id"]]["cites"]
                tr = hmap.get(short_id)
                if tr and agg[e["id"]].get("trend") is None:
                    agg[e["id"]]["trend"] = tr
        for eid, a in agg.items():
            if not a["srcs"]:
                continue
            a["srcs"].sort(key=lambda s: (-s["mentions"], -s["score"], s["meanRank"]))
            best = a["srcs"][0]
            # Resolve coordinates with Kakao Local (needs to be inside the city radius)
            m = match_entity(kc, key, a["name"], c["center"], c["radiusKm"])
            if not m:
                stats["unmatched_entities"] += 1
                continue
            if m["id"] in seen_kids:
                continue
            seen_kids.add(m["id"])
            km_center = hav(m["lat"], m["lon"], c["center"][0], c["center"][1])
            if km_center > c["radiusKm"] * 1.35:
                stats["too_far"] += 1
                continue
            cat = best["cat"]
            ck, cn, cshort, cgrp = CAT_META[cat]
            trend = a.get("trend")
            badge = ""
            if trend:
                if trend.get("isNew"):
                    badge = "NEW"
                elif (trend.get("rankDelta") or 0) >= 1:
                    badge = "▲" + str(trend["rankDelta"])
            hot = bool(trend and (trend.get("isNew") or (trend.get("rankDelta") or 0) >= 1 or (trend.get("delta") or 0) >= 8))
            slug = a.get("slug") or f"{slugify(a['name'])}-{key}"
            if slug in used_slugs:
                slug = f"{slug}-{eid.split('-')[0][:6]}"
            used_slugs.add(slug)
            p = {
                "id": eid.split("-")[0], "slug": slug, "name": a["name"], "city": key, "cityName": c["name"],
                "hood": dong_of(m["address"]), "lat": round(m["lat"], 6), "lon": round(m["lon"], 6), "prec": "exact",
                "tags": TAGS_FOR.get(cat, []), "cat": ck, "catName": cn, "catShort": cshort, "catGroup": cgrp,
                "mentions": best["mentions"], "rank1": best["rank1"], "meanRank": best["meanRank"], "bestRank": best["bestRank"],
                "score": best["score"], "models": best["models"], "rank1Models": best["rank1Models"],
                "srcs": [{"q": s["q"], "mentions": s["mentions"], "rank1": s["rank1"], "meanRank": s["meanRank"], "bestRank": s["bestRank"], "models": s["models"]} for s in a["srcs"][:4]],
                "cites": a["cites"][:3], "citeLevel": "place" if a["cites"] else "question", "trend": trend, "badge": badge, "hot": hot,
                "kakao": {"id": m["id"], "placeUrl": m["placeUrl"], "phone": m["phone"], "roadAddress": m["roadAddress"],
                          "address": m["address"], "category": m["category"], "lat": m["lat"], "lon": m["lon"],
                          "distanceM": m["distanceM"], "exact": bool(m["exact"])},
                "source": "genrank",
            }
            city_places.append(p)

        if c.get("region") and city_places:
            # GenRank city
            city_places.sort(key=lambda x: (-x["score"], x["meanRank"] if x["meanRank"] is not None else 99, x["name"]))
            places.extend(city_places)
            stats["genrank_places"] += len(city_places)
            cities.append({
                "slug": key, "name": c["name"], "fullName": c["fullName"], "center": c["center"], "radiusKm": c["radiusKm"],
                "group": c["group"], "aliases": c["aliases"], "dataSource": "genrank",
                "count": len(city_places), "genrankCount": len(city_places), "kakaoCount": 0,
                "neighborhoods": build_hoods(city_places),
            })
            print(f"GENRANK {key:10s} places={len(city_places)} Q={len(qslugs)}", flush=True)
            continue

        # ---- Kakao-only city (no regional GenRank questions → honest Kakao Local places) ----
        pool = []
        pool_map = {}
        hour = 612
        cx, cy = c["radiusKm"], c["radiusKm"]
        name0 = c["name"].split("·")[0]
        queries = [
            ("places-dining", f"{name0} 맛집", 15), ("places-cafes", f"{name0} 카페", 15),
            ("places-travel-attractions", f"{name0} 관광명소", 15), ("places-travel-attractions", f"{name0} 가볼만한곳", 12),
            ("places-study-cafes", f"{name0} 스터디카페", 6),
        ]
        for cat_hint, q, size in queries:
            docs = kc.search(f"pool:{key}:{q}", q, c["center"][1], c["center"][0], size=size, sort="accuracy", radius=int(c["radiusKm"] * 1000))
            for i, d in enumerate(docs or []):
                try:
                    lat = float(d["y"]); lon = float(d["x"])
                except Exception:
                    continue
                kid = str(d.get("id"))
                if kid in pool_map:
                    continue
                if hav(lat, lon, c["center"][0], c["center"][1]) > c["radiusKm"] * 1.25:
                    continue
                cat = kakao_cat(d.get("category_name", ""))
                if not cat:
                    continue
                if cat_hint == "places-study-cafes" and cat != "places-study-cafes":
                    continue
                if cat_hint == "places-cafes" and cat != "places-cafes":
                    continue
                if cat_hint == "places-dining" and cat != "places-dining":
                    continue
                if cat_hint == "places-travel-attractions" and cat not in ("places-travel-attractions", "places-cultural"):
                    continue
                ck, cn, cshort, cgrp = CAT_META[cat]
                slug = f"{slugify(d.get('place_name'))}-{key}"
                if slug in used_slugs:
                    slug = f"{slug}-{kid[-4:]}"
                used_slugs.add(slug)
                seen_kids.add(kid)
                p = {
                    "id": "k" + kid[-7:], "slug": slug, "name": d.get("place_name", ""), "city": key, "cityName": c["name"],
                    "hood": dong_of(d.get("address_name", "")), "lat": round(lat, 6), "lon": round(lon, 6), "prec": "exact",
                    "tags": TAGS_FOR.get(cat, []), "cat": ck, "catName": cn, "catShort": cshort, "catGroup": cgrp,
                    "mentions": 0, "rank1": 0, "meanRank": None, "bestRank": None, "score": 0,
                    "models": [], "rank1Models": [], "srcs": [], "cites": [], "citeLevel": "none",
                    "trend": None, "badge": "", "hot": False,
                    "kakao": {"id": kid, "placeUrl": "https://place.map.kakao.com/" + kid, "phone": d.get("phone", ""),
                              "roadAddress": d.get("road_address_name", ""), "address": d.get("address_name", ""),
                              "category": d.get("category_name", ""), "lat": lat, "lon": lon,
                              "distanceM": int(round(hav(lat, lon, c["center"][0], c["center"][1]) * 1000)), "exact": True},
                    "source": "kakao", "kakaoRank": len(pool) + 1,
                }
                pool_map[kid] = p
                pool.append(p)
        places.extend(pool)
        stats["kakao_places"] += len(pool)
        cities.append({
            "slug": key, "name": c["name"], "fullName": c["fullName"], "center": c["center"], "radiusKm": c["radiusKm"],
            "group": c["group"], "aliases": c["aliases"], "dataSource": "kakao",
            "count": len(pool), "genrankCount": 0, "kakaoCount": len(pool),
            "neighborhoods": build_hoods(pool),
        })
        print(f"KAKAO   {key:10s} places={len(pool)} (no regional GenRank questions)", flush=True)

    kc.save()
    out = {"cities": cities, "places": places, "questions": questions_out,
           "meta": {"week_start": week_cur, "prev_week_start": week_prev,
                    "counts": {"cities": len(cities), "places": len(places), "genrankPlaces": stats["genrank_places"],
                               "kakaoPlaces": stats["kakao_places"], "questions": len(questions_out),
                               "genrankCities": sum(1 for c in cities if c["dataSource"] == "genrank"),
                               "kakaoCities": sum(1 for c in cities if c["dataSource"] == "kakao")}}}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("expansion written:", OUT, os.path.getsize(OUT) // 1024, "KB")
    print("stats:", dict(stats))
    print("cities:", [(c["slug"], c["count"], c["dataSource"]) for c in cities])


def build_hoods(places):
    hs = {}
    for p in places:
        if not p.get("hood"):
            continue
        h = hs.setdefault(p["hood"], {"n": 0, "lat": 0.0, "lon": 0.0})
        h["n"] += 1; h["lat"] += p["lat"]; h["lon"] += p["lon"]
    arr = []
    for lab, h in sorted(hs.items(), key=lambda kv: (-kv[1]["n"], kv[0]))[:12]:
        arr.append({"id": lab, "label": lab, "lat": round(h["lat"] / h["n"], 5), "lon": round(h["lon"] / h["n"], 5), "count": h["n"]})
    return arr


if __name__ == "__main__":
    main()
