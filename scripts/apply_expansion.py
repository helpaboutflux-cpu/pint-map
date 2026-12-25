#!/usr/bin/env python3
"""Apply the city expansion (domestic GenRank/Kakao + overseas) onto Pint's base snapshot.

Base snapshot (the original 11 cities, 1,001 places) is preserved at
_build/base_snapshot.json on the first run, so this script is idempotent.
"""
import collections
import datetime
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = os.path.join(ROOT, "src", "snapshot.json")
BASE = os.path.join(ROOT, "_build", "base_snapshot.json")
EXP = os.path.join(ROOT, "_build", "expansion.json")
OVS = os.path.join(ROOT, "_build", "overseas.json")

DOMESTIC_ORDER = [
    "seoul", "incheon", "suwon", "gimpo", "goyang", "seongnam", "yongin", "bucheon", "hwaseong", "hanam", "paju",
    "anyang", "namyangju", "busan", "daegu", "daejeon", "jeju", "gangneung", "gyeongju", "jeonju", "yeosu",
    "ulsan", "changwon", "cheongju", "cheonan", "pohang", "chuncheon", "sokcho",
]
GROUP_OF = {"seoul": "seoul"}
for k in ["incheon", "suwon", "gimpo", "goyang", "seongnam", "yongin", "bucheon", "hwaseong", "hanam", "paju", "anyang", "namyangju"]:
    GROUP_OF[k] = "metro"
for k in ["busan", "daegu", "daejeon", "jeju", "gangneung", "gyeongju", "jeonju", "yeosu", "ulsan", "changwon", "cheongju", "cheonan", "pohang", "chuncheon", "sokcho"]:
    GROUP_OF[k] = "local"


def kst_now():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).replace(microsecond=0).isoformat()


def main():
    if not os.path.exists(BASE):
        json.dump(json.load(open(SNAP, encoding="utf-8")), open(BASE, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    base = json.load(open(BASE, encoding="utf-8"))
    exp = json.load(open(EXP, encoding="utf-8"))
    ovs = json.load(open(OVS, encoding="utf-8"))

    base_city = {c["slug"]: c for c in base["cities"]}
    base_places = base["places"]
    existing_kids = {p["kakao"]["id"] for p in base_places if p.get("kakao")}
    existing_slugs = {p["slug"] for p in base_places}
    existing_ids = {p["id"] for p in base_places}

    # 1) annotate the original 11 cities
    cities = []
    for c in base["cities"]:
        c2 = dict(c)
        c2["group"] = GROUP_OF.get(c["slug"], "local")
        c2["dataSource"] = "genrank"
        c2["overseas"] = False
        c2["genrankCount"] = c2.get("count", 0)
        c2["kakaoCount"] = 0
        cities.append(c2)
    city_by = {c["slug"]: c for c in cities}

    # 2) base places get source
    places = []
    for p in base_places:
        p2 = dict(p)
        p2.setdefault("source", "genrank")
        places.append(p2)

    # 3) domestic expansion (skip duplicates of already-present Kakao places / slugs / ids)
    skipped = 0
    for p in exp["places"]:
        kid = (p.get("kakao") or {}).get("id")
        if kid and kid in existing_kids:
            skipped += 1
            continue
        if p["slug"] in existing_slugs:
            p = dict(p); p["slug"] = p["slug"] + "-" + p["id"][:4]
        if p["id"] in existing_ids:
            p = dict(p); p["id"] = p["id"][:6] + "x"
        if kid:
            existing_kids.add(kid)
        existing_slugs.add(p["slug"]); existing_ids.add(p["id"])
        places.append(p)
    for c in exp["cities"]:
        city_by[c["slug"]] = c

    # 4) overseas
    for c in ovs["cities"]:
        city_by[c["slug"]] = c
    for p in ovs["places"]:
        places.append(p)

    questions = dict(base["questions"])
    questions.update(exp["questions"])
    questions.update(ovs["questions"])

    order = DOMESTIC_ORDER + [c["slug"] for c in ovs["cities"]]
    cities_out = [city_by[s] for s in order if s in city_by]
    # any city not in the fixed order (shouldn't happen)
    for c in cities:
        if c["slug"] not in order:
            cities_out.append(c)

    # recount from actual places
    cnt = collections.Counter(p["city"] for p in places)
    for c in cities_out:
        c["count"] = cnt.get(c["slug"], 0)
        if c.get("dataSource") == "genrank":
            c["genrankCount"] = sum(1 for p in places if p["city"] == c["slug"] and p.get("source") != "kakao")
            c["kakaoCount"] = sum(1 for p in places if p["city"] == c["slug"] and p.get("source") == "kakao")
        elif c.get("dataSource") == "kakao":
            c["genrankCount"] = 0
            c["kakaoCount"] = c["count"]

    meta = dict(base["meta"])
    counts = dict(meta.get("counts", {}))
    counts.update({
        "places": len(places), "cities": len(cities_out), "questions": len(questions),
        "cakaoMatched": None,
        "kakaoMatched": sum(1 for p in places if p.get("kakao")),
        "trend": sum(1 for p in places if p.get("trend")),
        "badged": sum(1 for p in places if p.get("badge")),
        "hot": sum(1 for p in places if p.get("hot")),
        "domesticCities": sum(1 for c in cities_out if not c.get("overseas")),
        "overseasCities": sum(1 for c in cities_out if c.get("overseas")),
        "genrankCities": sum(1 for c in cities_out if c.get("dataSource") == "genrank"),
        "kakaoCities": sum(1 for c in cities_out if c.get("dataSource") == "kakao"),
        "wikidataCities": sum(1 for c in cities_out if c.get("dataSource") == "wikidata"),
        "genrankPlaces": sum(1 for p in places if p.get("source") == "genrank"),
        "kakaoPlaces": sum(1 for p in places if p.get("source") == "kakao"),
        "overseasPlaces": sum(1 for p in places if p.get("source") == "overseas"),
        "citations": sum(len(q.get("cites") or []) for q in questions.values()),
    })
    counts.pop("cakaoMatched", None)
    meta["counts"] = counts
    meta["generated_at"] = kst_now()

    out = {"meta": meta, "cities": cities_out, "categories": base["categories"], "questions": questions, "places": places}
    with open(SNAP, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("snapshot written:", SNAP, round(os.path.getsize(SNAP) / 1024), "KB", "skipped dup", skipped)
    print("cities:", len(cities_out), "places:", len(places), "questions:", len(questions))
    print("counts:", json.dumps(counts, ensure_ascii=False))
    print("by city:", dict(cnt))


if __name__ == "__main__":
    main()
