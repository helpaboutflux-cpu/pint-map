import snapshot from "./snapshot.json";
import { SITE, TABS, CHIPS, SORTS } from "./lib/config.js";
import {
  cityOf, placeBySlug, filterPlaces, searchPlaces, compactPlace, homeSections, trendList, christmasPicks, sortForList, nearbyPlaces,
} from "./lib/data.js";
import { checkLatestWeek } from "./lib/genrank.js";
import { getCityWeather } from "./lib/weather.js";
import { getKakaoPlace, cardFromDetail, isKakaoDomainOk, searchExplore, searchNearby } from "./lib/kakao.js";
import {
  renderHome, renderMap, renderCity, renderPlace, renderTrends, renderSaved, renderAbout, render404,
  renderRobots, renderSitemap, setKakaoOk, renderKakaoPlace,
} from "./lib/render.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=180, stale-while-revalidate=600",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=60",
  "Access-Control-Allow-Origin": "*",
};

function html(body, status = 200) { return new Response(body, { status, headers: HTML_HEADERS }); }
function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS }); }
function txt(body, type) { return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" } }); }

function validTab(v) { return TABS.some((t) => t.id === v) ? v : "all"; }
function validChip(v) { return CHIPS.some((c) => c.id === v) ? v : ""; }
function validSort(v) { return SORTS.some((s) => s.id === v) ? v : "trend"; }
function parseSlugs(v) { return String(v || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60); }
function parseNear(v) {
  if (!v) return null;
  const [lat, lon] = String(v).split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method;
    if (method !== "GET" && method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const rawPath = url.pathname.replace(/\/+$/, "") || "/";
    const simParam = url.searchParams.get("sim");
    const simError = simParam === "error";
    const simQuery = simParam === "error" ? "error" : simParam === "slow" ? "slow" : "";
    const getFreshness = () => checkLatestWeek(env, snapshot, simError);
    const kakaoOk = await isKakaoDomainOk(env);
    setKakaoOk(kakaoOk);

    try {
      // ---------- crawler / meta ----------
      if (rawPath === "/robots.txt") return txt(renderRobots(), "text/plain; charset=utf-8");
      if (rawPath === "/sitemap.xml") return txt(renderSitemap(snapshot), "application/xml; charset=utf-8");

      // ---------- API ----------
      if (rawPath === "/api/health") {
        return json({
          ok: true, service: "pint-map", name: "Pint", version: 2,
          week_start: snapshot.meta.week_start, prev_week_start: snapshot.meta.prev_week_start,
          edition: snapshot.meta.edition_label, methodology: snapshot.meta.methodology_version,
          counts: snapshot.meta.counts, cities: snapshot.cities.length,
          cityGroups: snapshot.cities.reduce((a, c) => { a[c.group || "local"] = (a[c.group || "local"] || 0) + 1; return a; }, {}),
          kakaoJsKeyPresent: true, kakaoDomainOk: kakaoOk, velomapsApi: "https://velomaps-api.helpaboutflux.workers.dev",
          explore: ["/api/explore?q=", "/api/nearby?lat=&lng="],
        });
      }
      if (rawPath === "/api/places") {
        const slugList = parseSlugs(url.searchParams.get("slugs"));
        if (slugList.length) {
          const list = slugList.map((s) => placeBySlug(snapshot, s)).filter(Boolean);
          return json({ count: list.length, places: list.map((p) => compactPlace(p)) });
        }
        const cityParam = url.searchParams.get("city") || "seoul";
        const city = cityParam === "all" ? null : (cityOf(snapshot, cityParam) || cityOf(snapshot, "seoul"));
        const tab = validTab(url.searchParams.get("tab"));
        const chip = validChip(url.searchParams.get("chip"));
        const q = url.searchParams.get("q") || "";
        const saved = parseSlugs(url.searchParams.get("saved"));
        const near = parseNear(url.searchParams.get("near"));
        let list = filterPlaces(snapshot, { city: city ? city.slug : "all", tab, chip, q, savedSlugs: chip === "saved" ? saved : null });
        const sort = validSort(url.searchParams.get("sort"));
        if (sort === "distance" && near) list = sortForList(list, "distance", near);
        return json({
          city: city ? city.slug : "all", cityName: city ? city.name : "전국", tab, chip, sort,
          count: list.length, near: near || null,
          places: list.map((p) => compactPlace(p, near)),
        });
      }
      if (rawPath === "/api/search") {
        const q = (url.searchParams.get("q") || "").trim();
        const list = searchPlaces(snapshot, q, 30);
        return json({ q, count: list.length, places: list.map((p) => compactPlace(p)) });
      }
      if (rawPath === "/api/explore") {
        const d = await searchExplore(env, snapshot, {
          q: url.searchParams.get("q") || "", lat: url.searchParams.get("lat"), lon: url.searchParams.get("lng") || url.searchParams.get("lon"),
          tab: validTab(url.searchParams.get("tab")),
        });
        return json(d);
      }
      if (rawPath === "/api/nearby") {
        const d = await searchNearby(env, snapshot, {
          lat: url.searchParams.get("lat"), lon: url.searchParams.get("lng") || url.searchParams.get("lon"),
          radius: url.searchParams.get("radius"), tab: validTab(url.searchParams.get("tab")),
        });
        return json(d);
      }
      if (rawPath === "/api/weather") {
        const cityParam = url.searchParams.get("city") || "seoul";
        const city = cityOf(snapshot, cityParam) || cityOf(snapshot, "seoul");
        const w = await getCityWeather(env, city);
        return json({ city: city.slug, cityName: city.name, weather: w });
      }
      if (rawPath === "/api/cards") {
        const slugs = parseSlugs(url.searchParams.get("slugs"));
        const cards = await Promise.all(slugs.map(async (slug) => {
          const p = placeBySlug(snapshot, slug);
          const liveKid = !p && /^kakao-(\d+)$/.test(slug) ? slug.slice(6) : null;
          if (!p && !liveKid) return { slug, ok: false, error: "NOT_FOUND" };
          const kid = p ? (p.kakao ? p.kakao.id : null) : liveKid;
          if (!kid) return { slug, ok: false, noKakao: true };
          const kd = await getKakaoPlace(env, kid, 3500);
          return cardFromDetail(slug, kd);
        }));
        return json({ count: cards.length, cards });
      }
      if (rawPath === "/api/place-detail") {
        const slug = url.searchParams.get("slug") || "";
        const p = placeBySlug(snapshot, slug);
        const liveKid = !p && /^kakao-(\d+)$/.test(slug) ? slug.slice(6) : null;
        if (!p && !liveKid) return json({ ok: false, error: "NOT_FOUND" }, 404);
        const kid = p ? (p.kakao ? p.kakao.id : null) : liveKid;
        if (!kid) return json({ slug: p.slug, ok: false, error: "NO_KAKAO_MATCH", name: p.name, cityName: p.cityName });
        const kd = await getKakaoPlace(env, kid, 5000);
        return json({ slug: p ? p.slug : slug, ok: !!kd.ok, kakaoId: kid, kakao: kd, card: cardFromDetail(p ? p.slug : slug, kd), error: kd.ok ? null : kd.error });
      }

      // ---------- pages ----------
      if (rawPath === "/about") {
        return html(renderAbout({ snap: snapshot }));
      }
      if (rawPath === "/saved") {
        return html(renderSaved({ snap: snapshot, weather: null, simQuery }));
      }
      if (rawPath === "/trends") {
        const theme = url.searchParams.get("theme") === "christmas" ? "christmas" : "";
        const cityParam = url.searchParams.get("city") || "";
        const city = cityParam ? cityOf(snapshot, cityParam) : null;
        const items = theme === "christmas" ? christmasPicks(snapshot, 10) : trendList(snapshot, { city: city ? city.slug : "all", limit: 60 });
        const wCity = city || cityOf(snapshot, "seoul");
        const [weather, freshness] = await Promise.all([getCityWeather(env, wCity), getFreshness()]);
        return html(renderTrends({ snap: snapshot, cities: snapshot.cities, city: city || null, items, theme, weather, freshness, simQuery }));
      }
      if (rawPath === "/map") {
        const city = cityOf(snapshot, url.searchParams.get("city") || "seoul") || cityOf(snapshot, "seoul");
        const tab = validTab(url.searchParams.get("tab"));
        const chip = validChip(url.searchParams.get("chip"));
        const sort = validSort(url.searchParams.get("sort"));
        const places = filterPlaces(snapshot, { city: city.slug, tab, chip });
        const [weather, freshness] = await Promise.all([getCityWeather(env, city), getFreshness()]);
        return html(renderMap({ snap: snapshot, city, weather, freshness, simQuery, places, tab, chip, sort }));
      }
      const mCity = rawPath.match(/^\/city\/([^/]+)$/);
      if (mCity) {
        let key;
        try { key = decodeURIComponent(mCity[1]); } catch { return html(render404({ snap: snapshot }), 404); }
        const city = cityOf(snapshot, key);
        if (!city) return html(render404({ snap: snapshot }), 404);
        const places = filterPlaces(snapshot, { city: city.slug });
        const [weather, freshness] = await Promise.all([getCityWeather(env, city), getFreshness()]);
        return html(renderCity({ snap: snapshot, city, weather, freshness, places, top: places.slice(0, 40), simQuery }));
      }
      const mPlace = rawPath.match(/^\/place\/([^/]+)$/);
      if (mPlace) {
        let slug;
        try { slug = decodeURIComponent(mPlace[1]); } catch { return html(render404({ snap: snapshot }), 404); }
        // Live Kakao Local search place (from /api/explore · /api/nearby): /place/kakao-{kakaoId}
        const mLive = slug.match(/^kakao-(\d+)$/);
        if (mLive) {
          const kid = mLive[1];
          const [freshness, kd] = await Promise.all([getFreshness(), getKakaoPlace(env, kid, 4500)]);
          if (!kd || !kd.ok) return html(render404({ snap: snapshot }), 404);
          return html(renderKakaoPlace({
            snap: snapshot, kid, kd, freshness, simQuery,
            lat: parseNear(`${url.searchParams.get("lat")},${url.searchParams.get("lon")}`)?.lat ?? null,
            lon: parseNear(`${url.searchParams.get("lat")},${url.searchParams.get("lon")}`)?.lon ?? null,
          }));
        }
        const place = placeBySlug(snapshot, slug) || snapshot.places.find((p) => p.id === slug);
        if (!place) return html(render404({ snap: snapshot }), 404);
        const [freshness, kd] = await Promise.all([
          getFreshness(),
          place.kakao ? getKakaoPlace(env, place.kakao.id, 3800) : Promise.resolve({ ok: false, error: "NO_KAKAO_MATCH" }),
        ]);
        return html(renderPlace({ snap: snapshot, place, nearby: nearbyPlaces(snapshot, place, 3), kd, freshness, simQuery, origin: null }));
      }
      if (rawPath === "/") {
        const city = cityOf(snapshot, url.searchParams.get("city") || "seoul") || cityOf(snapshot, "seoul");
        const tab = validTab(url.searchParams.get("tab"));
        const chip = validChip(url.searchParams.get("chip"));
        const sort = validSort(url.searchParams.get("sort"));
        const places = filterPlaces(snapshot, { city: city.slug, tab, chip });
        const [weather, freshness] = await Promise.all([getCityWeather(env, city), getFreshness()]);
        return html(renderHome({ snap: snapshot, city, weather, freshness, simQuery, places, tab, chip, sort }));
      }
      if (rawPath.startsWith("/api/")) return json({ error: "NOT_FOUND" }, 404);
      return html(render404({ snap: snapshot }), 404);
    } catch (e) {
      return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>잠시 오류가 났어요 | Pint</title><link rel="stylesheet" href="/styles.css"></head><body><main class="notfound-page"><div class="empty-art">P</div><h1>잠시 문제가 생겼어요</h1><p>페이지를 다시 불러와 주세요.</p><a class="btn btn-primary" href="/">Pint 탐색</a></main></body></html>`, 500);
    }
  },
};
