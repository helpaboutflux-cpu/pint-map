#!/usr/bin/env python3
"""Second pass: prefer exact-name Kakao matches and retry unmatched places with alternate queries."""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import match_kakao as mk

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "_build", "kakao_match.json")
snap = json.load(open(mk.SRC, encoding="utf-8"))
places = snap["places"]["places"]
cache = json.load(open(CACHE, encoding="utf-8"))
limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 9999
tried = 0; changed = 0
for p in places:
    if tried >= limit: break
    pid = p["id"]
    cur = cache.get(pid)
    need = (cur is None) or (not cur.get("exact"))
    if not need: continue
    q = mk.clean_query(p["name"])
    queries = [q]
    if cur is not None:  # already matched but maybe not exact: also try shorter forms
        toks = q.split()
        if len(toks) > 2: queries.append(" ".join(toks[:2]))
    res, _ = mk.search(queries[0], p["lon"], p["lat"])
    best = mk.pick(p, res.get("documents") or [])
    used = queries[0]
    if (best is None or not best[4]) and len(queries) > 1:
        res2, _ = mk.search(queries[1], p["lon"], p["lat"])
        b2 = mk.pick(p, res2.get("documents") or [])
        if b2 is not None and (best is None or (b2[4] and not best[4])):
            best = b2; used = queries[1]
    tried += 1
    if best is not None:
        _, d, km, sim, exact = best
        old = cur
        new = {"exact": exact, "id": str(d.get("id")), "place_name": d.get("place_name",""), "phone": d.get("phone",""),
               "roadAddress": d.get("road_address_name",""), "address": d.get("address_name",""),
               "category": d.get("category_name",""), "placeUrl": "https://place.map.kakao.com/" + str(d.get("id")),
               "lat": float(d.get("y")), "lon": float(d.get("x")), "distanceM": int(round(km*1000)), "sim": round(sim,3), "query": used}
        # replace only if new is exact, or old was None, or old had no exact flag (i.e. pre-patch entry)
        if old is None or exact or ("exact" not in old):
            if old and old.get("id") != new["id"]:
                changed += 1
            cache[pid] = new
        elif old is not None and not old.get("exact"):
            cache[pid] = old
    elif cur is None:
        cache[pid] = None
    if tried % 10 == 0:
        json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False)
        ex = sum(1 for v in cache.values() if v and v.get("exact"))
        mt = sum(1 for v in cache.values() if v)
        print(f"tried={tried} changed={changed} matched={mt} exact={ex}", flush=True)
    time.sleep(0.1)
json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False)
ex = sum(1 for v in cache.values() if v and v.get("exact"))
mt = sum(1 for v in cache.values() if v)
print(f"DONE tried={tried} changed={changed} matched={mt} exact={ex}", flush=True)
