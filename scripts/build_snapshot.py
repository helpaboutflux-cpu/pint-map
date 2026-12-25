#!/usr/bin/env python3
"""Build src/snapshot.json for Pint from verified GenRank data.

Inputs (all read-only from existing verified snapshots/caches):
  - /workspace/work/dot-trends/src/snapshot.json      places (coords, tags, consensus) + 85 questions
  - /workspace/work/coursemate/.cache/raw/*.json      GenRank API v2 responses (citations per entity)
  - _build/raw/history/*.json                         GenRank /questions/{slug}/history (weekly movement)
  - _build/raw/runs.json                              GenRank /runs (latest completed weeks)
  - _build/kakao_match.json                           Kakao Local keyword matches (place IDs, phone, address)
"""
import collections
import datetime
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "snapshot.json")
DOT = "/workspace/work/dot-trends/src/snapshot.json"
CM_RAW = "/workspace/work/coursemate/.cache/raw"
HIST = os.path.join(ROOT, "_build", "raw", "history")
RUNS = os.path.join(ROOT, "_build", "raw", "runs.json")
KAKAO = os.path.join(ROOT, "_build", "kakao_match.json")

CITY_ORDER = ["seoul", "busan", "jeju", "daegu", "incheon", "daejeon", "gangneung", "gyeongju", "jeonju", "yeosu", "suwon"]
CAT_SHORT = {
    "places-cafes": ("카페", "cafe"),
    "places-dining": ("맛집", "dining"),
    "places-study-cafes": ("스터디카페", "study"),
    "places-campsites": ("캠핑", "camp"),
    "places-travel-attractions": ("명소", "attractions"),
    "places-cultural": ("문화", "cultural"),
    "places-travel-parks": ("공원", "parks"),
    "places-travel-beaches": ("해변", "beaches"),
}


def clean(s, n=90):
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return s[:n]


def kst_now():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).replace(microsecond=0).isoformat()


def iso_week_label(d):
    y, w, _ = d.isocalendar()
    return f"{y}-{w:02d} 주"


def load_raw_citations():
    """question slug -> { entity_uuid: {url: {url,domain,title,count}}, "_q": {domain: count, cites: []} }"""
    out = {}
    if not os.path.isdir(CM_RAW):
        return out
    for fn in sorted(os.listdir(CM_RAW)):
        if not fn.endswith(".json"):
            continue
        if not (fn.startswith("res_") or fn.startswith("res2_") or fn.startswith("q_") or fn.startswith("pq_")):
            continue
        try:
            d = json.load(open(os.path.join(CM_RAW, fn), encoding="utf-8"))
        except Exception:
            continue
        q = d.get("question") or {}
        slug = q.get("slug")
        responses = d.get("responses")
        if not slug or not isinstance(responses, list):
            continue
        per = {}
        qurls = {}
        qdom = collections.Counter()
        meta_url = {}

        def add(bucket, c):
            u = str(c.get("url") or "").strip()
            dom = str(c.get("domain") or "").strip().lower().rstrip(".")
            if not u.startswith("http") or "genrank.com" in dom or "genrank.com" in u:
                return
            bucket[u] = bucket.get(u, 0) + 1
            meta_url[u] = {"url": u, "domain": dom or "web", "title": clean(c.get("title") or dom or u, 86)}

        for r in responses:
            if r.get("status") != "ok":
                continue
            cits = r.get("citations") or []
            for c in cits:
                add(qurls, c)
                dom = str(c.get("domain") or "").strip().lower().rstrip(".")
                if dom and "genrank.com" not in dom:
                    qdom[dom] += 1
            ents = [e for e in (r.get("entities") or []) if isinstance(e.get("rank"), (int, float)) and e["rank"] <= 5]
            seen = set()
            for e in ents:
                eid = e.get("id")
                if not eid or eid in seen:
                    continue
                seen.add(eid)
                b = per.setdefault(eid, {})
                for c in cits:
                    add(b, c)

        def top(bucket, n):
            arr = []
            for u, cnt in sorted(bucket.items(), key=lambda kv: (-kv[1], meta_url[kv[0]]["domain"]))[:n]:
                m = dict(meta_url[u]); m["count"] = cnt; arr.append(m)
            return arr

        out[slug] = {
            "per": {eid.split("-")[0]: top(b, 3) for eid, b in per.items() if b},
            "cites": top(qurls, 4),
            "domains": [{"domain": d, "count": c} for d, c in qdom.most_common(6)],
        }
    return out


def load_history_weekly(models, week_cur, week_prev):
    """question slug -> { shortEntityId: {cur:{score,mentions,rank,rank1,meanRank}, prev:{...}, delta, rankDelta, isNew} }"""
    cur_models = {m["id"] for m in models}
    out = {}
    for fn in sorted(os.listdir(HIST)):
        if not fn.endswith(".json"):
            continue
        slug = fn[:-5]
        d = json.load(open(os.path.join(HIST, fn), encoding="utf-8"))
        pts = d.get("points") or []
        agg = collections.defaultdict(lambda: collections.defaultdict(lambda: {"mentions": 0, "ranks": [], "rank1": 0}))
        for p in pts:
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

        cur_rows = {}
        prev_rows = {}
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
            is_new = pv is None
            rn = cur_rank.get(eid)
            rp = prev_rank.get(eid)
            delta = round(c["score"] - (pv["score"] if pv else 0), 1)
            rank_delta = (rp - rn) if (rp and rn) else None
            qmap[short] = {
                "q": slug, "delta": delta, "rankNow": rn, "rankPrev": rp, "rankDelta": rank_delta,
                "isNew": is_new, "mentions": c["mentions"], "prevMentions": (pv["mentions"] if pv else 0),
                "score": c["score"], "prevScore": (pv["score"] if pv else 0),
                "historySize": len(cur_order),
            }
        out[slug] = qmap
    return out


def main():
    snap = json.load(open(DOT, encoding="utf-8"))
    meta_dot = snap["meta"]
    models = meta_dot.get("models", [])
    runs = json.load(open(RUNS, encoding="utf-8")) if os.path.exists(RUNS) else {"runs": []}
    done = sorted([r for r in runs.get("runs", []) if r.get("language") == "ko" and r.get("status") == "completed" and r.get("week_start")],
                  key=lambda r: r["week_start"], reverse=True)
    week_cur = done[0]["week_start"] if done else meta_dot["week_start"]
    week_prev = done[1]["week_start"] if len(done) > 1 else meta_dot.get("prev_week_start")
    dcur = datetime.date.fromisoformat(week_cur)
    week_label = iso_week_label(dcur + datetime.timedelta(days=6))
    edition_label = f"{week_label} · {week_cur} 에디션"

    cites_by_q = load_raw_citations()
    hist = load_history_weekly(models, week_cur, week_prev)
    kakao = json.load(open(KAKAO, encoding="utf-8")) if os.path.exists(KAKAO) else {}

    pl = snap["places"]
    qmeta = pl["questions"]
    cats = pl["categories"]
    regions = {r["slug"]: r for r in pl["regions"]}

    categories = {}
    for k, v in cats.items():
        short, grp = CAT_SHORT.get(k, (v.get("name", k), "other"))
        categories[k] = {"key": k, "name": v.get("name", ""), "short": short, "group": grp}

    questions = {}
    for slug, q in qmeta.items():
        cq = cites_by_q.get(slug, {})
        questions[slug] = {
            "text": q.get("text", ""), "cat": q.get("cat"), "catName": q.get("catName"),
            "region": q.get("region"), "week_start": q.get("week_start") or week_cur,
            "domains": cq.get("domains") or q.get("citedDomains") or [],
            "cites": cq.get("cites") or [],
        }

    places = []
    stats = collections.Counter()
    for p in pl["places"]:
        cat = p["cat"]
        short, grp = CAT_SHORT.get(cat, (p.get("catName", ""), "other"))
        best_q = (p.get("srcs") or [{}])[0].get("q") or ""
        # citations for this entity in the best source question
        cq = cites_by_q.get(best_q, {})
        cites = (cq.get("per") or {}).get(p["id"]) or []
        cite_level = "place" if cites else "question"
        if not cites:
            cites = cq.get("cites") or []
        # weekly trend from best source question that has history for this entity
        trend = None
        for s in (p.get("srcs") or []):
            t = (hist.get(s.get("q")) or {}).get(p["id"])
            if t:
                trend = t
                break
        badge = ""
        if trend:
            if trend["isNew"]:
                badge = "NEW"
            elif trend.get("rankDelta") and trend["rankDelta"] >= 1:
                badge = "▲" + str(trend["rankDelta"])
        hot = bool(trend and (trend["isNew"] or (trend.get("rankDelta") or 0) >= 1 or trend["delta"] >= 8))

        kmatch = kakao.get(p["id"])
        kakao_obj = None
        if kmatch:
            kakao_obj = {
                "id": str(kmatch["id"]), "placeUrl": kmatch.get("placeUrl") or ("https://place.map.kakao.com/" + str(kmatch["id"])),
                "phone": kmatch.get("phone") or "", "roadAddress": kmatch.get("roadAddress") or "",
                "address": kmatch.get("address") or "", "category": kmatch.get("category") or "",
                "lat": kmatch.get("lat"), "lon": kmatch.get("lon"), "distanceM": kmatch.get("distanceM", 0),
                "exact": bool(kmatch.get("exact")),
            }
            stats["kakaoMatched"] += 1
        mentions = p.get("mentions", 0)
        rank1 = p.get("rank1", 0)
        mean_rank = p.get("meanRank", 99)
        score = round(mentions * 10 + rank1 * 15 - mean_rank, 2) if mentions else 0
        if badge:
            stats["badged"] += 1
        if trend:
            stats["trend"] += 1
        if hot:
            stats["hot"] += 1
        places.append({
            "id": p["id"], "slug": p["slug"], "name": p["name"], "city": p["city"],
            "cityName": (regions.get(p["city"]) or {}).get("name", p["city"]),
            "hood": p.get("hood"), "lat": p["lat"], "lon": p["lon"], "prec": p.get("prec", "neighborhood"),
            "tags": p.get("tags", []), "cat": cat, "catName": p.get("catName", ""), "catShort": short, "catGroup": grp,
            "mentions": mentions, "rank1": rank1, "meanRank": mean_rank, "bestRank": p.get("bestRank", 99), "score": score,
            "models": p.get("models", []), "rank1Models": p.get("rank1Models", []),
            "srcs": [{"q": s.get("q"), "mentions": s.get("mentions", 0), "rank1": s.get("rank1", 0), "meanRank": s.get("meanRank", 99),
                      "bestRank": s.get("bestRank", 99), "models": s.get("models", [])} for s in (p.get("srcs") or [])[:4]],
            "cites": cites[:3], "citeLevel": cite_level,
            "trend": trend, "badge": badge, "hot": hot,
            "kakao": kakao_obj,
        })

    city_rank = {c: i for i, c in enumerate(CITY_ORDER)}
    places.sort(key=lambda x: (city_rank.get(x["city"], 99), 0 if x["badge"] == "NEW" else 1, -x["mentions"], x["meanRank"], x["name"]))

    cities = []
    for slug in CITY_ORDER:
        r = regions.get(slug)
        if not r:
            continue
        cities.append({
            "slug": slug, "name": r.get("name", slug), "fullName": r.get("fullName", r.get("name", slug)),
            "center": r.get("center"), "radiusKm": r.get("radiusKm", 30),
            "count": sum(1 for x in places if x["city"] == slug),
            "neighborhoods": [{"id": h["id"], "label": h["label"], "lat": h["lat"], "lon": h["lon"], "count": h["count"]}
                              for h in (r.get("neighborhoods") or [])],
        })

    out = {
        "meta": {
            "api_version": "v2", "methodology_version": meta_dot.get("methodology_version", "7.2"),
            "week_start": week_cur, "prev_week_start": week_prev, "week_label": week_label, "edition_label": edition_label,
            "generated_at": kst_now(), "source": "GenRank.com", "source_base": "https://www.genrank.com/ko-kr",
            "models": models,
            "counts": {
                "places": len(places), "cities": len(cities), "questions": len(questions),
                "categories": len(categories), "citations": sum(len(q["cites"]) for q in questions.values()),
                "kakaoMatched": stats["kakaoMatched"], "trend": stats["trend"], "badged": stats["badged"], "hot": stats["hot"],
            },
        },
        "cities": cities,
        "categories": categories,
        "questions": questions,
        "places": places,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    size = os.path.getsize(OUT)
    print(f"snapshot written: {OUT} ({size/1024:.0f} KB)")
    print("edition:", edition_label, "prev:", week_prev)
    print("counts:", json.dumps(out["meta"]["counts"], ensure_ascii=False))
    print("places by city:", dict(collections.Counter(x["city"] for x in places)))
    print("places by cat:", dict(collections.Counter(x["cat"] for x in places)))
    print("badged sample:", [(x["name"], x["badge"], x["trend"]["delta"]) for x in places if x["badge"]][:12])
    print("cites sample:", [c["domain"] for c in (next((x["cites"] for x in places if x["cites"]), []) or [])])
    print("kakao exact:", sum(1 for x in places if x["kakao"] and x["kakao"]["exact"]), "/ matched", stats["kakaoMatched"])


if __name__ == "__main__":
    main()
