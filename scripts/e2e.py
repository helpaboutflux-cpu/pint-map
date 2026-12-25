#!/usr/bin/env python3
"""Pint (핀트) E2E verification — SSR checks + Playwright mobile/desktop flows + screenshots.

Env:
  E2E_BASE  default http://127.0.0.1:8795 (local preview) or https://pint-map.helpaboutflux.workers.dev
  E2E_OUT   default /workspace/work/pint-map/qa-shots
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "http://127.0.0.1:8795").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/pint-map/qa-shots")
os.makedirs(OUT, exist_ok=True)
SNAP = json.load(open("/workspace/work/pint-map/src/snapshot.json", encoding="utf-8"))
PLACES = SNAP["places"]
HERO = next((p for p in PLACES if p["slug"] == "국립현대미술관-서울"), None) or \
    next((p for p in PLACES if p["kakao"] and p["city"] == "seoul" and p["catGroup"] == "cultural"), PLACES[0])
NO_KAKAO = next((p for p in PLACES if not p["kakao"]), None)

results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:180]) if detail else ""), flush=True)
    return ok


def http_get(path, timeout=45):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "PintMap-E2E/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}


def meta(html, name):
    m = re.search(r'<meta\s+name="%s"\s+content="(.*?)"' % re.escape(name), html)
    return m.group(1) if m else ""


def og(html, prop):
    m = re.search(r'<meta\s+property="%s"\s+content="(.*?)"' % re.escape(prop), html)
    return m.group(1) if m else ""


EMOJI_RE = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")


# ---------------- SSR / HTTP checks ----------------
def run_http_checks():
    st, body, hdr = http_get("/api/health")
    j = {}
    try:
        j = json.loads(body)
    except Exception:
        pass
    check("health 200 + ok", st == 200 and j.get("ok") is True, f"week={j.get('week_start')} counts={j.get('counts')}")
    check("health counts", j.get("counts", {}).get("places") == 1947 and j.get("cities") == 40, j.get("counts"))
    week_label = j.get("edition", "")

    st, home, h = http_get("/")
    check("SSR home 200", st == 200 and len(home) > 20000, f"{len(home)} chars")
    check("home title includes Pint", "핀트" in (re.search(r"<title>(.*?)</title>", home) or [None, ""])[1])
    check("home meta description", len(meta(home, "description")) > 40)
    check("home canonical", 'rel="canonical"' in home)
    check("home og:image", "/og/home.png" in og(home, "og:image"))
    check("home JSON-LD", 'application/ld+json' in home)
    check("home hero christmas banner", "크리스마스" in home and "명소 TOP 10" in home)
    check("home feed sections", "근처 맛집" in home and "근처 카페" in home)
    check("home pill tabbar 3 tabs", all(x in home for x in ["탐색", "저장됨", "트렌드"]))
    check("home brand line (AI 6곳이 고른 근처 추천)", "AI 6곳이 고른 근처 추천" in home and "GenRank.com" in home)
    check("home 출처 + edition + 방법론", "출처: GenRank.com" in home and week_label.split(" · ")[0] in home and "방법론 v7.2" in home)
    check("home no noindex", "noindex" not in home.lower())
    check("home no emoji", not EMOJI_RE.search(home))
    check("home GenRank 원문 링크", "genrank.com/ko-kr/q/" in home)
    check("home 카카오 JS SDK key present (public JS key)", "8485d7b6686ff4d131d8a85285714656" in home)
    keyval = os.environ.get("GENRANK_API_KEY", "")
    check("no GenRank secret leak in HTML/JS", (not keyval) or (keyval not in home))

    st, mapb, _ = http_get("/map?city=seoul")
    check("SSR /map 200", st == 200 and 'id="mapApp"' in mapb and "지역, 동네, 장소 검색" in mapb)
    check("map chips (급상승/실내/혼밥/데이트/저장됨)", all(c in mapb for c in ["급상승", "실내", "혼밥", "데이트", "저장됨"]))
    check("map tabs 전체/맛집/명소/카페", all(c in mapb for c in [">전체<", ">맛집<", ">명소<", ">카페<"]))
    check("map weather chip", "weather-chip" in mapb)
    check("map 출처/edition", "출처: GenRank.com" in mapb and "방법론 v7.2" in mapb)

    st, se, _ = http_get("/?sim=error")
    check("?sim=error fallback banner", st == 200 and "data-fallback-banner" in se, "fallback banner rendered")
    check("sim=error message", "스냅샷" in se)

    # cities
    city_ok = 0
    for c in SNAP["cities"]:
        st, b, _ = http_get(f"/city/{c['slug']}")
        title = (re.search(r"<title>(.*?)</title>", b) or [None, ""])[1]
        if st == 200 and c["name"] in title and f"/og/city-{c['slug']}.png" in b:
            city_ok += 1
    check("40 city SSR pages (title/og)", city_ok == 40, f"{city_ok}/40")

    # place detail
    slug = urllib.parse.quote(HERO["slug"])
    st, pl, _ = http_get(f"/place/{slug}")
    check("SSR place 200", st == 200 and f"<h1>{HERO['name']}</h1>" in pl, HERO["slug"])
    check("place 출처/edition/방법론", "출처: GenRank.com" in pl and week_label in pl and "방법론 v7.2" in pl)
    check("place GenRank 원문 링크", "genrank.com/ko-kr/q/" in pl)
    check("place AI 합의·인용 근거", "AI 6곳 중" in pl and ("AI가 실제로 인용한 출처" in pl))
    check("place 카카오 상세(SSR)", any(x in pl for x in ["02-3701-9500", "카카오 상세 정보 미확인"]))
    check("place 길찾기 링크 3종", "map.kakao.com" in pl and "map.naver.com" in pl and "google.com/maps" in pl)
    check("place 저장/스탬프/복사", all(x in pl for x in ["다녀옴 스탬프", "링크 복사", "저장"]))
    check("place 주변 비슷한 장소", "주변 비슷한 트렌드 장소" in pl)
    check("place no emoji", not EMOJI_RE.search(pl))

    if NO_KAKAO:
        st, nk, _ = http_get("/place/" + urllib.parse.quote(NO_KAKAO["slug"]))
        check("unmatched place honest fallback", st == 200 and "카카오 상세 정보 미확인" in nk, NO_KAKAO["slug"])

    for path, key in [("/trends", "지금 급상승"), ("/trends?theme=christmas", "크리스마스 명소 TOP 10"), ("/saved", "저장됨"), ("/about", "어떻게 작동하나요")]:
        st, b, _ = http_get(path)
        check(f"SSR {path} 200", st == 200 and key in b, f"{len(b)} chars")

    st, rb, _ = http_get("/robots.txt")
    check("robots.txt allow + sitemap", st == 200 and "Allow: /" in rb and "Sitemap:" in rb and "Disallow" not in rb)
    st, sm, _ = http_get("/sitemap.xml")
    n_urls = sm.count("<loc>")
    check("sitemap has city + place URLs", st == 200 and "/city/seoul" in sm and "/city/gimpo" in sm and "/place/" in sm and n_urls >= 1947 + 40 + 4, f"{n_urls} urls")

    # API
    st, b, _ = http_get("/api/places?city=seoul&tab=dining")
    d = json.loads(b)
    check("/api/places filtered (seoul dining)", st == 200 and d["count"] > 50 and all(x["catGroup"] == "dining" for x in d["places"][:20]), d["count"])
    st, b, _ = http_get("/api/places?city=seoul&chip=hot")
    d = json.loads(b)
    check("/api/places hot chip", st == 200 and d["count"] > 10 and sum(1 for x in d["places"][:10] if x["badge"]) >= 5, d["count"])
    st, b, _ = http_get("/api/places?city=busan")
    d = json.loads(b)
    check("/api/places busan", st == 200 and d["count"] > 80, d["count"])
    st, b, _ = http_get("/api/search?q=" + urllib.parse.quote("성수"))
    d = json.loads(b)
    check("/api/search 성수", st == 200 and d["count"] > 0, d["count"])
    st, b, _ = http_get("/api/weather?city=seoul")
    d = json.loads(b)
    w = d.get("weather", {})
    check("/api/weather (Open-Meteo)", st == 200 and (w.get("temp") is not None or w.get("fallback")), f"temp={w.get('temp')} {w.get('label')} src={w.get('source')}")

    with_kakao = [p for p in PLACES if p["kakao"]][:12]
    q = ",".join(urllib.parse.quote(p["slug"]) for p in with_kakao)
    st, b, _ = http_get("/api/cards?slugs=" + q)
    d = json.loads(b)
    ok_cards = [c for c in d.get("cards", []) if c.get("ok")]
    check("/api/cards kakao details", st == 200 and len(ok_cards) >= 1, f"{len(ok_cards)}/{len(with_kakao)} ok, sample photo={bool(ok_cards and ok_cards[0].get('photoThumb'))}")
    st, b, _ = http_get("/api/place-detail?slug=" + urllib.parse.quote(HERO["slug"]))
    d = json.loads(b)
    kd = d.get("kakao") or {}
    check("/api/place-detail (velomaps-api)", st == 200 and d.get("ok") and kd.get("ok") and (kd.get("phone") or kd.get("roadAddress")),
          f"open={kd.get('open', {}).get('status')} phone={bool(kd.get('phone'))} rv={bool(kd.get('roadview'))} menu={len(kd.get('menu') or [])}")

    # OG assets
    bad = []
    for name in ["home.png", "about.png", "place.png"] + [f"city-{c['slug']}.png" for c in SNAP["cities"]]:
        req = urllib.request.Request(BASE + "/og/" + name, method="HEAD", headers={"User-Agent": "PintMap-E2E/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.status != 200 or "image/png" not in (r.headers.get("content-type") or ""):
                    bad.append(name)
        except Exception:
            bad.append(name)
    check("OG PNG cards (43) served", not bad, bad[:4])
    return {"ok_cards": len(ok_cards), "kakao_checked": len(with_kakao), "week": week_label}


# ---------------- Playwright helpers ----------------
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--single-process", "--num-raster-threads=1"]


def launch(p):
    if os.path.exists(CHROME):
        return p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
    return p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


class Obs:
    def __init__(self, page):
        self.errors = []
        self.failed = []
        page.on("console", lambda m: self.errors.append(m.type + ": " + m.text[:240]) if m.type == "error" else None)
        page.on("pageerror", lambda e: self.errors.append("pageerror: " + str(e)[:240]))
        def _fail(r):
            f = str(r.failure or "")
            if "ERR_ABORTED" in f:
                return  # aborted tile prefetches / navigations cancelled by the browser are not failures
            self.failed.append(r.url[:160] + " " + f)
        page.on("requestfailed", _fail)

    def reset(self):
        self.errors.clear(); self.failed.clear()


def overflow(page):
    return page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")


def run_mobile(p):
    b = launch(p)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    page = ctx.new_page()
    page.set_default_timeout(20000)
    obs = Obs(page)
    try:
        # ---- mobile home 탐색 ----
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(2800)
        check("M home no console errors", not obs.errors, obs.errors[:2])
        check("M home no failed requests", not obs.failed, obs.failed[:2])
        check("M home no horizontal overflow", overflow(page) == 0, overflow(page))
        tb = [page.locator(".home-top .logo").is_visible(), page.locator(".home-actions a[href='/map']").is_visible(), page.locator("#homeSearchBtn").is_visible()]
        check("M home top bar logo + map/search icons", all(tb), tb)
        check("M home christmas hero", "크리스마스" in page.locator(".hero-copy h1").inner_text() and "TOP 10" in page.locator(".hero-copy").inner_text())
        check("M home hero svg art (no emoji)", page.locator(".hero-art svg").count() == 1)
        ncards = page.locator(".card-grid .pcard").count()
        check("M home nearby 2-col cards", ncards >= 8, ncards)
        layout_ok = page.evaluate("() => { const g = document.querySelector('.card-grid'); const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length; return cols; }")
        check("M home 2-column grid", layout_ok == 2, layout_ok)
        page.wait_for_timeout(1800)
        loaded = page.evaluate("() => [...document.querySelectorAll('.card-grid .pcard:nth-child(-n+4) img')].filter(i => i.naturalWidth > 0).length")
        check("M home card photos load (Kakao photo via velomaps-api)", loaded >= 2, f"{loaded}/4 loaded")
        st_texts = page.evaluate("() => [...document.querySelectorAll('.pcard .status-pill')].slice(0,8).map(e => e.textContent)")
        check("M home open status (영업중/영업전/…)", any(t in ("영업중", "영업전", "브레이크타임", "오늘 휴무") for t in st_texts), st_texts[:4])
        check("M home pill tabbar 3 tabs", page.locator(".pill-tabbar .pill-tab").count() == 3 and "탐색" in page.locator(".pill-tabbar").inner_text())
        check("M home brand foot", "AI 6곳이 고른 근처 추천" in page.locator(".brand-foot").inner_text() and "GenRank.com" in page.locator(".brand-foot").inner_text())
        check("M home weather chip", "°" in page.locator("#weatherChip").inner_text() or "안내값" in page.locator("#weatherChip").inner_text(), page.locator("#weatherChip").inner_text())
        page.screenshot(path=os.path.join(OUT, "mobile-home.png"))

        # search overlay
        page.click("#homeSearchBtn")
        page.wait_for_timeout(300)
        check("M search overlay open", page.locator("#searchOverlay").is_visible())
        page.fill("#searchOverlayInput", "성수")
        page.wait_for_timeout(900)
        sr = page.locator(".sr-item").count()
        check("M search overlay results (성수)", sr >= 1, sr)
        if sr:
            page.locator(".sr-item").first.click()
            page.wait_for_url("**/place/**", timeout=8000)
            page.wait_for_timeout(800)
            check("M search → place page", "/place/" in page.url, page.url)

        # ---- mobile map /map ----
        page.goto(BASE + "/map", wait_until="domcontentloaded")
        page.wait_for_timeout(3800)
        obs.reset()
        page.wait_for_timeout(400)
        eng = page.locator("#mapEngine").inner_text()
        check("M map engine label", ("카카오맵" in eng) or ("OpenFreeMap" in eng), eng)
        npins = page.locator(".pin").count()
        check("M map decluttered pins (<=40)", 5 <= npins <= 40, npins)
        check("M map GenRank badge", page.locator(".map-badge").inner_text().strip() == "GenRank.com")
        check("M map search bar + weather chip", page.locator("#mapSearchInput").is_visible() and page.locator("#weatherChipMap").is_visible())
        check("M map chips row", page.locator("#mobileChips .chip").count() == 5)
        check("M map sheet peek initial", page.locator("#panel").get_attribute("data-snap") == "peek")
        page.screenshot(path=os.path.join(OUT, "mobile-map.png"))

        # sheet snaps (3 steps)
        page.click("#sheetHandle"); page.wait_for_timeout(450)
        s1 = page.locator("#panel").get_attribute("data-snap")
        page.click("#sheetHandle"); page.wait_for_timeout(450)
        s2 = page.locator("#panel").get_attribute("data-snap")
        page.click("#sheetHandle"); page.wait_for_timeout(450)
        s3 = page.locator("#panel").get_attribute("data-snap")
        check("M sheet 3 snaps (peek→mid→full→peek)", (s1, s2, s3) == ("mid", "full", "peek"), (s1, s2, s3))
        # drag sheet with mouse
        box = page.locator("#sheetHandle").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + 10)
        page.mouse.down(); page.mouse.move(box["x"] + box["width"] / 2, box["y"] - 260, steps=8); page.mouse.up()
        page.wait_for_timeout(500)
        sd = page.locator("#panel").get_attribute("data-snap")
        check("M sheet drag opens list", sd in ("mid", "full"), sd)
        if sd != "full":
            page.click("#sheetHandle"); page.wait_for_timeout(400)
            if page.locator("#panel").get_attribute("data-snap") != "full":
                page.click("#sheetHandle"); page.wait_for_timeout(400)
        page.wait_for_timeout(1200)
        check("M sheet full: list rows + thumbs", page.locator("#placeList .rank-row").count() >= 30)
        n_loaded = page.evaluate("() => [...document.querySelectorAll('#placeList .rank-thumb img')].slice(0,6).filter(i => i.naturalWidth > 0).length")
        check("M sheet thumbs load", n_loaded >= 1, f"{n_loaded}/6")
        page.screenshot(path=os.path.join(OUT, "mobile-sheet.png"))

        # tab filter
        before_count = page.locator("#listCount").inner_text()
        page.evaluate("() => document.querySelector('.panel-tabs [data-tab=\"dining\"]').click()")
        page.wait_for_timeout(200)
        sk = page.locator("#placeList .sk-row").count()
        page.wait_for_timeout(1300)
        after_count = page.locator("#listCount").inner_text()
        check("M tab 맛집 filter", before_count != after_count and "곳" in after_count, f"{before_count} → {after_count} (skeleton={sk})")
        # chip filter
        page.evaluate("() => document.querySelector('#mobileChips [data-chip=\"hot\"]').click()")
        page.wait_for_timeout(900)
        hot_count = page.locator("#listCount").inner_text()
        badges = page.locator("#placeList .rank-row .badge").count()
        check("M chip 급상승 filter", hot_count != after_count and badges > 0, f"{after_count} → {hot_count}, badges={badges}")
        # select row → preview
        page.evaluate("() => document.querySelector('#placeList .rank-row .rank-main').click()")
        page.wait_for_timeout(700)
        check("M select row → preview card", page.locator("#previewCard").is_visible() and page.locator("#previewCard .preview-name").inner_text() != "")
        check("M selected pin highlighted", page.locator(".pin.is-selected").count() == 1)
        page.evaluate("() => document.querySelector('#previewCard .preview-close').click()")
        page.wait_for_timeout(300)

        # reset chip → back to peek for city switch
        page.evaluate("() => document.querySelector('#mobileChips [data-chip=\"hot\"]').click()")
        page.wait_for_timeout(700)
        page.click("#sheetHandle"); page.wait_for_timeout(350)  # cycle to peek (from mid/full)
        page.evaluate("() => { const p=document.querySelector('#panel'); if(p.dataset.snap!=='peek'){ document.querySelector('#sheetHandle').click(); } }")
        page.wait_for_timeout(450)
        page.click("#cityBtn"); page.wait_for_timeout(300)
        check("M city sheet opens (40 cities)", page.locator("#citySheet").is_visible() and page.locator("#citySheet .city-cell").count() == 40)
        page.locator('#citySheet .city-cell[data-city="busan"]').click()
        page.wait_for_timeout(1400)
        bc = page.locator("#listCount").inner_text()
        check("M city switch → 부산", "부산" in bc and "323" not in bc, bc)
        page.wait_for_timeout(1000)
        wt = page.locator("#weatherChipMap").inner_text()
        check("M weather chip after city switch", ("°" in wt or "안내값" in wt), wt)

        # empty state + reset
        page.evaluate("() => document.querySelector('#sheetHandle').click()")
        page.wait_for_timeout(400)
        page.fill("#mapSearchInput", "zzqqxx없는곳")
        page.wait_for_timeout(1000)
        check("M empty state visible", page.locator("#emptyState").is_visible() and "없어요" in page.locator("#emptyState").inner_text(), page.locator("#emptyDesc").inner_text())
        page.click("#emptyReset")
        page.wait_for_timeout(1100)
        check("M empty reset restores list", page.locator("#placeList .rank-row").count() > 0)
        check("M map no console errors after flows", not obs.errors, obs.errors[:2])
        check("M map no failed requests", not obs.failed, obs.failed[:2])
        check("M map no horizontal overflow", overflow(page) == 0, overflow(page))

        # sim=error
        page.goto(BASE + "/map?city=seoul&sim=error", wait_until="domcontentloaded")
        page.wait_for_timeout(1800)
        check("M ?sim=error fallback banner", page.locator("[data-fallback-banner]").is_visible() and "스냅샷" in page.locator("[data-fallback-banner]").inner_text())
        page.screenshot(path=os.path.join(OUT, "mobile-error.png"))

        # sim=slow skeleton
        page.goto(BASE + "/map?city=seoul&sim=slow", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        page.evaluate("() => document.querySelector('.panel-tabs [data-tab=\"dining\"]').click()")
        page.wait_for_timeout(350)
        sk2 = page.locator("#placeList .sk-row").count()
        check("M ?sim=slow shows loading skeleton", sk2 >= 3, sk2)
        page.wait_for_timeout(2600)
        check("M ?sim=slow resolves to list", page.locator("#placeList .rank-row").count() > 30 and page.locator("#placeList .sk-row").count() == 0, page.locator("#listCount").inner_text())

        # ---- place detail mobile ----
        slug = HERO["slug"]
        page.goto(BASE + "/place/" + urllib.parse.quote(slug), wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        obs.reset()
        check("M place title", page.locator(".title-row h1").inner_text() == HERO["name"], page.locator(".title-row h1").inner_text())
        check("M place split hero (mini map + photo)", page.locator("#detailMiniMap canvas").count() >= 1 and page.locator(".hero-photo img").count() >= 1)
        page.wait_for_timeout(1200)
        photo_ok = page.evaluate("() => { const i=document.querySelector('.hero-photo img'); return i && i.naturalWidth > 0; }")
        check("M place hero photo loads", photo_ok)
        check("M place 거리보기 button", page.locator("#roadviewBtn").is_visible() and "거리보기" in page.locator("#roadviewBtn").inner_text())
        op = page.locator("#openState").inner_text()
        check("M place 영업 상태", any(x in op for x in ["영업", "운영", "브레이크", "휴무", "미확인"]), op)
        check("M place 평가 card (AI 합의)", "AI 6곳 중 6곳" in page.locator(".eval-card").inner_text())
        check("M place 평가 rank badge + GenRank link", page.locator(".eval-card .eval-link").get_attribute("href").startswith("https://www.genrank.com/ko-kr/q/"))
        check("M place citations", page.locator(".eval-card .cite-list li").count() >= 1)
        info = page.locator("#menuCard").inner_text()
        check("M place 메뉴/정보 (카카오 상세)", ("02-3701-9500" in info) and ("주소" in info) and ("영업" in info), info[:80].replace("\n", " "))
        check("M place info card hours", page.locator("#menuCard .k-hours li").count() >= 1)
        check("M place length routes", all(x in page.locator(".actions").inner_text() for x in ["카카오맵", "네이버지도", "Google Maps"]))
        stat = page.evaluate("""() => ({saved: localStorage.getItem('pint.v1')})""")
        page.click("#saveBtn")
        page.wait_for_timeout(250)
        check("M place save toggle (aria-pressed)", page.locator("#saveBtn").get_attribute("aria-pressed") == "true")
        page.click("#stampBtn")
        page.wait_for_timeout(250)
        ls = page.evaluate("() => JSON.parse(localStorage.getItem('pint.v1') || '{}')")
        check("M place localStorage saved+visited", slug in (ls.get("saved") or []) and slug in (ls.get("visited") or []), {"saved": len(ls.get("saved") or []), "visited": len(ls.get("visited") or [])})
        check("M place stamp label", "찍음" in page.locator("#stampBtn").inner_text())
        page.click("#copyBtn")
        page.wait_for_timeout(400)
        check("M place copy link feedback", page.locator("#copyNote").is_visible() or page.locator("#toast").is_visible())
        page.click("#routeBtn")
        page.wait_for_timeout(300)
        check("M place directions sheet", page.locator("#dirSheet").is_visible() and "카카오맵" in page.locator("#dirSheet").inner_text())
        page.click("#dirSheetClose")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, "mobile-place.png"))
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        check("M place no console errors", not obs.errors, obs.errors[:2])
        check("M place no failed requests", not obs.failed, obs.failed[:2])
        check("M place no horizontal overflow", overflow(page) == 0, overflow(page))

        # saved page
        page.goto(BASE + "/saved", wait_until="domcontentloaded")
        page.wait_for_timeout(1800)
        check("M saved page shows saved card", page.locator("#savedGrid .pcard").count() >= 1 and HERO["name"] in page.locator("#savedGrid").inner_text())
        page.locator('[data-saved-tab="visited"]').click()
        page.wait_for_timeout(1000)
        check("M saved page visited tab", page.locator("#savedGrid .pcard").count() >= 1 and HERO["name"] in page.locator("#savedGrid").inner_text())
        page.screenshot(path=os.path.join(OUT, "mobile-saved.png"))

        # trends page
        page.goto(BASE + "/trends?theme=christmas", wait_until="domcontentloaded")
        page.wait_for_timeout(1500)
        check("M christmas trends page TOP 10", page.locator(".trend-card").count() >= 8 and "크리스마스 명소 TOP 10" in page.locator(".trends-head h1").inner_text())
        check("M trends pill tabbar active 트렌드", "is-active" in (page.locator(".pill-tabbar .pill-tab").nth(2).get_attribute("class") or ""))
        page.screenshot(path=os.path.join(OUT, "mobile-trends.png"))

        # unmatched kakao place honest fallback
        if NO_KAKAO:
            page.goto(BASE + "/place/" + urllib.parse.quote(NO_KAKAO["slug"]), wait_until="domcontentloaded")
            page.wait_for_timeout(1500)
            check("M unmatched place honest '카카오 상세 정보 미확인'", "카카오 상세 정보 미확인" in page.locator("#menuCard").inner_text())
    finally:
        try:
            ctx.close(); b.close()
        except Exception:
            pass


def run_desktop(p):
    b = launch(p)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="ko-KR")
    page = ctx.new_page()
    page.set_default_timeout(20000)
    obs = Obs(page)
    try:
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(4000)
        check("D home no console errors", not obs.errors, obs.errors[:2])
        check("D home no failed requests", not obs.failed, obs.failed[:2])
        check("D home no horizontal overflow", overflow(page) == 0, overflow(page))
        check("D home shows map layout (panel + map)", page.locator(".map-app").is_visible() and page.locator(".home-feed").is_hidden() and page.locator("#map").is_visible())
        check("D home panel header (Pint + city)", page.locator(".panel-head .logo").is_visible() and page.locator("#cityBtn").inner_text().strip().startswith("서울"))
        check("D home tabs 4 (전체/맛집/명소/카페)", page.locator(".panel-tabs .tab").all_inner_texts() == ["전체", "맛집", "명소", "카페"], page.locator(".panel-tabs .tab").all_inner_texts())
        check("D home chips 5", page.locator(".panel-chips .chip").count() == 5)
        check("D home rank list rows", page.locator("#placeList .rank-row").count() >= 50)
        check("D home rank rows have number/name/status/thumb", page.locator("#placeList .rank-row").first.locator(".rank-num").inner_text() == "1" and page.locator("#placeList .rank-row .rank-thumb").count() >= 10)
        check("D home map pins numbered ≤40", 5 <= page.locator(".pin").count() <= 40, page.locator(".pin").count())
        check("D home map GenRank badge + controls", page.locator(".map-badge").is_visible() and page.locator("#locateBtn").is_visible() and page.locator("#zoomIn").is_visible())
        page.wait_for_timeout(1500)
        n_th = page.evaluate("() => [...document.querySelectorAll('#placeList .rank-thumb img')].slice(0,8).filter(i => i.naturalWidth > 0).length")
        check("D home list thumbnails load", n_th >= 3, f"{n_th}/8")
        eng = page.locator("#mapEngine").inner_text()
        check("D home engine label", ("카카오맵" in eng) or ("OpenFreeMap" in eng), eng)
        page.screenshot(path=os.path.join(OUT, "desktop-map.png"))

        # tab filter + list update
        c0 = page.locator("#listCount").inner_text()
        page.click('.panel-tabs .tab[data-tab="dining"]')
        page.wait_for_timeout(1300)
        c1 = page.locator("#listCount").inner_text()
        check("D tab 맛집 filter", c1 != c0 and "곳" in c1, f"{c0} → {c1}")
        # select row → preview
        page.locator("#placeList .rank-row .rank-main").first.click()
        page.wait_for_timeout(900)
        check("D select row → preview + selected pin", page.locator("#previewCard").is_visible() and page.locator(".pin.is-selected").count() == 1)
        check("D preview 상세 link", "/place/" in page.locator("#previewCard .preview-cta").get_attribute("href"))
        page.locator("#previewCard .preview-close").click()
        page.wait_for_timeout(300)
        # search input filter
        page.fill("#mapSearchInput", "강남")
        page.wait_for_timeout(1100)
        c2 = page.locator("#listCount").inner_text()
        check("D map search input filters", "검색" in c2 or "곳" in c2, c2)
        page.click("#mapSearchClear")
        page.wait_for_timeout(900)
        # chip filter
        page.click('.panel-chips .chip[data-chip="hot"]')
        page.wait_for_timeout(1100)
        c3 = page.locator("#listCount").inner_text()
        check("D chip 급상승 filter", c3 != c1 and page.locator("#placeList .rank-row .badge").count() > 0, c3)
        page.click('.panel-chips .chip[data-chip="hot"]')
        page.wait_for_timeout(900)
        # city switch
        page.click("#cityBtn")
        page.wait_for_timeout(300)
        check("D city sheet", page.locator("#citySheet").is_visible())
        page.click('#citySheet .city-cell[data-city="jeju"]')
        page.wait_for_timeout(1400)
        check("D city switch → 제주", "제주" in page.locator("#listCount").inner_text() and "제주" in page.locator("#cityBtn").inner_text(), page.locator("#listCount").inner_text())
        check("D map no console errors", not obs.errors, obs.errors[:2])
        check("D map no failed requests", not obs.failed, obs.failed[:2])
        check("D map no horizontal overflow", overflow(page) == 0)

        # place detail desktop
        page.goto(BASE + "/place/" + urllib.parse.quote(HERO["slug"]), wait_until="domcontentloaded")
        page.wait_for_timeout(3500)
        obs.reset()
        check("D place detail grid + right map", page.locator(".detail-panel").is_visible() and page.locator(".detail-map-wrap #map canvas").count() >= 1 and page.locator(".detail-map-wrap").is_visible())
        check("D place mini map", page.locator("#detailMiniMap canvas").count() >= 1)
        check("D place no horizontal overflow", overflow(page) == 0, overflow(page))
        page.screenshot(path=os.path.join(OUT, "desktop-place.png"))
        check("D place no console errors", not obs.errors, obs.errors[:2])

        # city page desktop
        page.goto(BASE + "/city/seoul", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        check("D city page seoul SSR + map", "서울 트렌드 지도" in page.locator(".city-head h1").inner_text() and page.locator("#map canvas").count() >= 1)
        page.screenshot(path=os.path.join(OUT, "desktop-city.png"))

        # about
        page.goto(BASE + "/about", wait_until="domcontentloaded")
        page.wait_for_timeout(800)
        check("D about page", "어떻게 작동하나요" in page.content() and "velomaps-api" in page.content() and "출처: GenRank.com" in page.content())
    finally:
        try:
            ctx.close(); b.close()
        except Exception:
            pass


def main():
    mode = os.environ.get("E2E_MODE", "all")
    info = {}
    if mode in ("all", "http"):
        info = run_http_checks()
    if mode in ("all", "pw"):
        with sync_playwright() as p:
            run_mobile(p)
            run_desktop(p)
    passed = sum(1 for r in results if r["ok"])
    failed = [r for r in results if not r["ok"]]
    print(f"\n=== E2E summary: {passed}/{len(results)} passed, {len(failed)} failed ===")
    for f in failed:
        print("FAILED:", f["name"], "—", f["detail"])
    with open(os.path.join(OUT, "e2e-results.json"), "w", encoding="utf-8") as fh:
        json.dump({"base": BASE, "passed": passed, "total": len(results), "results": results, "info": info}, fh, ensure_ascii=False, indent=1)
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
