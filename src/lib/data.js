// Data helpers over the bundled Pint snapshot (GenRank.com measured places).
import { TAB_GROUPS } from "./config.js";

export const grQuestion = (slug, base = "https://www.genrank.com/ko-kr") => `${base}/q/${slug}`;
export const grEntitySearch = (name, base = "https://www.genrank.com/ko-kr") =>
  `${base}/search?q=${encodeURIComponent(name)}`;

export function haversineKm(aLat, aLon, bLat, bLon) {
  const R = 6371;
  const p = (d) => (d * Math.PI) / 180;
  const dLat = p(bLat - aLat), dLon = p(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p(aLat)) * Math.cos(p(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function cityOf(snap, slug) {
  return snap.cities.find((c) => c.slug === slug) || null;
}

export function placeBySlug(snap, slug) {
  return snap.places.find((p) => p.slug === slug) || null;
}

export function placeById(snap, id) {
  return snap.places.find((p) => p.id === id) || null;
}

export function trendScore(p) {
  let s = p.score || 0;
  if (p.trend) {
    s += Math.max(0, p.trend.delta || 0) * 0.4;
    if (p.trend.isNew) s += 12;
    if ((p.trend.rankDelta || 0) > 0) s += p.trend.rankDelta * 4;
  }
  return s;
}

export function sourceOf(p) {
  return p.source || "genrank";
}

export function rankOrder(a, b) {
  const sa = sourceOf(a), sb = sourceOf(b);
  if (sa !== sb) {
    const w = { genrank: 0, kakao: 1, overseas: 2 };
    return (w[sa] ?? 3) - (w[sb] ?? 3);
  }
  if (sa === "kakao") return (a.kakaoRank || 9999) - (b.kakaoRank || 9999) || a.name.localeCompare(b.name, "ko");
  if (sa === "overseas") return (b.sitelinks || 0) - (a.sitelinks || 0) || (a.wikidataRank || 999) - (b.wikidataRank || 999) || a.name.localeCompare(b.name, "ko");
  return trendScore(b) - trendScore(a) || b.mentions - a.mentions || (a.meanRank ?? 99) - (b.meanRank ?? 99) || a.name.localeCompare(b.name, "ko");
}

export function sortForList(list, sort = "trend", origin = null) {
  const arr = list.slice();
  if (sort === "distance" && origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lon)) {
    arr.forEach((p) => { p._d = haversineKm(origin.lat, origin.lon, p.lat, p.lon); });
    arr.sort((a, b) => a._d - b._d || rankOrder(a, b));
  } else {
    arr.sort(rankOrder);
  }
  return arr;
}

export function matchesTab(p, tab) {
  if (!tab || tab === "all") return true;
  const groups = TAB_GROUPS[tab] || [];
  return groups.includes(p.catGroup);
}

export function matchesChip(p, chip, savedSet) {
  if (!chip) return true;
  if (chip === "hot") return !!p.badge || (p.trend && (p.trend.delta || 0) >= 8);
  if (chip === "indoor") return (p.tags || []).includes("실내");
  if (chip === "solo") return (p.tags || []).includes("혼밥");
  if (chip === "date") return (p.tags || []).includes("데이트");
  if (chip === "saved") return savedSet ? savedSet.has(p.slug) : false;
  return true;
}

export function filterPlaces(snap, { city = "seoul", tab = "all", chip = "", q = "", savedSlugs = null } = {}) {
  const needle = String(q || "").trim().toLowerCase();
  const savedSet = savedSlugs ? new Set(savedSlugs) : null;
  let arr = snap.places.filter((p) => (city === "all" ? true : p.city === city));
  if (tab && tab !== "all") arr = arr.filter((p) => matchesTab(p, tab));
  if (chip) arr = arr.filter((p) => matchesChip(p, chip, savedSet));
  if (needle) {
    arr = arr.filter((p) =>
      p.name.toLowerCase().includes(needle) ||
      (p.hood || "").toLowerCase().includes(needle) ||
      p.cityName.toLowerCase().includes(needle) ||
      p.catShort.toLowerCase().includes(needle) ||
      (p.tags || []).some((t) => t.toLowerCase().includes(needle))
    );
  }
  return sortForList(arr, "trend");
}

export function searchPlaces(snap, q, limit = 24) {
  const needle = String(q || "").trim().toLowerCase();
  if (!needle) return [];
  const scored = [];
  for (const p of snap.places) {
    const name = p.name.toLowerCase();
    let s = 0;
    if (name === needle) s = 100;
    else if (name.startsWith(needle)) s = 80;
    else if (name.includes(needle)) s = 60;
    else if ((p.hood || "").toLowerCase().includes(needle)) s = 40;
    else if (p.cityName.toLowerCase().includes(needle)) s = 30;
    else if (p.catShort.toLowerCase().includes(needle)) s = 25;
    else if ((p.tags || []).some((t) => t.toLowerCase().includes(needle))) s = 20;
    if (s > 0) scored.push([s + Math.min(20, trendScore(p) / 8), p]);
  }
  scored.sort((a, b) => b[0] - a[0] || trendScore(b[1]) - trendScore(a[1]));
  return scored.slice(0, limit).map((x) => x[1]);
}

export function nearbyPlaces(snap, place, n = 3) {
  const same = snap.places.filter((p) => p.id !== place.id && p.city === place.city);
  same.forEach((p) => { p._dist = haversineKm(place.lat, place.lon, p.lat, p.lon); });
  same.sort((a, b) => {
    const sameCatA = a.catGroup === place.catGroup ? 0 : 1;
    const sameCatB = b.catGroup === place.catGroup ? 0 : 1;
    return sameCatA - sameCatB || a._dist - b._dist || trendScore(b) - trendScore(a);
  });
  const sameGroup = same.filter((p) => p.catGroup === place.catGroup).slice(0, n);
  if (sameGroup.length >= n) return sameGroup;
  const rest = same.filter((p) => p.catGroup !== place.catGroup).slice(0, n - sameGroup.length);
  return sameGroup.concat(rest);
}

export function topOf(list, n) {
  return sortForList(list, "trend").slice(0, n);
}

export function trendList(snap, { city = "all", limit = 60 } = {}) {
  const arr = snap.places.filter((p) => (city === "all" || p.city === city) && p.badge);
  arr.sort((a, b) => {
    const rank = (p) => (p.trend && p.trend.isNew ? 40 : (p.trend && p.trend.rankDelta ? p.trend.rankDelta * 8 : 0)) + Math.max(0, (p.trend && p.trend.delta) || 0) * 0.5;
    return rank(b) - rank(a) || b.mentions - a.mentions;
  });
  return arr.slice(0, limit);
}

// 12월 크리스마스 시즌 테마 — GenRank 명소·문화·카페 실측 상위에서 고른다.
export function christmasPicks(snap, n = 10) {
  const pool = snap.places.filter((p) => ["attractions", "cultural", "cafe"].includes(p.catGroup));
  const seoul = pool.filter((p) => p.city === "seoul");
  const arr = sortForList(seoul.length >= n ? seoul : pool, "trend");
  return arr.slice(0, n);
}

export function homeSections(snap, citySlug = "seoul") {
  const city = cityOf(snap, citySlug) || cityOf(snap, "seoul");
  const inCity = snap.places.filter((p) => p.city === city.slug);
  const dining = topOf(inCity.filter((p) => p.catGroup === "dining"), 6);
  const cafe = topOf(inCity.filter((p) => p.catGroup === "cafe" || p.catGroup === "study"), 6);
  const places = topOf(inCity.filter((p) => ["attractions", "cultural", "parks", "beaches", "camp"].includes(p.catGroup)), 6);
  const rising = topOf(inCity.filter((p) => p.badge), 6);
  return { city, dining, cafe, places, rising };
}

export function compactPlace(p, origin = null) {
  const o = {
    id: p.id, slug: p.slug, name: p.name, city: p.city, cityName: p.cityName, hood: p.hood, q: (p.srcs && p.srcs[0] && p.srcs[0].q) || "",
    lat: p.lat, lon: p.lon, cat: p.cat, catShort: p.catShort, catGroup: p.catGroup,
    tags: p.tags, mentions: p.mentions, score: p.score, badge: p.badge, hot: p.hot,
    trend: p.trend ? { delta: p.trend.delta, rankDelta: p.trend.rankDelta, isNew: p.trend.isNew, rankNow: p.trend.rankNow, historySize: p.trend.historySize } : null,
    hasKakao: !!p.kakao,
    source: sourceOf(p),
    kakaoId: p.kakao ? p.kakao.id : null,
    kakaoRank: p.kakaoRank || null,
    sitelinks: p.sitelinks || null,
    wikipediaUrl: p.wikipedia ? p.wikipedia.url : null,
    wikidataUrl: p.wikidataUrl || null,
    googleMapsUrl: p.googleMapsUrl || null,
    live: !!p.live,
  };
  if (origin) {
    const d = Math.round(haversineKm(origin.lat, origin.lon, p.lat, p.lon) * 10) / 10;
    o.distanceKm = p.distanceKm != null ? p.distanceKm : d;
  }
  return o;
}

export function placeHeadline(p) {
  const src = sourceOf(p);
  if (src === "kakao") return [p.catShort, p.hood, "카카오맵 기준"].filter(Boolean).join(" · ");
  if (src === "overseas") return [p.catShort, p.hood, "위키백과·위키데이터 기준"].filter(Boolean).join(" · ");
  const parts = [p.catShort];
  if (p.hood) parts.push(p.hood);
  parts.push(`AI 6곳 중 ${p.mentions}곳 추천`);
  return parts.join(" · ");
}

export function trendSentence(p) {
  const src = sourceOf(p);
  if (src === "kakao") return `카카오맵에서 찾은 ${p.cityName}의 실제 장소예요. 이 지역은 GenRank AI 실측 질문이 아직 없어 AI 점수·순위는 표시하지 않아요.`;
  if (src === "overseas") return `해외 장소예요. 위키데이터·한국어 위키백과에 등재된 명소이고, 카카오맵 상세 정보는 지원하지 않아요.`;
  if (!p.trend) return p.mentions >= 4 ? `AI 6곳 중 ${p.mentions}곳이 공통으로 꼽았어요.` : `AI 6곳 중 ${p.mentions}곳이 꼽았어요.`;
  const t = p.trend;
  if (t.isNew) return `지난주(${t.prevMentions ? t.prevMentions + "곳" : "0곳"})에는 없던 곳이 이번 주 ${t.mentions}곳의 AI에 새로 꼽혔어요.`;
  if (t.rankDelta > 0) return `지난주 ${t.rankPrev}위에서 이번 주 ${t.rankNow}위로 ${t.rankDelta}계단 올랐어요 (합의 점수 +${t.delta}).`;
  if (t.rankDelta < 0) return `지난주 ${t.rankPrev}위에서 이번 주 ${t.rankNow}위로 내려갔어요 (합의 점수 ${t.delta}).`;
  return `지난주와 같은 ${t.rankNow}위예요 (합의 점수 ${t.delta >= 0 ? "+" : ""}${t.delta}).`;
}

export function topRankLabel(p) {
  if (!p.trend || !p.trend.rankNow) return null;
  const q = p.srcs && p.srcs[0] ? p.srcs[0].q : "";
  return { rank: p.trend.rankNow, total: p.trend.historySize || 10, q };
}
