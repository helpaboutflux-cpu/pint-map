// City weather from Open-Meteo (free, no key) with Cache API and a static fallback.
import { WMO, WEATHER_FALLBACK, RAIN_CODES, SNOW_CODES } from "./config.js";

const CACHE_ORIGIN = "https://cache.pint-map.internal";
const DOW = ["일", "월", "화", "수", "목", "금", "토"];

export function kstNow(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 3600 * 1000);
  const ymd = kst.toISOString().slice(0, 10);
  const hour = kst.getUTCHours();
  const minute = kst.getUTCMinutes();
  const dowIdx = kst.getUTCDay();
  const pad = (n) => String(n).padStart(2, "0");
  return {
    ymd, hour, minute, dowIdx, dow: `${DOW[dowIdx]}요일`, month: kst.getUTCMonth() + 1, day: kst.getUTCDate(),
    dateLabel: `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${DOW[dowIdx]}요일`,
    timeLabel: `${pad(hour)}:${pad(minute)}`,
    iso: kst.toISOString(),
  };
}

export async function getCityWeather(env, city) {
  const now = kstNow();
  const center = (city && city.center) || [37.5665, 126.978];
  const cacheKey = new Request(`${CACHE_ORIGIN}/weather/${city ? city.slug : "seoul"}/${now.ymd}/${now.hour}`);
  try {
    const hit = await caches.default.match(cacheKey);
    if (hit) return await hit.json();
  } catch { /* ignore */ }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${center[0]}&longitude=${center[1]}&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=1`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "PintMap/1.0 (https://pint-map.helpaboutflux.workers.dev)" } });
    if (!res.ok) return { ...WEATHER_FALLBACK, errorStatus: res.status };
    const data = await res.json();
    const cur = data.current || {};
    const daily = data.daily || {};
    const code = cur.weather_code ?? 3;
    const w = WMO[code] || ["흐림", "cloud"];
    const out = {
      temp: Math.round(cur.temperature_2m ?? 0),
      feels: Math.round(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
      code, label: w[0], icon: w[1],
      tmax: Math.round(daily.temperature_2m_max?.[0] ?? 0),
      tmin: Math.round(daily.temperature_2m_min?.[0] ?? 0),
      pop: Math.round(daily.precipitation_probability_max?.[0] ?? 0),
      source: "Open-Meteo", fallback: false, fetchedAt: new Date().toISOString(),
    };
    try {
      await caches.default.put(cacheKey, new Response(JSON.stringify(out), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=1800" },
      }));
    } catch { /* ignore */ }
    return out;
  } catch {
    return { ...WEATHER_FALLBACK };
  }
}

export function weatherIndoorHint(weather) {
  if (!weather || weather.fallback) return false;
  return RAIN_CODES.has(weather.code) || SNOW_CODES.has(weather.code) || (weather.pop != null && weather.pop >= 60) || (weather.temp != null && weather.temp <= 2);
}

export function weatherText(weather) {
  if (!weather) return "날씨 정보 없음";
  if (weather.fallback || weather.temp == null) return "날씨 기본 안내값";
  return `${weather.temp}° ${weather.label}`;
}
