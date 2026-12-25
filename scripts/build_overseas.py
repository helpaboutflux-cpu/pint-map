#!/usr/bin/env python3
"""Build Pint's overseas travel-city dataset (_build/overseas.json).

Honest sourcing:
  · City-level: GenRank API v2 overseas travel questions that are measured every week
    (여행하기 가장 좋은 도시는? / 요즘 뜨는 여행지 어디야? / 해외 한 달 살기 좋은 도시
    어디야? / 세계 최고의 여행지는 어디인가?) — real AI 6-model consensus, no invented
    scores.
  · Places: no city-specific GenRank place questions exist for overseas cities, so no
    AI score/rank is fabricated. Places are real Wikidata items (tourist attractions,
    museums, parks) located inside the city box that have a Korean Wikipedia article,
    ordered by the number of Wikipedia language editions (a factual count, shown as is).
    Coordinates and the Korean article URL come straight from Wikidata.
"""
import collections
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_build", "raw", "overseas")
WD_DIR = os.path.join(RAW, "wd")
OUT = os.path.join(ROOT, "_build", "overseas.json")
UA = "PintMap/1.0 (https://pint-map.helpaboutflux.workers.dev)"

# key, name, fullName, country, center [lat,lon], bbox [w,s,e,n], qid, aliases, radiusKm
OVERSEAS = [
    {"key": "tokyo", "name": "도쿄", "fullName": "일본 도쿄도", "country": "일본", "center": [35.6812, 139.7671],
     "bbox": [139.55, 35.55, 139.93, 35.82], "qid": "Q1490", "aliases": ["도쿄"], "radiusKm": 20},
    {"key": "osaka", "name": "오사카", "fullName": "일본 오사카부 오사카시", "country": "일본", "center": [34.6937, 135.5023],
     "bbox": [135.40, 34.60, 135.62, 34.78], "qid": "Q35765", "aliases": ["오사카"], "radiusKm": 18},
    {"key": "fukuoka", "name": "후쿠오카", "fullName": "일본 후쿠오카현 후쿠오카시", "country": "일본", "center": [33.5904, 130.4017],
     "bbox": [130.28, 33.50, 130.55, 33.72], "qid": "Q26600", "aliases": ["후쿠오카"], "radiusKm": 18},
    {"key": "kyoto", "name": "교토", "fullName": "일본 교토부 교토시", "country": "일본", "center": [35.0116, 135.7681],
     "bbox": [135.62, 34.85, 135.90, 35.12], "qid": "Q34600", "aliases": ["교토"], "radiusKm": 18},
    {"key": "taipei", "name": "타이베이", "fullName": "대만 타이베이시", "country": "대만", "center": [25.0330, 121.5654],
     "bbox": [121.42, 24.94, 121.68, 25.16], "qid": "Q1867", "aliases": ["타이베이"], "radiusKm": 16},
    {"key": "bangkok", "name": "방콕", "fullName": "태국 방콕", "country": "태국", "center": [13.7563, 100.5018],
     "bbox": [100.30, 13.60, 100.72, 13.92], "qid": "Q1861", "aliases": ["방콕"], "radiusKm": 22},
    {"key": "danang", "name": "다낭", "fullName": "베트남 다낭", "country": "베트남", "center": [16.0544, 108.2022],
     "bbox": [107.94, 15.92, 108.36, 16.20], "qid": "Q25282", "aliases": ["다낭"], "radiusKm": 22},
    {"key": "singapore", "name": "싱가포르", "fullName": "싱가포르", "country": "싱가포르", "center": [1.3521, 103.8198],
     "bbox": [103.58, 1.16, 104.10, 1.50], "qid": "Q334", "aliases": ["싱가포르"], "radiusKm": 20},
    {"key": "hongkong", "name": "홍콩", "fullName": "중화인민공화국 홍콩", "country": "홍콩", "center": [22.3193, 114.1694],
     "bbox": [113.83, 22.13, 114.45, 22.57], "qid": "Q8646", "aliases": ["홍콩"], "radiusKm": 22},
    {"key": "paris", "name": "파리", "fullName": "프랑스 파리", "country": "프랑스", "center": [48.8566, 2.3522],
     "bbox": [2.20, 48.80, 2.47, 48.92], "qid": "Q90", "aliases": ["파리"], "radiusKm": 16},
    {"key": "london", "name": "런던", "fullName": "영국 런던", "country": "영국", "center": [51.5072, -0.1276],
     "bbox": [-0.33, 51.40, 0.12, 51.62], "qid": "Q84", "aliases": ["런던"], "radiusKm": 20},
    {"key": "newyork", "name": "뉴욕", "fullName": "미국 뉴욕", "country": "미국", "center": [40.7128, -74.0060],
     "bbox": [-74.12, 40.62, -73.84, 40.88], "qid": "Q60", "aliases": ["뉴욕"], "radiusKm": 20},
]

CITY_QUESTIONS = [
    "cities-visit-travelers-ko",
    "travel-best-general",
    "cities-best-general-2",
    "travel-destinations-world-ko",
]
LANDMARK_Q = "landmarks-must-see-travelers-ko"

TYPE_QUERIES = [
    ("places-travel-attractions", "관광 명소", "명소", "attractions", "Q570116"),
    ("places-cultural", "박물관 및 문화 명소", "문화", "cultural", "Q33506"),
    ("places-travel-parks", "공원", "공원", "parks", "Q22698"),
]


def norm(s):
    return re.sub(r"\s+", "", str(s or "")).lower()


def slugify(s):
    s = re.sub(r"[^0-9a-zA-Z가-힣\s]", " ", str(s or "")).strip().lower()
    s = re.sub(r"\s+", "-", s)
    return s or "place"


def http_json(url, timeout=70, headers=None, data=None):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": UA, "Accept": "application/json"}, data=data)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def sparql(q, tries=3):
    u = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q})
    last = None
    for i in range(tries):
        try:
            d = http_json(u, timeout=80, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
            return d["results"]["bindings"]
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(3 * (i + 1))
    print("  SPARQL FAIL", last, flush=True)
    return []


def wd_query(key, qid, type_key, type_cat):
    w, s, e, n = {"tokyo": (139.55, 35.55, 139.93, 35.82)}.get(key, (None, None, None, None))
    # filled by caller through bbox param instead
    raise RuntimeError("unused")


def fetch_wd_generic(c):
    """Fallback for cities where the typed queries are sparse (e.g. Bangkok, Da Nang):
    top Korean-Wikipedia items inside the box by sitelink count, kept only when their
    Wikidata instance types look like places/sights (temple, palace, museum, bridge…)."""
    w, s, e, n = c["bbox"]
    q = f'''SELECT ?item ?itemLabel ?coord ?koArticle ?sitelinks (GROUP_CONCAT(DISTINCT ?tl; separator="|") AS ?types) WHERE {{
  SERVICE wikibase:box {{
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerWest "Point({w} {s})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerEast "Point({e} {n})"^^geo:wktLiteral .
  }}
  ?item wikibase:sitelinks ?sitelinks .
  ?koArticle schema:about ?item ; schema:isPartOf <https://ko.wikipedia.org/> .
  OPTIONAL {{ ?item wdt:P31 ?t . ?t rdfs:label ?tl . FILTER(lang(?tl) IN ("ko","en")) }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "ko,en". }}
}} GROUP BY ?item ?itemLabel ?coord ?koArticle ?sitelinks ORDER BY DESC(?sitelinks) LIMIT 90'''
    bs = sparql(q)
    print(f"  {c['key']:9s} generic -> {len(bs)} rows", flush=True)
    return bs


GOOD_TYPES = ["유적", "왕궁", "궁전", "사원", "사찰", "신전", "교회", "성당", "박물관", "미술관", "마천루", "고층", "탑", "타워", "기념물", "공원", "정원", "시장", "거리", "동네", "광장", "다리", "해변", "섬", "온천", "동물원", "식물원", "극장", "공연장", "유원지", "테마", "리조트", "전망대", "유네스코", "유산", "역사", "성곽", "성문", "불상", "동굴", "산봉우리", "산",
              "temple", "wat", "shrine", "church", "cathedral", "museum", "park", "tower", "bridge", "market", "street", "distri", "neighbo", "castle", "palace", "monument", "garden", "zoo", "theatre", "theater", "attraction", "ruins", "beach", "mountain", "island", "skyscraper", "observation", "resort", "amusement", "historic"]
BAD_TYPES = ["행정 구역", "도시", "대학교", "대학", "연구", "공항", "철도역", "지하철", "도로", "고속도로", "사건", "테러", "시위", "폭탄", "기업", "은행", "증권", "자연어", "나라", "왕조", "지리", "질병", "항구", "선거", "대회", "시즌", "노선", "철도", "주권국", "공산주의", "옛 나라", "지방", "행정", "시청", "재판소", "대사관", "병원", "학교", "기관", "단체", "사업", "서비스", "음악", "소프트웨어", "웹사이트",
            "특별구", "일본의 군", "district", "대만 구", "전례주", "ceremonial", "colonial", "empire", "제국", "historical", "옛 지역", "circuit", "서킷", "보도육교", "footbridge", "unparished", "county", "금융 센터", "financial"]


JUNK_NAMES = {"대영제국", "시티오브런던", "도시마구", "가스야군", "반차오구", "신이구", "빠툼완", "방교", "마리나 베이 시가지 서킷",
              "도쿄 증권거래소", "방나 고속도로", "응우하인선", "싱가포르섬", "홍콩섬", "란터우섬"}


def is_junk(it):
    if it.get("name") in JUNK_NAMES:
        return True
    t = it.get("types") or ""
    if t and any(k.lower() in t.lower() for k in ["특별구", "일본의 군", "district", "대만 구", "전례주", "ceremonial", "colonial", "empire", "제국", "historical", "circuit", "보도육교", "footbridge", "금융 센터"]):
        return True
    return False


def generic_items(c, bs):
    items = {}
    for b in bs:
        types = b.get("types", {}).get("value", "")
        tl = types.lower()
        if not any(k in types for k in GOOD_TYPES):
            continue
        if any(k in types or k in tl for k in BAD_TYPES) and not any(k in types for k in ["박물관", "미술관", "마천루", "왕궁", "기념물", "사원", "사찰", "교회", "성당", "공원", "시장", "거리", "동네", "다리", "유적", "타워", "탑", "temple", "museum", "palace", "tower", "bridge", "park", "market", "street", "church", "cathedral", "monument", "attraction", "ruins"]):
            continue
        qid_item = b["item"]["value"].rsplit("/", 1)[-1]
        if qid_item in items:
            continue
        try:
            m = re.match(r"Point\(([-\d.]+) ([\d.]+)\)", b["coord"]["value"])
            lon, lat = float(m.group(1)), float(m.group(2))
            sl = int(b["sitelinks"]["value"])
        except Exception:
            continue
        w, s, e, n = c["bbox"]
        if not (w <= lon <= e and s <= lat <= n):
            continue
        if len(b["itemLabel"]["value"]) <= 1:
            continue
        # category from type keywords
        if any(k in types for k in ["박물관", "미술관", "museum"]):
            cat, catName, catShort, catGroup = "places-cultural", "박물관 및 문화 명소", "문화", "cultural"
        elif any(k in types for k in ["공원", "정원", "park", "garden"]):
            cat, catName, catShort, catGroup = "places-travel-parks", "공원", "공원", "parks"
        elif any(k in types for k in ["교회", "성당", "사원", "사찰", "church", "cathedral", "temple", "shrine"]):
            cat, catName, catShort, catGroup = "places-cultural", "박물관 및 문화 명소", "문화", "cultural"
        else:
            cat, catName, catShort, catGroup = "places-travel-attractions", "관광 명소", "명소", "attractions"
        items[qid_item] = {
            "qid": qid_item, "name": b["itemLabel"]["value"], "lat": round(lat, 6), "lon": round(lon, 6),
            "koUrl": b["koArticle"]["value"], "koTitle": urllib.parse.unquote(b["koArticle"]["value"].split("/wiki/")[-1]).replace("_", " "),
            "sitelinks": sl, "cat": cat, "catName": catName, "catShort": catShort, "catGroup": catGroup,
            "typeRank": "generic", "types": types[:120],
        }
    return list(items.values())


def fetch_wd_for_city(c):
    dest = os.path.join(WD_DIR, c["key"] + ".json")
    if os.path.exists(dest):
        try:
            return json.load(open(dest, encoding="utf-8"))
        except Exception:
            pass
    w, s, e, n = c["bbox"]
    items = {}
    for cat, catName, catShort, catGroup, qid in TYPE_QUERIES:
        q = f'''SELECT ?item ?itemLabel ?coord ?koArticle ?sitelinks WHERE {{
  SERVICE wikibase:box {{
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerWest "Point({w} {s})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerEast "Point({e} {n})"^^geo:wktLiteral .
  }}
  ?item wdt:P31/wdt:P279* wd:{qid} .
  ?item wikibase:sitelinks ?sitelinks .
  ?koArticle schema:about ?item ; schema:isPartOf <https://ko.wikipedia.org/> .
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "ko,en". }}
}} ORDER BY DESC(?sitelinks) LIMIT 40'''
        bs = sparql(q)
        print(f"  {c['key']:9s} {qid:7s} -> {len(bs)} rows", flush=True)
        time.sleep(0.6)
        for b in bs:
            qid_item = b["item"]["value"].rsplit("/", 1)[-1]
            if qid_item in items:
                continue
            try:
                coord = b["coord"]["value"]
                m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", coord)
                lon, lat = float(m.group(1)), float(m.group(2))
                sl = int(b["sitelinks"]["value"])
            except Exception:
                continue
            if not (w - 0.02 <= lon <= e + 0.02 and s - 0.02 <= lat <= n + 0.02):
                continue
            items[qid_item] = {
                "qid": qid_item, "name": b["itemLabel"]["value"], "lat": round(lat, 6), "lon": round(lon, 6),
                "koUrl": b["koArticle"]["value"], "koTitle": urllib.parse.unquote(b["koArticle"]["value"].split("/wiki/")[-1]).replace("_", " "),
                "sitelinks": sl, "cat": cat, "catName": catName, "catShort": catShort, "catGroup": catGroup,
                "typeRank": qid,
            }
    arr = sorted(items.values(), key=lambda x: (-x["sitelinks"], x["name"]))
    gen = generic_items(c, fetch_wd_generic(c))
    seen = {x["qid"] for x in arr}
    for g in gen:
        if g["qid"] not in seen:
            arr.append(g); seen.add(g["qid"])
    arr.sort(key=lambda x: (-x["sitelinks"], x["name"]))
    json.dump(arr, open(dest, "w", encoding="utf-8"), ensure_ascii=False)
    return arr


def summarize_question(raw):
    models = raw.get("models", [])
    mname = {m["model_id"]: m["name"] for m in models}
    stats = collections.OrderedDict()
    for r in raw.get("responses", []):
        ents = r.get("entities", []) or []
        for e in ents:
            k = e["id"]
            if k not in stats:
                stats[k] = {"id": e["id"], "name": e["name"], "mentions": 0, "rank1": 0, "ranks": [], "models": []}
            if e.get("rank") == 1:
                stats[k]["rank1"] += 1
        for e in ents:
            st = stats[e["id"]]
            mn = mname.get(r.get("model_id"), r.get("model_id"))
            if mn not in st["models"]:
                st["mentions"] += 1
                st["models"].append(mn)
                st["ranks"].append(e.get("rank") or 99)
    out = []
    for st in stats.values():
        mr = sum(st["ranks"]) / len(st["ranks"]) if st["ranks"] else 99
        out.append({"id": st["id"], "name": st["name"], "mentions": st["mentions"], "rank1": st["rank1"],
                    "meanRank": round(mr, 2), "bestRank": min(st["ranks"]) if st["ranks"] else None,
                    "score": round(st["mentions"] * 10 + st["rank1"] * 15 - mr, 2), "models": st["models"]})
    out.sort(key=lambda x: (-x["score"], x["meanRank"], x["name"]))
    for i, x in enumerate(out):
        x["rank"] = i + 1
    return out


def main():
    os.makedirs(WD_DIR, exist_ok=True)
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))

    # --- GenRank overseas city questions ---
    gr_q = {}
    for slug in CITY_QUESTIONS + [LANDMARK_Q]:
        p = os.path.join(RAW, slug + ".json")
        if not os.path.exists(p):
            continue
        raw = json.load(open(p, encoding="utf-8"))
        cons = summarize_question(raw)
        gr_q[slug] = {
            "slug": slug, "text": (raw.get("question") or {}).get("text", ""), "week_start": raw.get("week_start"),
            "consensus": cons, "cites": top_cites(raw),
        }
        print("GenRank", slug, "|", gr_q[slug]["text"], "| entities", len(cons), flush=True)

    # --- Wikidata places ---
    wd_by_city = {}
    for c in OVERSEAS:
        if only and c["key"] not in only:
            p = os.path.join(WD_DIR, c["key"] + ".json")
            wd_by_city[c["key"]] = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else []
            continue
        print("Wikidata", c["key"], flush=True)
        wd_by_city[c["key"]] = fetch_wd_for_city(c)

    if only and len(only) < len(OVERSEAS):
        print("partial run — cache updated, run again without --only to write overseas.json")
        return

    cities, places, questions_out = [], [], {}
    stats = collections.Counter()
    for c in OVERSEAS:
        key = c["key"]
        aliases = c["aliases"]
        gqs = []
        for slug, g in gr_q.items():
            if slug == LANDMARK_Q:
                continue
            hit = None
            for e in g["consensus"]:
                nn = norm(e["name"])
                if any(norm(a) == nn or norm(a) in nn and len(nn) <= len(norm(a)) + 4 for a in aliases):
                    hit = e
                    break
            if hit:
                gqs.append({"slug": slug, "text": g["text"], "week_start": g["week_start"], "rank": hit["rank"],
                            "mentions": hit["mentions"], "rank1": hit["rank1"], "meanRank": hit["meanRank"],
                            "score": hit["score"], "models": hit["models"], "entityName": hit["name"]})
        gqs.sort(key=lambda x: (x["rank"], -x["mentions"]))
        # landmark mentions (e.g. 에펠탑 in 파리) — informational
        lm = None
        lmq = gr_q.get(LANDMARK_Q)
        if lmq and key in ("paris", "newyork"):
            want = "에펠탑" if key == "paris" else "자유의 여신상"
            for e in lmq["consensus"]:
                if want in e["name"]:
                    lm = {"name": e["name"], "rank": e["rank"], "mentions": e["mentions"], "q": LANDMARK_Q, "text": lmq["text"]}
                    break
        for slug in set(x["slug"] for x in gqs):
            questions_out[slug] = {"text": gr_q[slug]["text"], "cat": "overseas-travel", "region": None,
                                   "week_start": gr_q[slug]["week_start"], "domains": [], "cites": gr_q[slug]["cites"]}

        wd = [x for x in wd_by_city.get(key, []) if not is_junk(x)][:30]
        used = set()
        for i, it in enumerate(wd):
            slug = f"{slugify(it['name'])}-{key}"
            if slug in used:
                slug = f"{slug}-{it['qid'].lower()}"
            used.add(slug)
            places.append({
                "id": "w" + hashlib.sha1(it["qid"].encode()).hexdigest()[:7], "slug": slug, "name": it["name"],
                "city": key, "cityName": c["name"], "hood": None, "lat": it["lat"], "lon": it["lon"], "prec": "exact",
                "tags": ["실내", "데이트"] if it["catGroup"] == "cultural" else (["데이트"] if it["catGroup"] == "attractions" else []),
                "cat": it["cat"], "catName": it["catName"], "catShort": it["catShort"], "catGroup": it["catGroup"],
                "mentions": 0, "rank1": 0, "meanRank": None, "bestRank": None, "score": 0,
                "models": [], "rank1Models": [], "srcs": [], "cites": [], "citeLevel": "none",
                "trend": None, "badge": "", "hot": False, "kakao": None,
                "source": "overseas", "overseas": True, "sitelinks": it["sitelinks"], "wikidataRank": i + 1,
                "wikipedia": {"title": it["koTitle"], "url": it["koUrl"]},
                "wikidataUrl": "https://www.wikidata.org/wiki/" + it["qid"],
                "googleMapsUrl": f"https://www.google.com/maps/search/?api=1&query={it['lat']},{it['lon']}",
            })
            stats["overseas_places"] += 1
        cities.append({
            "slug": key, "name": c["name"], "fullName": c["fullName"], "country": c["country"], "center": c["center"],
            "radiusKm": c["radiusKm"], "group": "overseas", "aliases": aliases + [c["country"]], "overseas": True,
            "dataSource": "wikidata", "count": len(wd), "genrankCount": 0, "kakaoCount": 0, "neighborhoods": [],
            "genrankOverseas": {"questions": gqs, "landmark": lm},
        })
        print(f"OVERSEAS {key:9s} places={len(wd)} genrankQ={len(gqs)} best={gqs[0]['rank'] if gqs else '-'}", flush=True)

    out = {"cities": cities, "places": places, "questions": questions_out,
           "meta": {"counts": {"cities": len(cities), "places": len(places), "questions": len(questions_out)}}}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("overseas written:", OUT, os.path.getsize(OUT) // 1024, "KB", dict(stats))


def top_cites(raw, n=4):
    cnt = collections.Counter()
    meta = {}
    for r in raw.get("responses", []):
        for c in r.get("citations") or []:
            u = str(c.get("url") or "").strip()
            dom = str(c.get("domain") or "").strip().lower()
            if not u.startswith("http") or "genrank.com" in dom:
                continue
            cnt[u] += 1
            meta[u] = {"url": u, "domain": dom or "web",
                       "title": re.sub(r"\s+", " ", str(c.get("title") or dom))[:86]}
    return [dict(meta[u], count=v) for u, v in cnt.most_common(n)]


if __name__ == "__main__":
    main()
