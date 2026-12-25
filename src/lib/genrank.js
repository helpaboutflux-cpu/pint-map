// GenRank API v2 freshness check (1h Cache API) + graceful fallback notice.
export const GENRANK_BASE = "https://www.genrank.com/api/v2";
const CACHE_ORIGIN = "https://cache.pint-map.internal";
const UA = "PintMap/1.0 (https://pint-map.helpaboutflux.workers.dev)";

async function cacheGet(key) {
  try {
    const hit = await caches.default.match(key);
    if (hit) return await hit.json();
  } catch { /* cache unavailable */ }
  return null;
}

async function cachePut(key, obj, maxAge) {
  try {
    await caches.default.put(key, new Response(JSON.stringify(obj), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` },
    }));
  } catch { /* ignore */ }
}

export async function checkLatestWeek(env, snap, simError) {
  const week = snap.meta.week_start;
  const base = { stale: false, simulated: false, live: false, newer: false, week, checkedAt: null, message: null };
  if (simError) {
    return {
      ...base, stale: true, simulated: true,
      message: `GenRank API가 지금 429(요청 한도 초과)이나 503 오류를 반환하고 있어, 직전 정상 응답인 ${snap.meta.edition_label} 스냅샷으로 화면을 구성했어요.`,
    };
  }
  if (!env.GENRANK_API_KEY) return base;
  const cacheKey = new Request(`${CACHE_ORIGIN}/runs/ko/v1`);
  const hit = await cacheGet(cacheKey);
  if (hit) return hit;

  let out = { ...base, checkedAt: new Date().toISOString() };
  try {
    const res = await fetch(`${GENRANK_BASE}/runs?language=ko&weeks=2`, {
      headers: { Authorization: `Bearer ${env.GENRANK_API_KEY}`, Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) {
      out = {
        ...base, stale: true, errorStatus: res.status, checkedAt: out.checkedAt,
        message: `GenRank API가 지금 HTTP ${res.status} 오류를 반환해 ${snap.meta.edition_label} 스냅샷 데이터로 표시 중이에요.`,
      };
      await cachePut(cacheKey, out, 300);
      return out;
    }
    const data = await res.json();
    const done = (data.runs || [])
      .filter((r) => r.language === "ko" && r.status === "completed" && r.week_start)
      .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))[0];
    if (done && done.week_start && done.week_start > week) {
      out = {
        ...base, live: true, newer: true, week: done.week_start,
        message: `GenRank에 더 새로운 완료 주차(${done.week_start})가 측정됐어요. 이 화면은 ${snap.meta.edition_label} 스냅샷 기준으로 표시 중이에요.`,
      };
    } else {
      out = { ...base, live: true };
    }
    await cachePut(cacheKey, out, 3600);
    return out;
  } catch {
    out = {
      ...base, stale: true, errorStatus: 0, checkedAt: out.checkedAt,
      message: `GenRank API에 연결하지 못해 ${snap.meta.edition_label} 스냅샷 데이터로 표시 중이에요.`,
    };
    await cachePut(cacheKey, out, 120);
    return out;
  }
}
