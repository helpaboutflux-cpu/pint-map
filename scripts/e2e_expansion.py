#!/usr/bin/env python3
"""Pint (핀트) expansion E2E — Gimpo/전국 28개 도시 + 해외 12개 도시 + 실시간 카카오맵 검색 검증.

Env:
  E2E_BASE  default https://pint-map.helpaboutflux.workers.dev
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

BASE = os.environ.get("E2E_BASE", "https://pint-map.helpaboutflux.workers.dev").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/pint-map/qa-shots")
os.makedirs(OUT, exist_ok=True)
SNAP = json.load(open("/workspace/work/pint-map/src/snapshot.json", encoding="utf-8"))
PLACES = SNAP["places"]
CITIES = SNAP["cities"]
results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail != "" else ""), flush=True)
    return ok


def http_get(path, timeout=60):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "PintMap-E2E/2.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}


def title_of(html):
    m = re.search(r"<title>(.*?)</title>", html, re.S)
    return m.group(1) if m else ""


EMOJI_RE = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")


def run_http():
    st, b, _ = http_get("/api/health")
    j = json.loads(b)
    c = j.get("counts", {})
    check("health 200 + v2", st == 200 and j.get("ok") and j.get("version") == 2)
    check("health 40 cities (28 domestic + 12 overseas)", j.get("cities") == 40 and c.get("domesticCities") == 28 and c.get("overseasCities") == 12, c)
    check("health 1947 places · sources", c.get("places") == 1947 and c.get("genrankPlaces") == 1622 and c.get("kakaoPlaces") == 51 and c.get("overseasPlaces") == 274, c)
    check("health city groups", j.get("cityGroups", {}).get("seoul") == 1 and j.get("cityGroups", {}).get("metro") == 12 and j.get("cityGroups", {}).get("local") == 15 and j.get("cityGroups", {}).get("overseas") == 12, j.get("cityGroups"))

    # all 40 city SSR pages
    ok_cities, bad = 0, []
    for ct in CITIES:
        st, b, _ = http_get(f"/city/{ct['slug']}")
        ok = st == 200 and ct["name"] in title_of(b) and f"/og/city-{ct['slug']}.png" in b and "출처: GenRank.com" in b
        if ok:
            ok_cities += 1
        else:
            bad.append((ct["slug"], st))
    check("40 city SSR pages 200 (title/og/출처)", ok_cities == 40, f"{ok_cities}/40 bad={bad[:4]}")

    # Gimpo city page
    st, g, _ = http_get("/city/gimpo")
    g_names = [p["name"] for p in PLACES if p["city"] == "gimpo"]
    check("/city/gimpo 200 trеnd title", st == 200 and "김포" in title_of(g) and "45곳" in g, title_of(g)[:80])
    check("/city/gimpo GenRank real data (AI 6곳, 원문 질문, 개별 장소)", "AI 6곳" in g and "genrank.com/ko-kr/q/places-" in g and any(n in g for n in g_names[:10]), g_names[:4])
    check("/city/gimpo place cards + photos hook", g.count('class="pcard"') >= 30 and "data-thumb=" in g)
    check("/city/gimpo no emoji", not EMOJI_RE.search(g))

    # Sokcho (Kakao-only) honesty
    st, so, _ = http_get("/city/sokcho")
    check("/city/sokcho 200 + 카카오맵 기준", st == 200 and "카카오맵 기준" in so and "속초" in title_of(so))
    check("/city/sokcho honest: AI 실측 없음 + 점수 없음", "AI 실측 질문이 아직 없는 지역" in so and "AI 점수·순위는 표시하지 않습니다" in so)
    check("/city/sokcho has no fake AI mention count", "AI 6곳 중" not in re.sub(r"<[^>]+>", " ", so))

    # Overseas (Tokyo)
    st, tk, _ = http_get("/city/tokyo")
    check("/city/tokyo 200 + 해외·위키 기준", st == 200 and "위키백과·위키데이터" in tk and "도쿄" in title_of(tk))
    check("/city/tokyo OpenFreeMap forced (kakaoOk false in boot)", '"kakaoOk":false' in tk.replace(" ", ""))
    check("/city/tokyo GenRank 해외 여행 질문 실측 card", "GenRank.com 해외 여행 질문 실측" in tk and "여행하기 가장 좋은 도시는?" in tk and "genrank.com/ko-kr/q/cities-visit-travelers-ko" in tk)
    check("/city/tokyo 도쿄 스카이트리 present", "도쿄 스카이트리" in tk)

    # Seoul untouched
    st, se, _ = http_get("/city/seoul")
    check("/city/seoul still 323곳 + GenRank", st == 200 and "323곳" in se and "AI 6곳" in se)
    st, bs, _ = http_get("/city/busan")
    check("/city/busan still 124곳", st == 200 and "124곳" in bs)

    # place details
    gp = next(p for p in PLACES if p["city"] == "gimpo" and p["mentions"] >= 4)
    st, gpl, _ = http_get("/place/" + urllib.parse.quote(gp["slug"]))
    check("Gimpo place SSR (GenRank 실측 + 카카오 정보)", st == 200 and gp["name"] in gpl and "AI 6곳 중" in gpl and "genrank.com/ko-kr/q/" in gpl and ("카카오" in gpl))
    check("Gimpo place 출처 GenRank.com + edition", "출처: GenRank.com" in gpl and SNAP["meta"]["edition_label"] in gpl)

    tp = next(p for p in PLACES if p["city"] == "tokyo" and p.get("wikipedia"))
    st, tpl, _ = http_get("/place/" + urllib.parse.quote(tp["slug"]))
    check("Tokyo place SSR: 해외 장소 · 카카오 상세 미지원", st == 200 and "해외 장소 · 카카오 상세 미지원" in tpl, tp["slug"])
    check("Tokyo place SSR: Google Maps 길찾기 기본 + 위키백과 원문", "Google Maps 길찾기" in tpl and "위키백과 원문 보기" in tpl and "ko.wikipedia.org" in tpl)
    ev_card = (re.search(r'<section class="info-card eval-card">(.*?)</section>', tpl, re.S) or [None, ""])[1]
    ev_line = (re.search(r'<p class="eval-line">(.*?)</p>', tpl, re.S) or [None, ""])[1]
    ev_line_txt = re.sub(r"<[^>]+>", " ", ev_line)
    check("Tokyo place SSR: no fake place-level AI score (eval card)", "AI 6곳 중" not in ev_line_txt and "1순위" not in tpl and "평균 " not in re.sub(r"<[^>]+>", " ", ev_card) and "도시 단위 측정값" in re.sub(r"<[^>]+>", " ", ev_card), ev_line_txt.strip())

    sp = next(p for p in PLACES if p["city"] == "sokcho")
    st, spl, _ = http_get("/place/" + urllib.parse.quote(sp["slug"]))
    check("Sokcho place SSR: 카카오맵 기준 + AI 실측 없음", st == 200 and "카카오맵 기준" in spl and "AI 실측 없음" in spl and "AI 6곳 중" not in re.sub(r"<[^>]+>", " ", spl.split("주변 다른 장소")[0]))

    # explore / nearby APIs (live Kakao Local from the Worker)
    st, eb, _ = http_get("/api/explore?q=" + urllib.parse.quote("김포 장기동"))
    e = json.loads(eb)
    check("/api/explore 김포 장기동 → live places", st == 200 and e.get("count", 0) >= 10 and all(p["source"] == "kakao" for p in e["places"][:10]), f"n={e.get('count')} region={e.get('regionLabel')}")
    check("/api/explore matchedCity gimpo + regionLabel", (e.get("matchedCity") or {}).get("slug") == "gimpo" and "김포" in (e.get("regionLabel") or ""), e.get("regionLabel"))
    check("/api/explore places have real coords/kakao id/category", all(p.get("kakaoId") and p.get("lat") and p.get("catShort") for p in e["places"][:10]), e["places"][0]["name"] if e["places"] else "")
    names = [p["name"] for p in e["places"]]
    check("/api/explore 김포 장기동 result names are Gimpo places", any("장기" in (p.get("hood") or "") or "김포" in p["name"] or "장기" in p["name"] for p in e["places"][:10]), names[:5])

    st, eb2, _ = http_get("/api/explore?q=" + urllib.parse.quote("구래역"))
    e2 = json.loads(eb2)
    check("/api/explore 구래역 → live places (station + 주변)", st == 200 and e2.get("count", 0) >= 5 and any("구래" in p["name"] for p in e2["places"]), f"n={e2.get('count')} top={[p['name'] for p in e2['places'][:3]]}")

    st, nb, _ = http_get("/api/nearby?lat=37.6445&lng=126.6710")
    n = json.loads(nb)
    check("/api/nearby (김포 장기동) → live places with distance", st == 200 and n.get("count", 0) >= 10 and all(p["source"] == "kakao" for p in n["places"][:8]), f"n={n.get('count')} top={n['places'][0]['name'] if n['places'] else ''}")
    check("/api/nearby nearest is in 장기동/김포", any(("장기동" == (p.get("hood") or "")) or "김포" in p["name"] for p in n["places"][:3]), [p["name"] for p in n["places"][:3]])

    # live detail from explore result
    kid = e["places"][0]["kakaoId"]
    st, lp, _ = http_get(f"/place/kakao-{kid}?lat={e['places'][0]['lat']}&lon={e['places'][0]['lon']}")
    check("/place/kakao-{id} live detail 200 (카카오맵 실시간 검색)", st == 200 and "카카오맵 실시간 검색" in lp and "AI 실측 평가 없음" in lp)
    st, cb, _ = http_get("/api/cards?slugs=kakao-" + kid)
    cards = json.loads(cb).get("cards", [])
    check("/api/cards kakao-{id} → photo/open detail", st == 200 and cards and cards[0].get("ok") and cards[0].get("photoThumb"), cards[0].get("open", {}).get("status") if cards else "")

    # sitemap / robots
    st, sm, _ = http_get("/sitemap.xml")
    n_urls = sm.count("<loc>")
    check("sitemap includes 40 cities + 1947 places", st == 200 and n_urls >= 1947 + 40 + 4 and "/city/gimpo" in sm and "/city/tokyo" in sm and "/city/sokcho" in sm, f"{n_urls} urls")
    st, rb, _ = http_get("/robots.txt")
    check("robots.txt allow + sitemap", st == 200 and "Allow: /" in rb and "Sitemap:" in rb)

    # about page
    st, ab, _ = http_get("/about")
    check("/about explains regional data sources + explore APIs", st == 200 and "/api/explore" in ab and "위키데이터" in ab and "카카오맵 기준" in ab)

    # OG cards for all cities
    bad_og = []
    for ct in CITIES[:6] + [c for c in CITIES if c["slug"] in ("gimpo", "tokyo", "sokcho", "newyork")]:
        req = urllib.request.Request(BASE + f"/og/city-{ct['slug']}.png", method="HEAD", headers={"User-Agent": "PintMap-E2E/2.0"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.status != 200:
                    bad_og.append(ct["slug"])
        except Exception:
            bad_og.append(ct["slug"])
    check("OG cards served (new cities)", not bad_og, bad_og)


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
                return
            self.failed.append(r.url[:160] + " " + f)
        page.on("requestfailed", _fail)

    def reset(self):
        self.errors.clear()
        self.failed.clear()


def overflow(page):
    return page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")


def wait_img_count(page, sel, minimum, timeout=16000):
    try:
        page.wait_for_function("([sel, m]) => [...document.querySelectorAll(sel)].slice(0, 8).filter(i => i.naturalWidth > 0).length >= m", arg=[sel, minimum], timeout=timeout)
    except Exception:
        pass
    return page.evaluate("(sel) => [...document.querySelectorAll(sel)].slice(0, 8).filter(i => i.naturalWidth > 0).length", sel)


def run_desktop(p):
    b = launch(p)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR",
                        geolocation={"latitude": 37.6445, "longitude": 126.6710}, permissions=["geolocation"])
    page = ctx.new_page()
    page.set_default_timeout(25000)
    obs = Obs(page)
    try:
        # ---- 1) /map (Seoul) → city picker tabs → search 김포 → 전환 ----
        page.goto(BASE + "/map?city=seoul", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        obs.reset()
        page.wait_for_timeout(400)
        check("D map seoul loads (list + pins)", page.locator("#placeList .rank-row").count() > 20 and page.locator(".pin").count() >= 5, page.locator("#listCount").inner_text())
        check("D map GenRank badge (seoul)", page.locator(".map-badge").inner_text().strip() == "GenRank.com")
        page.click("#cityBtn")
        page.wait_for_timeout(400)
        check("D city sheet opens with 40 cells", page.locator("#citySheet").is_visible() and page.locator("#cityGrid .city-cell").count() == 40)
        tabs_txt = page.locator("#cityGroupTabs .city-group-tab").all_inner_texts()
        check("D city picker 4 region tabs (서울/경기·인천/지방/해외)", len(tabs_txt) == 4 and "서울" in tabs_txt[0] and "경기·인천" in tabs_txt[1] and "지방" in tabs_txt[2] and "해외" in tabs_txt[3], tabs_txt)
        vis_metro = page.evaluate("() => [...document.querySelectorAll('#cityGrid .city-cell')].filter(c => !c.hidden).map(c => c.dataset.city)")
        check("D default tab = 서울 shows only seoul", vis_metro == ["seoul"], vis_metro)
        page.locator('#cityGroupTabs [data-city-group="metro"]').click()
        page.wait_for_timeout(300)
        vis_metro = page.evaluate("() => [...document.querySelectorAll('#cityGrid .city-cell')].filter(c => !c.hidden).map(c => c.dataset.city)")
        check("D 경기·인천 tab (12 cities incl gimpo)", len(vis_metro) == 12 and "gimpo" in vis_metro and "suwon" in vis_metro, vis_metro)
        page.fill("#citySheetSearch", "김포")
        page.wait_for_timeout(400)
        vis_kimpo = page.evaluate("() => [...document.querySelectorAll('#cityGrid .city-cell')].filter(c => !c.hidden).map(c => c.dataset.city)")
        check("D city search '김포' → gimpo only", vis_kimpo == ["gimpo"], vis_kimpo)
        page.screenshot(path=os.path.join(OUT, "desktop-city-picker-gimpo.png"))
        page.locator('#cityGrid .city-cell[data-city="gimpo"]').click()
        page.wait_for_timeout(3800)
        lc = page.locator("#listCount").inner_text()
        check("D city switch → 김포 45곳", "김포" in lc and "45곳" in lc, lc)
        check("D gimpo list shows AI 실측 row + GenRank link", "AI 6곳 중" in page.locator("#placeList .rank-row").first.inner_text() and page.locator("#placeList .rank-src").count() >= 1,
              page.locator("#placeList .rank-row .rank-name").first.inner_text())
        check("D gimpo pins on map", page.locator(".pin").count() >= 5, page.locator(".pin").count())
        g_thumbs = wait_img_count(page, "#placeList .rank-thumb img", 2)
        check("D gimpo list photos load (카카오 상세)", g_thumbs >= 2, f"{g_thumbs}/8")
        g_status = page.evaluate("() => [...document.querySelectorAll('#placeList .status-pill')].slice(0, 10).map(e => e.textContent)")
        check("D gimpo open status loaded (영업중/영업전/…)", any(t in ("영업중", "영업전", "브레이크타임", "오늘 휴무", "영업 준비중") for t in g_status), g_status[:5])
        page.screenshot(path=os.path.join(OUT, "desktop-gimpo.png"))

        # ---- 2) real-time explore: map search "김포 장기동" ----
        page.fill("#mapSearchInput", "김포 장기동")
        page.wait_for_timeout(2600)
        lc2 = page.locator("#listCount").inner_text()
        rows2 = page.locator("#placeList .rank-row").count()
        live_chip = page.locator("#placeList .rank-ai-alt").count()
        check("D explore '김포 장기동' → live results in list", ("김포 장기동" in lc2) and rows2 >= 8 and live_chip >= 8, f"{lc2} rows={rows2} live={live_chip}")
        check("D explore label shows 카카오 실시간 + region", "카카오맵 실시간" in page.locator("#placeList").inner_text() or "실시간 검색" in lc2, lc2)
        check("D explore pins refreshed on map", page.locator(".pin").count() >= 5, page.locator(".pin").count())
        page.screenshot(path=os.path.join(OUT, "desktop-explore-gimpo.png"))
        # select first live row → preview → detail
        page.locator("#placeList .rank-main").first.click()
        page.wait_for_timeout(700)
        check("D live row → preview card", page.locator("#previewCard").is_visible() and page.locator("#previewCard .preview-name").inner_text().strip() != "")
        href = page.locator("#previewCard .preview-cta").get_attribute("href")
        check("D live preview detail link (/place/kakao-…)", href and "/place/kakao-" in href, href)

        # search 구래역
        page.fill("#mapSearchInput", "구래역")
        page.wait_for_timeout(2600)
        lc3 = page.locator("#listCount").inner_text()
        names3 = page.locator("#placeList .rank-name").all_inner_texts()[:12]
        check("D explore '구래역' → live nearby places", page.locator("#placeList .rank-row").count() >= 5 and any("구래" in n for n in names3), f"{lc3} {names3[:4]}")

        # clear search
        page.click("#mapSearchClear")
        page.wait_for_timeout(1500)
        check("D clear search → back to gimpo 45곳", "45곳" in page.locator("#listCount").inner_text(), page.locator("#listCount").inner_text())

        # ---- 3) 내 위치 → 실시간 주변 ----
        page.evaluate("() => window.scrollTo(0,0)")
        page.click("#locateBtn")
        page.wait_for_timeout(3000)
        lc4 = page.locator("#listCount").inner_text()
        rows4 = page.locator("#placeList .rank-row").count()
        check("D locate → 내 주변 실시간 nearby results", ("내 주변" in lc4) and rows4 >= 5 and page.locator("#placeList .rank-ai-alt").count() >= 3, f"{lc4} rows={rows4}")
        page.screenshot(path=os.path.join(OUT, "desktop-nearby.png"))
        check("D desktop no console errors (flows)", not obs.errors, obs.errors[:2])
        check("D desktop no failed requests", not obs.failed, obs.failed[:2])
        check("D desktop no horizontal overflow", overflow(page) == 0, overflow(page))

        # ---- 4) /city/gimpo desktop ----
        page.goto(BASE + "/city/gimpo", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        obs.reset()
        check("D /city/gimpo h1 + lede", "김포 트렌드 지도" in page.locator("h1").inner_text() and "45곳" in page.locator(".lede").inner_text())
        check("D /city/gimpo cards + map pins", page.locator(".card-grid .pcard").count() >= 30 and page.locator(".pin").count() >= 5)
        check("D /city/gimpo 출처 GenRank.com", "출처: GenRank.com" in page.locator(".city-head").inner_text())
        img_ok = wait_img_count(page, ".pcard img", 2)
        check("D /city/gimpo real photos load", img_ok >= 2, f"{img_ok}/8")
        check("D /city/gimpo no console errors", not obs.errors, obs.errors[:2])

        # ---- 5) /city/tokyo (overseas → OpenFreeMap) ----
        page.goto(BASE + "/city/tokyo", wait_until="domcontentloaded")
        page.wait_for_timeout(4200)
        obs.reset()
        eng = page.evaluate("() => (window.PintMap && document.querySelector('#map')) ? window.PintMap.engineOf(document.querySelector('#map')) : null")
        check("D /city/tokyo h1 + 위키 기준 lede", "도쿄 여행 명소" in page.locator("h1").inner_text() and "위키데이터" in page.locator(".lede").inner_text())
        check("D /city/tokyo map uses OpenFreeMap (overseas, engine=ofm)", eng == "ofm", eng)
        check("D /city/tokyo pins + cards", page.locator(".pin").count() >= 5 and page.locator(".card-grid .pcard").count() >= 10, page.locator(".pin").count())
        check("D /city/tokyo GenRank 해외 여행 질문 실측 block", "GenRank.com 해외 여행 질문 실측" in page.locator(".city-genrank-overseas").inner_text())
        page.screenshot(path=os.path.join(OUT, "desktop-tokyo.png"))
        # open first overseas place
        first = page.locator(".card-grid .pcard-main").first.get_attribute("href")
        page.goto(BASE + first, wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        check("D overseas detail: 해외 장소 · 카카오 상세 미지원", "해외 장소 · 카카오 상세 미지원" in page.locator(".detail-page").inner_text())
        check("D overseas detail: Google Maps 길찾기 기본 버튼", page.locator(".actions .btn-primary").inner_text().find("Google Maps 길찾기") >= 0)
        check("D overseas detail: 위키백과 원문 링크", page.locator(".eval-card .eval-link").get_attribute("href").startswith("https://ko.wikipedia.org/"))
        dm_eng = page.evaluate("() => (window.PintMap && document.querySelector('#map')) ? window.PintMap.engineOf(document.querySelector('#map')) : null")
        check("D overseas detail map: OpenFreeMap (engine=ofm)", dm_eng == "ofm", dm_eng)
        page.screenshot(path=os.path.join(OUT, "desktop-tokyo-place.png"))
        check("D overseas pages no console errors", not obs.errors, obs.errors[:2])
        check("D overseas pages no horizontal overflow", overflow(page) == 0, overflow(page))

        # ---- 6) /city/sokcho (Kakao-only) ----
        page.goto(BASE + "/city/sokcho", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        obs.reset()
        check("D /city/sokcho 카카오맵 기준 + honest notice", "카카오맵 기준" in page.locator(".city-head").inner_text() and "AI 실측 질문이 아직 없는 지역" in page.locator(".lede").inner_text() and "AI 점수·순위는 표시하지 않습니다" in page.locator(".lede").inner_text())
        check("D /city/sokcho cards/pins + badges", page.locator(".pcard").count() >= 20 and page.locator(".pin").count() >= 5 and page.locator(".badge-kakao").count() >= 5)
        sp_photo = wait_img_count(page, ".pcard img", 1)
        check("D /city/sokcho photos load", sp_photo >= 1, f"{sp_photo}/8")
        page.screenshot(path=os.path.join(OUT, "desktop-sokcho.png"))
        check("D /city/sokcho no console errors", not obs.errors, obs.errors[:2])
    finally:
        b.close()


def run_mobile(p):
    b = launch(p)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR",
                        geolocation={"latitude": 37.6445, "longitude": 126.6710}, permissions=["geolocation"])
    page = ctx.new_page()
    page.set_default_timeout(25000)
    obs = Obs(page)
    try:
        # mobile /city/gimpo SSR screenshot
        page.goto(BASE + "/city/gimpo", wait_until="domcontentloaded")
        page.wait_for_timeout(3600)
        obs.reset()
        check("M /city/gimpo h1 + 45곳", "김포 트렌드 지도" in page.locator("h1").inner_text() and "45곳" in page.locator(".lede").inner_text())
        check("M /city/gimpo pins + cards", page.locator(".pin").count() >= 5 and page.locator(".pcard").count() >= 20)
        check("M /city/gimpo no horizontal overflow", overflow(page) == 0, overflow(page))
        page.screenshot(path=os.path.join(OUT, "mobile-gimpo.png"))
        page.evaluate("() => window.scrollTo(0, 760)")
        p_ok = wait_img_count(page, ".pcard img", 1)
        check("M /city/gimpo photos load", p_ok >= 1, f"{p_ok}/8")
        page.screenshot(path=os.path.join(OUT, "mobile-gimpo-list.png"))
        check("M /city/gimpo no console errors", not obs.errors, obs.errors[:2])

        # mobile /map → city picker → 김포
        page.goto(BASE + "/map", wait_until="domcontentloaded")
        page.wait_for_timeout(3600)
        obs.reset()
        check("M map loads (pending no errors)", page.locator("#placeList .rank-row").count() > 20)
        # open picker
        page.evaluate("() => document.querySelector('#cityBtn').click()")
        page.wait_for_timeout(400)
        check("M city sheet opens (40 cells, 4 tabs)", page.locator("#citySheet").is_visible() and page.locator("#cityGrid .city-cell").count() == 40 and page.locator("#cityGroupTabs .city-group-tab").count() == 4)
        page.locator('#cityGroupTabs [data-city-group="metro"]').click()
        page.wait_for_timeout(300)
        page.fill("#citySheetSearch", "김포")
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, "mobile-city-picker.png"))
        vis = page.evaluate("() => [...document.querySelectorAll('#cityGrid .city-cell')].filter(c => !c.hidden).map(c => c.dataset.city)")
        check("M city picker search 김포 → 1 cell", vis == ["gimpo"], vis)
        page.locator('#cityGrid .city-cell[data-city="gimpo"]').click()
        page.wait_for_timeout(3600)
        lc = page.locator("#listCount").inner_text()
        check("M city switch → 김포 45곳", "김포" in lc and "45곳" in lc, lc)
        # open sheet mid to see list
        page.evaluate("() => { const p=document.querySelector('#panel'); if(p.dataset.snap==='peek') document.querySelector('#sheetHandle').click(); }")
        page.wait_for_timeout(1400)
        page.screenshot(path=os.path.join(OUT, "mobile-gimpo-map.png"))
        check("M gimpo pins + list rows + AI 실측", page.locator(".pin").count() >= 5 and page.locator("#placeList .rank-row").count() >= 20 and "AI 6곳 중" in page.locator("#placeList").inner_text())
        check("M gimpo no horizontal overflow", overflow(page) == 0, overflow(page))

        # mobile explore via map search: 김포 장기동
        page.evaluate("() => document.querySelector('#sheetHandle').click()")
        page.wait_for_timeout(500)
        page.fill("#mapSearchInput", "김포 장기동")
        page.wait_for_timeout(2800)
        lc2 = page.locator("#listCount").inner_text()
        check("M explore '김포 장기동' live results", "김포 장기동" in lc2 and page.locator("#placeList .rank-row").count() >= 8 and page.locator("#placeList .rank-ai-alt").count() >= 8, lc2)
        page.evaluate("() => { const p=document.querySelector('#panel'); if(p.dataset.snap==='peek') document.querySelector('#sheetHandle').click(); }")
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(OUT, "mobile-explore-gimpo.png"))
        check("M explore pins on map", page.locator(".pin").count() >= 5, page.locator(".pin").count())
        check("M explore no horizontal overflow", overflow(page) == 0, overflow(page))

        # mobile home search overlay: sticky search → live
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(2400)
        page.click("#homeSearchBtn")
        page.wait_for_timeout(300)
        page.fill("#searchOverlayInput", "김포 장기동")
        page.wait_for_timeout(2600)
        check("M home overlay search → 카카오맵 실시간 검색 section", page.locator(".sr-group-live").count() >= 1 and page.locator(".sr-item").count() >= 6, page.locator(".sr-item").count())
        page.screenshot(path=os.path.join(OUT, "mobile-search-live.png"))
        # open a live result
        live_item = page.locator(".sr-group-live ~ .sr-item, .sr-item").filter(has=page.locator(".badge-live")).first
        if live_item.count():
            href = live_item.get_attribute("href")
            live_item.click()
            page.wait_for_url("**/place/**", timeout=10000)
            page.wait_for_timeout(2500)
            check("M live search item → 실시간 장소 상세", "카카오맵 실시간 검색" in page.locator(".detail-page").inner_text() and "AI 실측 평가 없음" in page.locator(".detail-page").inner_text(), page.url)
        else:
            check("M live search item → 실시간 장소 상세", False, "no live item")

        # mobile tokyo city
        page.goto(BASE + "/city/tokyo", wait_until="domcontentloaded")
        page.wait_for_timeout(4200)
        obs.reset()
        tk_eng = page.evaluate("() => (window.PintMap && document.querySelector('#map')) ? window.PintMap.engineOf(document.querySelector('#map')) : null")
        check("M /city/tokyo OpenFreeMap (engine=ofm) + pins", tk_eng == "ofm" and page.locator(".pin").count() >= 5, tk_eng)
        check("M /city/tokyo no horizontal overflow", overflow(page) == 0, overflow(page))
        page.screenshot(path=os.path.join(OUT, "mobile-tokyo.png"))
        check("M /city/tokyo no console errors", not obs.errors, obs.errors[:2])

        # mobile seoul regression (quick)
        page.goto(BASE + "/map?city=seoul", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        obs.reset()
        check("M seoul regression: 323곳 + GenRank badge", "323곳" in page.locator("#listCount").inner_text() and page.locator(".map-badge").inner_text().strip() == "GenRank.com")
        check("M map no console errors (all flows)", not obs.errors, obs.errors[:2])
        check("M map no failed requests", not obs.failed, obs.failed[:2])
    finally:
        b.close()


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    if which in ("http", "all"):
        run_http()
    if which in ("desktop", "all"):
        with sync_playwright() as p:
            run_desktop(p)
    if which in ("mobile", "all"):
        with sync_playwright() as p:
            run_mobile(p)
    ok = sum(1 for r in results if r["ok"])
    print(f"\n=== {ok}/{len(results)} passed ===", flush=True)
    with open(os.path.join(OUT, "e2e-expansion-results.json"), "w", encoding="utf-8") as f:
        json.dump({"base": BASE, "passed": ok, "total": len(results), "results": results}, f, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, f"e2e-expansion-{which}.json"), "w", encoding="utf-8") as f:
        json.dump({"base": BASE, "passed": ok, "total": len(results), "results": results}, f, ensure_ascii=False, indent=1)
    if ok != len(results):
        print("FAILED:", [r["name"] for r in results if not r["ok"]], flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
