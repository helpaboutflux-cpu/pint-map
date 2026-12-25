// Kakao place detail via the Velo Maps Cloudflare Worker proxy (velomaps-api /place).
// velomaps-api calls place.map.kakao.com panel3 server-side (no secret key involved),
// normalizes hours / phone / road address / roadview / photo / menu / rating, and
// caches on the edge (6h). Pint adds its own 6h Cache API layer and never invents
// details: any failure returns { ok:false } so the UI can say "카카오 상세 정보 미확인".
//
// Cloudflare blocks Worker→Worker fetches on the shared *.workers.dev zone (error 1042),
// so when velomaps-api is unreachable from the deployed Worker we call the very same
// public panel3 endpoint directly and normalize it with the same rules.
import { VELOMAPS_API, KAKAO_JS_KEY, SITE } from "./config.js";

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
