// Kakao place detail via the Velo Maps Cloudflare Worker proxy (velomaps-api /place).
// velomaps-api calls place.map.kakao.com panel3 server-side (no secret key involved),
// normalizes hours / phone / road address / roadview / photo / menu / rating, and
// caches on the edge (6h). Pint adds its own 6h Cache API layer and never invents
// details: any failure returns { ok:false } so the UI can say "카카오 상세 정보 미확인".
//
// Cloudflare blocks Worker→Worker fetches on the shared *.workers.dev zone (error 1042),
// so when velomaps-api is unreachable from the deployed Worker we call the very same
// public panel3 endpoint directly and normalize it with the same rules.
import { VELOMAPS_API, KAKAO_JS_KEY, KAKAO_KA, SITE } from "./config.js";

const CACHE_ORIGIN = "https://cache.pint-map.internal";
const UA = "Mozilla/5.0 (compatible; PintMap/1.0; +https://pint-map.helpaboutflux.workers.dev)";
const PANEL_UA = "Mozilla/5.0 (Linux; Android 14; VeloMaps) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

export async function isKakaoDomainOk(env) {
  const key = new Request(`${CACHE_ORIGIN}/kakao/domain-ok/v1`);
  try {
    const hit = await caches.default.match(key);
    if (hit) return !!(await hit.json()).ok;
  } catch { /* ignore */ }
  let ok = false;
  try {
    const res = await fetch(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&autoload=false&libraries=services`, {
      headers: { Referer: SITE.baseUrl + "/", "User-Agent": UA, Accept: "*/*" },
    });
    ok = res.status === 200;
  } catch { ok = false; }
  try {
    await caches.default.put(key, new Response(JSON.stringify({ ok, checkedAt: new Date().toISOString() }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
    }));
  } catch { /* ignore */ }
  return ok;
}

export function httpsUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  return s.startsWith("http://") ? "https://" + s.slice(7) : s;
}

// Free resizing proxy (wsrv.nl) for Kakao CDN photos: originals can be 1-3MB.
// Returns "" when there is no photo. Progressive enhancement only.
export function photoResize(url, w, h) {
  const u = httpsUrl(url);
  if (!u) return "";
  const bare = u.replace(/^https?:\/\//, "");
  return `https://wsrv.nl/?url=${encodeURIComponent(bare)}&w=${w}&h=${h}&fit=cover&output=webp&q=72`;
}

const text = (v) => (v == null ? "" : String(v).trim());
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

// Port of velomaps-api normalizePlace (panel3 public JSON → flat place detail).
function normalizePanel3(j, id) {
  const s = j.summary || {};
  const cat = s.category || {};
  const addr = s.address || {};
  const rv = s.road_view || {};
  const oh = j.open_hours || {};
  const hl = oh.headline || {};
  const hours = [];
  const periods = (oh.week_from_today && oh.week_from_today.week_periods) || [];
  periods.forEach((p) => {
    const label = text(p.period_name || p.name || p.title || "");
    const blocks = Array.isArray(p.periods) ? p.periods : (Array.isArray(p.days) ? null : []);
    (p.days || []).forEach((d) => {
      const on = (d.on_days && d.on_days.start_end_time_desc) || (d.on_days && d.on_days.time_desc) || "";
      const off = (d.off_days && d.off_days.day_of_the_week_desc) || "";
      if (on || off) hours.push({ day: text(d.day_of_the_week_desc), time: text(on || off || (d.is_close ? "휴무" : "")), today: !!d.is_highlight });
    });
    (blocks || []).forEach((b) => { if (b.time_desc || b.start_end_time_desc) hours.push({ day: label, time: text(b.time_desc || b.start_end_time_desc), today: false }); });
  });
  const menus = [];
  const rawMenu = ((j.menu || {}).menus || {}).items || [];
  rawMenu.slice(0, 40).forEach((m) => {
    const name = text(m.name);
    if (name) menus.push({ name, price: num(m.price, 0), desc: text(m.desc).slice(0, 160), photo: text(m.photo_url) });
  });
  const payments = (s.payments || []).map((p) => text(p.image_keyword || p.name || p.title)).filter(Boolean);
  const facilities = [];
  const addInfo = j.place_add_info || {};
  ((addInfo.ai_mate || {}).store_facility_icons || []).forEach((f) => { const t = text(f.text); if (t) facilities.push(t); });
  (addInfo.full_detail_infos || []).forEach((blk) => {
    (blk.items || []).forEach((it) => {
      const label = text((it.icon || {}).text || it.title || "");
      const vals = (it.contents || []).map((c) => text(c.label || c.text || c.desc)).filter(Boolean);
      if (label && vals.length) facilities.push(label + ": " + vals.join(", "));
      else vals.forEach((v) => facilities.push(v));
    });
  });
  ((addInfo.add_info_summaries || []) || []).forEach((it) => {
    const t = text(it.title || it.text || "");
    if (t) facilities.push(t);
  });
  const facilitiesObj = addInfo.facilities || {};
  const sub = (j.find_way || {}).subway || null;
  const score = (j.kakaomap_review || {}).score_set || {};
  const phones = (s.phone_numbers || []).map((p) => text(p.tel)).filter(Boolean);
  return {
    ok: true,
    id: text(s.confirm_id || id),
    name: text(s.name),
    status: text(s.status),
    category: text(cat.name4 || cat.name3 || cat.name2 || cat.name),
    categoryPath: [cat.name1, cat.name2, cat.name3, cat.name4].map(text).filter(Boolean).join(" > "),
    address: text(addr.disp),
    roadAddress: text(addr.road || addr.disp),
    jibunAddress: text(addr.jibun),
    zoneNo: text(addr.base_zone_no),
    phone: phones[0] || "",
    phones,
    homepages: (s.homepages || []).map(text).filter(Boolean).slice(0, 4),
    payments: payments.slice(0, 8),
    facilities: facilities.slice(0, 12),
    parking: !!facilitiesObj.is_parking,
    open: {
      status: text(hl.display_text),
      detail: text(hl.display_text_info),
      code: text(hl.code),
      hours: hours.slice(0, 14),
    },
    menu: menus,
    rating: { score: num(score.average_score, 0), reviews: num(score.review_count, 0) },
    photo: text(s.main_photo_url),
    photoCount: num((((j.photos || {}).counts) || {}).total, 0),
    roadview: rv && rv.pano_id ? {
      panoId: text(rv.pano_id), pan: num(rv.pan, 0), tilt: num(rv.tilt, 0),
      lat: num((rv.point || {}).lat, 0), lng: num((rv.point || {}).lon, 0),
    } : null,
    subway: sub ? {
      station: text(sub.station_simple_name) + (text(sub.station_simple_name).endsWith("역") ? "" : "역"),
      exit: text(sub.exit_num),
      distance: num(sub.to_exit_distance, 0),
      minutes: num(sub.to_exit_minute, 0),
      lines: (sub.subway_list || []).map((l) => text(l.subway_line_icon_name || l.subway_line_name)).filter(Boolean),
    } : null,
  };
}

export function normalizeKakao(d, id, source) {
  return {
    ok: true,
    id: String(d.id || id),
    name: d.name || "",
    status: d.status || "",
    category: d.category || "",
    categoryPath: d.categoryPath || "",
    address: d.address || "",
    roadAddress: d.roadAddress || "",
    jibunAddress: d.jibunAddress || "",
    phone: d.phone || "",
    phones: Array.isArray(d.phones) ? d.phones.slice(0, 3) : (d.phone ? [d.phone] : []),
    homepages: Array.isArray(d.homepages) ? d.homepages.slice(0, 2) : [],
    payments: Array.isArray(d.payments) ? d.payments.slice(0, 6) : [],
    facilities: Array.isArray(d.facilities) ? d.facilities.slice(0, 8) : [],
    parking: !!d.parking,
    open: {
      status: (d.open && d.open.status) || "",
      detail: (d.open && d.open.detail) || "",
      code: (d.open && d.open.code) || "",
      hours: Array.isArray(d.open && d.open.hours) ? d.open.hours.slice(0, 8) : [],
    },
    menu: Array.isArray(d.menu) ? d.menu.slice(0, 12).map((m) => ({
      name: m.name || "", price: m.price || 0, desc: (m.desc || "").slice(0, 80), photo: httpsUrl(m.photo || ""),
    })) : [],
    rating: { score: (d.rating && d.rating.score) || 0, reviews: (d.rating && d.rating.reviews) || 0 },
    photo: httpsUrl(d.photo || ""),
    photoCount: d.photoCount || 0,
    roadview: d.roadview && d.roadview.panoId ? d.roadview : null,
    subway: d.subway || null,
    source: source || "velomaps-api",
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchPanel3Direct(id, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://place.map.kakao.com/places/panel3/${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json", "User-Agent": PANEL_UA, Referer: `https://place.map.kakao.com/${id}` },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, error: `PANEL3_HTTP_${res.status}` };
    const j = await res.json();
    return normalizePanel3(j, id);
  } catch (e) {
    clearTimeout(timer);
    return { ok: false, error: e && e.name === "AbortError" ? "TIMEOUT" : "PANEL3_FAILED" };
  }
}

export async function getKakaoPlace(env, kakaoId, timeoutMs = 4500) {
  const id = String(kakaoId || "").replace(/[^0-9A-Za-z]/g, "");
  if (!id) return { ok: false, error: "NO_KAKAO_ID" };
  const cacheKey = new Request(`${CACHE_ORIGIN}/kakao/place/v2/${id}`);
  try {
    const hit = await caches.default.match(cacheKey);
    if (hit) return await hit.json();
  } catch { /* ignore */ }

  let detail = null;
  let firstError = null;
  // 1) velomaps-api proxy
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${VELOMAPS_API}/place?id=${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json", "User-Agent": UA },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok !== false) detail = normalizeKakao(data, id, "velomaps-api");
      else firstError = (data && data.error) || "UPSTREAM_NOT_OK";
    } else {
      firstError = `UPSTREAM_${res.status}`;
    }
  } catch (e) {
    clearTimeout(timer);
    firstError = e && e.name === "AbortError" ? "TIMEOUT" : "FETCH_FAILED";
  }
  // 2) same public panel3 endpoint directly (used when *.workers.dev Worker→Worker is blocked / unavailable)
  if (!detail) {
    const p3 = await fetchPanel3Direct(id, timeoutMs);
    if (p3 && p3.ok) detail = normalizeKakao(p3, id, "panel3-direct");
    else return { ok: false, error: firstError || (p3 && p3.error) || "UPSTREAM" };
  }
  try {
    await caches.default.put(cacheKey, new Response(JSON.stringify(detail), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=21600" },
    }));
  } catch { /* ignore */ }
  return detail;
}

export function cardFromDetail(slug, detail) {
  if (!detail || !detail.ok) return { slug, ok: false, error: (detail && detail.error) || "UNKNOWN" };
  return {
    slug, ok: true,
    photoThumb: photoResize(detail.photo, 320, 320),
    photoHero: photoResize(detail.photo, 800, 600),
    photo: detail.photo,
    open: detail.open,
    phone: detail.phone,
    rating: detail.rating,
    roadAddress: detail.roadAddress,
    category: detail.category,
    hasRoadview: !!detail.roadview,
  };
}

// ---------------------------------------------------------------------------
// Kakao Local REST (keyword / category) — real-time explore & nearby search.
// Uses the same public Velo Maps JavaScript app key as the front-end SDK with
// the web-origin KA header the key is registered under. Results are cached in
// the edge Cache API for 10 minutes and never invent scores: every live place
// is labelled as a Kakao Local search result (source: "kakao", live: true).
// ---------------------------------------------------------------------------
const LOCAL_BASE = "https://dapi.kakao.com/v2/local/search";
const LOCAL_UA = "Mozilla/5.0 (Linux; Android 14; VeloMaps) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

export function kakaoCatOf(categoryName) {
  const c = String(categoryName || "");
  if (/스터디카페|독서실/.test(c)) return { cat: "places-study-cafes", catName: "스터디카페 및 독서실", catShort: "스터디카페", catGroup: "study", tags: ["작업 카페", "실내"] };
  if (/카페|커피|제과|베이커리|디저트|다방/.test(c)) return { cat: "places-cafes", catName: "카페 및 베이커리", catShort: "카페", catGroup: "cafe", tags: ["실내", "데이트"] };
  if (/음식점|주점|호프|술집/.test(c)) return { cat: "places-dining", catName: "식당", catShort: "맛집", catGroup: "dining", tags: ["혼밥", "모임"] };
  if (/문화|미술관|박물관|공연|도서관/.test(c)) return { cat: "places-cultural", catName: "박물관 및 문화 명소", catShort: "문화", catGroup: "cultural", tags: ["실내", "데이트"] };
  if (/관광|명소|공원|해변|자연|유원지|테마|종교/.test(c)) return { cat: "places-travel-attractions", catName: "관광 명소", catShort: "명소", catGroup: "attractions", tags: ["데이트"] };
  return null;
}

function dongOfAddress(address) {
  const m = String(address || "").match(/([가-힣]{1,5}(?:동|읍|면|가))\s/);
  return m && m[1].length <= 6 ? m[1] : null;
}

export function matchCityByText(snap, text) {
  const t = String(text || "").replace(/\s+/g, "");
  if (!t) return null;
  let best = null;
  for (const c of snap.cities) {
    if (c.overseas) continue;
    const keys = [c.fullName, c.name, ...(c.aliases || [])].filter(Boolean);
    for (const k of keys) {
      const kk = String(k).replace(/\s+/g, "");
      if (kk.length >= 2 && t.includes(kk)) {
        if (!best || kk.length > best.len) best = { len: kk.length, slug: c.slug, name: c.name };
      }
    }
  }
  return best ? { slug: best.slug, name: best.name } : null;
}

async function kakaoLocal(env, kind, params) {
  const kq = new URLSearchParams();
  Object.keys(params).forEach((k) => { if (params[k] != null && params[k] !== "") kq.set(k, String(params[k])); });
  const cacheKey = new Request(`${CACHE_ORIGIN}/kakao/local/v1/${kind}/${kq.toString()}`);
  try {
    const hit = await caches.default.match(cacheKey);
    if (hit) return await hit.json();
  } catch { /* ignore */ }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  let out = { documents: [], meta: {}, error: null };
  try {
    const res = await fetch(`${LOCAL_BASE}/${kind}.json?${kq.toString()}`, {
      headers: {
        Authorization: "KakaoAK " + KAKAO_JS_KEY, KA: KAKAO_KA, Accept: "application/json", "User-Agent": LOCAL_UA,
        Referer: "https://helpaboutflux-cpu.github.io/",
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const j = await res.json();
      out = { documents: Array.isArray(j.documents) ? j.documents : [], meta: j.meta || {}, error: null };
    } else {
      out.error = `LOCAL_HTTP_${res.status}`;
    }
  } catch (e) {
    clearTimeout(timer);
    out.error = e && e.name === "AbortError" ? "TIMEOUT" : "LOCAL_FAILED";
  }
  if (!out.error) {
    try {
      await caches.default.put(cacheKey, new Response(JSON.stringify(out), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=600" },
      }));
    } catch { /* ignore */ }
  }
  return out;
}

export function kakaoDocToPlace(d, opts = {}) {
  const cat = kakaoCatOf(d.category_name);
  if (!cat) return null;
  let lat, lon;
  try { lat = Number(d.y); lon = Number(d.x); } catch { /* ignore */ }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const kid = String(d.id);
  const distanceKm = d.distance ? Math.round(Number(d.distance) / 100) / 10 : null;
  return {
    id: "k" + kid.slice(-7), slug: "kakao-" + kid, name: d.place_name || "", city: opts.city || "live",
    cityName: opts.cityName || (d.address_name ? String(d.address_name).split(" ").slice(0, 2).join(" ") : "실시간 검색"),
    hood: dongOfAddress(d.address_name), lat, lon, prec: "exact", tags: cat.tags.slice(),
    cat: cat.cat, catName: cat.catName, catShort: cat.catShort, catGroup: cat.catGroup,
    mentions: 0, rank1: 0, meanRank: null, bestRank: null, score: 0, models: [], rank1Models: [], srcs: [], cites: [],
    citeLevel: "none", trend: null, badge: "", hot: false,
    kakao: { id: kid, placeUrl: httpsUrl(d.place_url || (`http://place.map.kakao.com/${kid}`)).replace(/^http:\/\//, "https://"),
      phone: d.phone || "", roadAddress: d.road_address_name || "", address: d.address_name || "",
      category: d.category_name || "", lat, lon, distanceM: Number(d.distance) || 0, exact: true },
    source: "kakao", live: true, kakaoRank: opts.rank || null,
    distanceKm: distanceKm != null ? distanceKm : undefined,
  };
}

function originLatLon(lat, lon) {
  const la = Number(lat), lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return { lat: la, lon: lo };
}

function filterByTab(list, tab) {
  if (!tab || tab === "all") return list;
  const groups = { dining: ["dining"], cafe: ["cafe", "study"], attraction: ["attractions", "cultural", "parks", "beaches", "camp"] }[tab] || [];
  return list.filter((p) => groups.includes(p.catGroup));
}

// /api/explore?q=김포 장기동&lat=&lon=&tab=
export async function searchExplore(env, snap, { q, lat, lon, tab }) {
  const query = String(q || "").trim().slice(0, 60);
  if (!query) return { q: query, regionLabel: "", matchedCity: null, count: 0, places: [], source: "kakao-local" };
  const org = originLatLon(lat, lon);
  const kparams = { query, size: 15, sort: org ? "accuracy" : "accuracy" };
  if (org) { kparams.x = org.lon; kparams.y = org.lat; }
  const kw = await kakaoLocal(env, "keyword", kparams);
  const kwDocs = kw.documents || [];
  const regionLabel = (kw.meta && kw.meta.same_name && kw.meta.same_name.selected_region) || (kwDocs[0] && kwDocs[0].address_name) || "";
  const matchedCity = matchCityByText(snap, regionLabel);
  const kwPlaces = [];
  const catPlaces = [];
  const seen = new Set();
  kwDocs.forEach((d, i) => {
    const p = kakaoDocToPlace(d, { city: matchedCity ? matchedCity.slug : "live", cityName: matchedCity ? matchedCity.name : undefined, rank: i + 1 });
    if (!p || seen.has(p.kakao.id)) return;
    seen.add(p.kakao.id);
    p.kakaoRank = i + 1;
    p.live = true;
    kwPlaces.push(p);
  });
  // Center for nearby category fill: explicit lat/lon, else the first keyword hit (e.g. 구래역).
  let center = org;
  if (!center && kwDocs.length) {
    const d0 = kwDocs[0];
    const la = Number(d0.y), lo = Number(d0.x);
    if (Number.isFinite(la) && Number.isFinite(lo)) center = { lat: la, lon: lo };
  }
  if (center) {
    const rounding = (v) => Math.round(v * 200) / 200;
    const codes = ["FD6", "CE7", "AT4", "CT1"];
    const catRes = await Promise.all(codes.map((code) => kakaoLocal(env, "category", {
      category_group_code: code, x: rounding(center.lon), y: rounding(center.lat), radius: 1200, sort: "distance", size: 8,
    })));
    const merged = [];
    catRes.forEach((r) => { (r.documents || []).forEach((d) => merged.push(d)); });
    merged.sort((a, b) => (Number(a.distance) || 0) - (Number(b.distance) || 0));
    merged.forEach((d, i) => {
      const p = kakaoDocToPlace(d, { city: matchedCity ? matchedCity.slug : "live", cityName: matchedCity ? matchedCity.name : undefined, rank: 100 + i });
      if (!p || seen.has(p.kakao.id)) return;
      seen.add(p.kakao.id);
      p.kakaoRank = 100 + i;
      p.live = true;
      catPlaces.push(p);
    });
  }
  // Mix keyword hits (what the user typed) with nearby Kakao category places so a
  // neighborhood query like "김포 장기동" shows sights, restaurants and cafés together.
  const out = [];
  const maxLen = Math.max(kwPlaces.length, catPlaces.length);
  for (let i = 0; i < maxLen; i++) {
    if (kwPlaces[i]) out.push(kwPlaces[i]);
    if (catPlaces[i]) out.push(catPlaces[i]);
  }
  out.forEach((p, i) => { p.kakaoRank = i + 1; });
  const filtered = filterByTab(out, tab);
  return {
    q: query, regionLabel: regionLabel || null, matchedCity, count: filtered.length,
    places: filtered.map((p) => liveCompact(p)), source: "kakao-local", liveLabel: "카카오맵 실시간 검색",
    error: kw.error || null,
  };
}

// /api/nearby?lat=&lon=&radius=&tab=
export async function searchNearby(env, snap, { lat, lon, radius, tab }) {
  const org = originLatLon(lat, lon);
  if (!org) return { count: 0, places: [], source: "kakao-local", error: "BAD_COORDS" };
  const r = Math.max(300, Math.min(5000, Number(radius) || 2000));
  const rounding = (v) => Math.round(v * 200) / 200;
  const codes = ["FD6", "CE7", "AT4", "CT1"];
  const res = await Promise.all(codes.map((code) => kakaoLocal(env, "category", {
    category_group_code: code, x: rounding(org.lon), y: rounding(org.lat), radius: r, sort: "distance", size: 10,
  })));
  const out = [];
  const seen = new Set();
  res.forEach((rr) => {
    (rr.documents || []).forEach((d, i) => {
      const p = kakaoDocToPlace(d, { city: "live", cityName: undefined, rank: i + 1 });
      if (!p || seen.has(p.kakao.id)) return;
      seen.add(p.kakao.id);
      p.live = true;
      p.kakaoRank = Math.round((p.kakao.distanceM || 0));
      out.push(p);
    });
  });
  out.sort((a, b) => (a.kakao.distanceM || 0) - (b.kakao.distanceM || 0));
  const filtered = filterByTab(out, tab);
  return { count: filtered.length, radius: r, places: filtered.map((p) => liveCompact(p)), source: "kakao-local", liveLabel: "카카오맵 실시간 검색" };
}

// Compact shape matching compactPlace() in data.js (imported lazily to avoid a cycle).
export function liveCompact(p) {
  return {
    id: p.id, slug: p.slug, name: p.name, city: p.city, cityName: p.cityName, hood: p.hood, q: "",
    lat: p.lat, lon: p.lon, cat: p.cat, catShort: p.catShort, catGroup: p.catGroup, tags: p.tags,
    mentions: 0, score: 0, badge: "", hot: false, trend: null, hasKakao: true, source: "kakao",
    kakaoId: p.kakao ? p.kakao.id : null, kakaoRank: p.kakaoRank || null, sitelinks: null, wikipediaUrl: null,
    wikidataUrl: null, googleMapsUrl: null, live: true,
    address: p.kakao ? (p.kakao.roadAddress || p.kakao.address || "") : "",
    categoryName: p.kakao ? p.kakao.category || "" : "",
    distanceKm: p.distanceKm != null ? p.distanceKm : undefined,
  };
}
