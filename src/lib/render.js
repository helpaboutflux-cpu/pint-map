// SSR renderers for Pint (핀트).
import { SITE, TABS, CHIPS, TAB_GROUPS, KAKAO_JS_KEY, OFM_STYLE_LIGHT, CITY_GROUPS } from "./config.js";
import { icon } from "./icons.js";
import {
  grQuestion, trendSentence, topRankLabel, placeHeadline, filterPlaces, topOf, christmasPicks,
  homeSections, compactPlace, trendList, cityOf,
} from "./data.js";
import { weatherText, weatherIndoorHint } from "./weather.js";
import { photoResize, kakaoCatOf } from "./kakao.js";

let KAKAO_OK = true;
export function setKakaoOk(v) { KAKAO_OK = !!v; }

export function srcOf(p) { return (p && p.source) || "genrank"; }
export function bootCities(snap) {
  return snap.cities.map((c) => ({
    slug: c.slug, name: c.name, count: c.count, center: c.center, radiusKm: c.radiusKm,
    group: c.group || "local", dataSource: c.dataSource || "genrank", overseas: !!c.overseas, aliases: c.aliases || [],
  }));
}
export function citySourceShort(c) {
  if (c.dataSource === "kakao") return "카카오맵";
  if (c.dataSource === "wikidata") return "해외 · 위키";
  return "AI 실측";
}
export function srcBadge(p, cls = "") {
  if (p.source === "overseas") return `<span class="badge badge-overseas ${cls}">해외 · 위키</span>`;
  if (p.source === "kakao" && p.live) return `<span class="badge badge-live ${cls}">실시간</span>`;
  if (p.source === "kakao") return `<span class="badge badge-kakao ${cls}">카카오맵</span>`;
  return badgeHtml(p, cls);
}
export function srcName(p) {
  if (p.source === "overseas") return "위키백과·위키데이터 기준";
  if (p.source === "kakao" && p.live) return "카카오맵 실시간 검색";
  if (p.source === "kakao") return "카카오맵 기준";
  return "GenRank 실측";
}

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const CAT_ICON = {
  cafe: "coffee", study: "coffee", dining: "dining", attractions: "landmark", cultural: "landmark",
  parks: "tree", beaches: "sun", camp: "tent",
};
export function catIcon(p) {
  return CAT_ICON[p.catGroup] || "pin";
}

export function jsonSafe(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function badgeHtml(p, cls = "") {
  if (!p.badge) return "";
  const kind = p.badge === "NEW" ? "new" : "up";
  return `<span class="badge badge-${kind} ${cls}">${esc(p.badge)}</span>`;
}

export function logoHtml(href = "/", cls = "") {
  return `<a class="logo ${cls}" href="${href}" aria-label="Pint 홈"><span class="logo-mark">${icon("logo", "", 24)}</span><span class="logo-word">Pint</span></a>`;
}

export function headMeta({ title, desc, canonical, ogImage, ogTitle, jsonLd, base = SITE.baseUrl }) {
  const img = ogImage ? (ogImage.startsWith("http") ? ogImage : `${base}${ogImage}`) : `${base}/og/home.png`;
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="theme-color" content="#F97316">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Pint">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(ogTitle || title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle || title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">${jsonLd ? `\n<script type="application/ld+json">${jsonSafe(jsonLd)}</script>` : ""}`;
}

export function doc({ meta, body, boot, bodyClass = "" }) {
  return `<!doctype html>
<html lang="ko">
<head>
${meta}
</head>
<body class="${esc(bodyClass)}">
${body}
<script>window.__PINT__=${jsonSafe(boot)};</script>
<script src="/map.js" defer></script>
<script src="/app.js" defer></script>
</body>
</html>`;
}

export function fallbackBanner(freshness) {
  if (!freshness || !freshness.stale) return "";
  return `<div class="fallback-banner" data-fallback-banner role="status">${icon("refresh", "", 16)}<span>${esc(freshness.message || "일부 데이터를 스냅샷으로 표시 중이에요.")}</span></div>`;
}

export function weatherChipHtml(cityName, weather, id = "weatherChip", cls = "") {
  const w = weather || {};
  const hint = weatherIndoorHint(w);
  const ic = w.fallback ? "cloud" : (w.icon || "cloud");
  const txt = w.fallback || w.temp == null ? "날씨 기본 안내값" : `${w.temp}° ${w.label}`;
  return `<button class="weather-chip ${hint ? "is-indoor-hint" : ""} ${cls}" id="${id}" type="button" data-city-weather="${esc(cityName)}" title="Open-Meteo 현재 날씨">
  ${icon(ic, "", 16)}<span class="wc-temp">${esc(txt)}</span>${hint ? `<span class="wc-hint">실내 추천</span>` : ""}
</button>`;
}

export function pillTabbar(active) {
  const items = [
    { id: "explore", href: "/", label: "탐색", icon: "compass" },
    { id: "saved", href: "/saved", label: "저장됨", icon: "bookmark" },
    { id: "trend", href: "/trends", label: "트렌드", icon: "trend" },
  ];
  return `<nav class="pill-tabbar" aria-label="하단 탭">
${items.map((it) => `<a class="pill-tab ${active === it.id ? "is-active" : ""}" href="${it.href}" ${active === it.id ? 'aria-current="page"' : ""}>${icon(it.icon, "", 20)}<span>${it.label}</span></a>`).join("\n")}
</nav>`;
}

export function brandFoot(snap) {
  const m = snap.meta;
  return `<footer class="brand-foot">
  <div class="brand-logo">${icon("logo", "", 26)}<span>Pint</span></div>
  <p class="brand-line">AI 6곳이 고른 근처 추천</p>
  <p class="brand-by">by <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a></p>
  <p class="brand-src">출처: GenRank.com · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}</p>
  <p class="brand-links"><a href="/about">소개</a><span>·</span><a href="/trends">트렌드</a><span>·</span><a href="/saved">저장됨</a></p>
</footer>`;
}

// ---------- place cards (feed 2-column) ----------
export function grQ(p) {
  const q = (p.srcs && p.srcs[0] && p.srcs[0].q) || (p.q || "");
  return q ? grQuestion(q, SITE.grBase) : "";
}

export function pcardHtml(p) {
  const q = grQ(p);
  const src = srcOf(p);
  const isLive = src === "kakao" && p.live;
  const href = `/place/${encodeURIComponent(p.slug)}` + (isLive && p.lat != null ? `?lat=${p.lat}&lon=${p.lon}` : "");
  let srcLink = "";
  if (src === "genrank" && q) srcLink = `<a class="pcard-src" href="${esc(q)}" target="_blank" rel="noopener" title="GenRank.com 원문 질문">GenRank.com 원문 ${icon("arrowUpRight", "", 12)}</a>`;
  else if (src === "overseas" && p.wikipedia && p.wikipedia.url) srcLink = `<a class="pcard-src pcard-src-alt" href="${esc(p.wikipedia.url)}" target="_blank" rel="noopener">위키백과 원문 ${icon("arrowUpRight", "", 12)}</a>`;
  else if (src === "kakao") srcLink = `<span class="pcard-src pcard-src-alt">${p.live ? "카카오맵 실시간 검색" : "카카오맵 기준 인기 장소"}</span>`;
  return `<div class="pcard" data-slug="${esc(p.slug)}">
  <a class="pcard-main" href="${esc(href)}">
    <div class="pcard-thumb" data-thumb="${esc(p.slug)}">
      <span class="thumb-fallback">${icon(catIcon(p), "", 26)}</span>
      <img alt="" loading="lazy" decoding="async" hidden>
      ${badgeHtml(p, "pcard-badge")}${src !== "genrank" ? `<span class="pcard-badge-src">${srcBadge(p)}</span>` : ""}
    </div>
    <div class="pcard-body">
      <strong class="pcard-name">${esc(p.name)}</strong>
      <span class="pcard-meta"><span class="status-pill" data-status="${esc(p.slug)}">영업 정보 확인 중</span><span class="pcard-cat">${esc(p.catShort)}</span></span>
    </div>
  </a>
  ${srcLink}
</div>`;
}

// ---------- rank row (panel list / sheet list) ----------
export function rankRowHtml(p, idx, origin = null) {
  const dist = origin ? `<span class="rank-dist">${fmtKm(origin, p)}</span>` : "";
  const src = srcOf(p);
  const q = src === "genrank" ? grQ(p) : "";
  const isLive = src === "kakao" && p.live;
  const extra = src === "genrank"
    ? `<span class="rank-ai">AI 6곳 중 ${p.mentions}곳</span>`
    : src === "overseas"
      ? `<span class="rank-ai rank-ai-alt">위키 문서 ${p.sitelinks || 0}개 언어</span>`
      : `<span class="rank-ai rank-ai-alt">${p.live ? "카카오맵 실시간" : "카카오맵 기준"}</span>`;
  const statusPill = src === "overseas" ? `<span class="status-pill is-unknown">카카오 상세 미지원</span>` : `<span class="status-pill" data-status="${esc(p.slug)}">정보 확인 중</span>`;
  const srcLink = q
    ? `<a class="rank-src" href="${esc(q)}" target="_blank" rel="noopener" aria-label="GenRank.com 원문 질문" title="GenRank.com 원문 질문">${icon("arrowUpRight", "", 13)}</a>`
    : (src === "overseas" && p.wikipedia && p.wikipedia.url ? `<a class="rank-src" href="${esc(p.wikipedia.url)}" target="_blank" rel="noopener" aria-label="위키백과 원문" title="위키백과 원문">${icon("arrowUpRight", "", 13)}</a>` : "");
  const thumbHref = `/place/${encodeURIComponent(p.slug)}` + (isLive && p.lat != null ? `?lat=${p.lat}&lon=${p.lon}` : "");
  return `<li class="rank-row" data-slug="${esc(p.slug)}" data-id="${esc(p.id)}">
  <button class="rank-main" type="button" data-select="${esc(p.slug)}">
    <span class="rank-num">${idx + 1}</span>
    <span class="rank-info">
      <span class="rank-name-row"><strong class="rank-name">${esc(p.name)}</strong>${badgeHtml(p)}</span>
      <span class="rank-sub">${statusPill}<span class="rank-cat">${esc(p.catShort)}${p.hood ? " · " + esc(p.hood) : ""}</span>${extra}${dist}</span>
    </span>
  </button>
  ${srcLink}
  <a class="rank-thumb" href="${esc(thumbHref)}" data-thumb="${esc(p.slug)}" aria-label="${esc(p.name)} 사진">
    <span class="thumb-fallback">${icon(catIcon(p), "", 20)}</span>
    <img alt="" loading="lazy" decoding="async" hidden>
  </a>
</li>`;
}

export function fmtKm(origin, p) {
  if (!origin) return "";
  return "";
}

// ---------- simple header used by city / saved / trends / about ----------
function simpleTop({ active = "", back = "/" } = {}) {
  return `<header class="simple-top">
  <a class="icon-btn" href="${back}" aria-label="뒤로">${icon("arrowLeft", "", 22)}</a>
  ${logoHtml("/")}
  <div class="simple-top-actions">
    <a class="icon-btn" href="/map" aria-label="지도">${icon("map", "", 22)}</a>
    <button class="icon-btn" id="searchOpenBtn" type="button" aria-label="검색">${icon("search", "", 22)}</button>
  </div>
</header>`;
}

export function searchOverlayHtml() {
  return `<div class="search-overlay" id="searchOverlay" hidden>
  <div class="search-overlay-top">
    <div class="search-field search-field-ov">${icon("search", "", 20)}<input id="searchOverlayInput" type="search" placeholder="지역, 동네, 장소 검색" autocomplete="off" aria-label="검색"></div>
    <button class="text-btn" id="searchOverlayClose" type="button">닫기</button>
  </div>
  <div class="search-overlay-body" id="searchOverlayBody">
    <p class="search-hint">서울·김포·부산·제주 등 전국 28개 도시와 도쿄·파리 같은 해외 12개 도시의 장소를 찾아볼 수 있어요. 동네·역 이름(김포 장기동, 구래역)을 입력하면 카카오맵 실시간 검색으로 주변 장소도 함께 보여드려요.</p>
  </div>
</div>`;
}

export function citySearchText(c) {
  return [c.name, c.fullName || "", ...(c.aliases || []), c.slug || ""].join(" ").toLowerCase();
}

export function mapAppHtml({ snap, city, weather, freshness, places, tab, chip, sort, cityIsNear = false }) {
  const total = snap.places.filter((p) => p.city === city.slug).length;
  const m = snap.meta;
  const isGenrank = (city.dataSource || "genrank") === "genrank";
  const visibleTabs = city.overseas ? TABS.filter((t) => t.id === "all" || t.id === "attraction") : TABS;
  const visibleChips = isGenrank ? CHIPS : CHIPS.filter((c) => c.id !== "hot");
  const sortLabel = sort === "distance" ? "거리순" : city.overseas ? "위키 문서순" : isGenrank ? "트렌드순" : "카카오 추천순";
  const footNote = city.overseas
    ? `해외 장소: 위키데이터·위키백과 공개 데이터 · 카카오 상세 미지원 · 출처: GenRank.com · ${esc(m.edition_label)}`
    : isGenrank ? `출처: GenRank.com · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}`
      : `카카오맵 기준 인기 장소 · AI 실측 없는 지역 · 출처: GenRank.com · ${esc(m.edition_label)}`;
  return `<div class="map-app" id="mapApp" data-city="${esc(city.slug)}" data-tab="${esc(tab)}" data-chip="${esc(chip)}" data-sort="${esc(sort)}">
  <section class="map-stage" aria-label="${esc(city.name)} 지도">
    <div id="map" class="map-canvas"></div>
    <div class="map-search" id="mapSearchWrap">
      <div class="search-pill">${icon("search", "", 20)}<input id="mapSearchInput" type="search" placeholder="지역, 동네, 장소 검색" aria-label="지역, 동네, 장소 검색" autocomplete="off"><button class="search-clear" id="mapSearchClear" type="button" hidden aria-label="지우기">${icon("close", "", 16)}</button></div>
      ${weatherChipHtml(city.name, weather, "weatherChipMap", "map-weather")}
    </div>
    <div class="mobile-chips" id="mobileChips"></div>
    <div class="map-badge"><span class="mb-dot"></span>${city.overseas ? "OpenStreetMap · 위키데이터" : isGenrank ? "GenRank.com" : "카카오맵 기준"}</div>
    <div class="map-controls" id="mapControls">
      <button class="map-btn" id="locateBtn" type="button" aria-label="내 위치">${icon("locate", "", 20)}</button>
      <div class="zoom-group"><button class="map-btn" id="zoomIn" type="button" aria-label="확대">${icon("plus", "", 18)}</button><button class="map-btn" id="zoomOut" type="button" aria-label="축소">${icon("minus", "", 18)}</button></div>
    </div>
    <div class="map-engine" id="mapEngine" hidden></div>
    <div class="preview-card" id="previewCard" hidden></div>
  </section>
  <aside class="panel" id="panel" aria-label="장소 목록">
    <div class="sheet-handle" id="sheetHandle" role="slider" aria-label="목록 시트 크기" tabindex="0"><span></span></div>
    <header class="panel-head">
      ${logoHtml("/")}
      <div class="panel-head-right">
        <a class="icon-btn sheet-home" href="/" aria-label="탐색 홈">${icon("compass", "", 20)}</a>
        <button class="city-btn" id="cityBtn" type="button">${cityIsNear ? "내 근처" : esc(city.name)} ${icon("chevronDown", "", 16)}</button>
      </div>
    </header>
    <div class="panel-tabs" id="tabRow" role="tablist" aria-label="장소 분류">
      ${visibleTabs.map((t) => `<button class="tab ${tab === t.id ? "is-active" : ""}" type="button" role="tab" data-tab="${t.id}" aria-selected="${tab === t.id}">${t.label}</button>`).join("")}
    </div>
    <div class="panel-chips" id="chipRow">
      ${visibleChips.map((c) => `<button class="chip ${chip === c.id ? "is-active" : ""}" type="button" data-chip="${c.id}">${c.label}</button>`).join("")}
    </div>
    <div class="list-head">
      <div class="list-count" id="listCount">${esc(city.name)} · ${total}곳</div>
      <button class="sort-btn" id="sortBtn" type="button"><span id="sortLabel">${sortLabel}</span> ${icon("chevronDown", "", 14)}</button>
    </div>
    <ol class="place-list" id="placeList">
      ${places.map((p, i) => rankRowHtml(p, i)).join("\n")}
    </ol>
    <div class="empty-state" id="emptyState" hidden>
      <div class="empty-art">${icon("pin", "", 30)}</div>
      <strong>조건에 맞는 장소가 없어요</strong>
      <p id="emptyDesc">필터를 바꾸거나 초기화해 보세요.</p>
      <button class="btn btn-primary" id="emptyReset" type="button">필터 초기화</button>
    </div>
    <div class="list-foot" id="listFoot">${footNote}</div>
  </aside>
  <div class="overlay-sheet" id="citySheet" hidden>
    <div class="overlay-card overlay-card-city">
      <div class="overlay-head"><strong>지역·도시 선택</strong><button class="icon-btn" id="citySheetClose" type="button" aria-label="닫기">${icon("close", "", 20)}</button></div>
      <button class="near-btn" id="nearMeBtn" type="button">${icon("locate", "", 18)} 내 위치로 가까운 도시 찾기</button>
      <div class="search-field city-search">${icon("search", "", 18)}<input id="citySheetSearch" type="search" placeholder="지역 검색 (김포, 제주, 도쿄…)" autocomplete="off" aria-label="지역 검색"><button class="search-clear" id="citySheetClear" type="button" hidden aria-label="지우기">${icon("close", "", 16)}</button></div>
      <div class="city-group-tabs" id="cityGroupTabs" role="tablist" aria-label="권역">
        ${CITY_GROUPS.map((g) => `<button class="city-group-tab ${g.id === (city.group || "local") ? "is-active" : ""}" type="button" role="tab" data-city-group="${g.id}">${g.label}<em>${snap.cities.filter((c) => (c.group || "local") === g.id).length}</em></button>`).join("")}
      </div>
      <div class="city-grid" id="cityGrid">
        ${snap.cities.map((c) => `<button class="city-cell ${c.slug === city.slug ? "is-active" : ""}" type="button" data-city="${c.slug}" data-group="${c.group || "local"}" data-search="${esc(citySearchText(c))}"><strong>${esc(c.name)}</strong><span>${c.count}곳 · ${citySourceShort(c)}</span></button>`).join("")}
      </div>
      <p class="city-empty" id="cityEmpty" hidden>찾는 지역이 없어요. 다른 이름(예: 김포, 제주, 도쿄)으로 검색해 보세요.</p>
    </div>
  </div>
  <div class="overlay-sheet" id="sortSheet" hidden>
    <div class="overlay-card overlay-card-sm">
      <div class="overlay-head"><strong>정렬</strong><button class="icon-btn" id="sortSheetClose" type="button" aria-label="닫기">${icon("close", "", 20)}</button></div>
      <button class="sheet-opt" type="button" data-sort="trend">${city.overseas ? "위키 문서순" : isGenrank ? "트렌드순" : "카카오 추천순"} <span>${city.overseas ? "언어판 문서가 많은 순" : isGenrank ? "AI 합의·주간 변동" : "카카오맵 검색 순위"}</span></button>
      <button class="sheet-opt" type="button" data-sort="distance">거리순 <span>내 위치 기준</span></button>
    </div>
  </div>
  <div class="toast" id="toast" role="status" hidden></div>
</div>`;
}

// ---------- HOME ----------
export function renderHome({ snap, city, weather, freshness, simQuery, places, tab, chip, sort }) {
  const sec = homeSections(snap, city.slug);
  const xmas = christmasPicks(snap, 10);
  const m = snap.meta;
  const title = `핀트 (Pint) — AI 6곳이 고른 근처 트렌드 지도 · ${city.name}`;
  const desc = `지금 내 주변에서 AI 6곳이 공통으로 꼽은 뜨는 장소를 지도에서 바로 찾으세요. ${city.name} 카페·맛집·명소 ${sec.city.count}곳, GenRank.com 실측 데이터 · ${m.edition_label}.`;
  const canonical = `${SITE.baseUrl}/`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebSite", name: "Pint", alternateName: "핀트",
    url: SITE.baseUrl, inLanguage: "ko-KR", description: desc,
    publisher: { "@type": "Organization", name: "Pint", url: SITE.baseUrl },
  };
  const boot = {
    page: "home", tab, chip, sort, sim: simQuery, weather,
    city: { slug: sec.city.slug, name: sec.city.name, count: sec.city.count, center: sec.city.center, radiusKm: sec.city.radiusKm, group: sec.city.group, dataSource: sec.city.dataSource, overseas: !!sec.city.overseas },
    cities: bootCities(snap),
    places: places.map((p) => compactPlace(p)),
    meta: { edition: m.edition_label, week_start: m.week_start, methodology: m.methodology_version },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: sec.city.overseas ? false : KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };

  const feed = `<main class="home-feed" id="homeFeed">
  <header class="home-top">
    ${logoHtml("/")}
    <div class="home-actions">
      <a class="icon-btn" href="/map" aria-label="지도 열기">${icon("map", "", 22)}</a>
      <button class="icon-btn" id="homeSearchBtn" type="button" aria-label="검색">${icon("search", "", 22)}</button>
    </div>
  </header>
  <div class="feed-scroll" id="feedScroll">
    ${fallbackBanner(freshness)}
    <section class="hero-card" aria-labelledby="heroTitle">
      <div class="hero-copy">
        <span class="hero-kicker">12월 · 이번 주</span>
        <h1 id="heroTitle">크리스마스<br>명소 TOP 10</h1>
        <p>AI 6곳이 꼽은 서울 명소·문화·카페</p>
        <a class="hero-cta" href="/trends?theme=christmas">TOP 10 보기 ${icon("arrowUpRight", "", 16)}</a>
      </div>
      <div class="hero-art" aria-hidden="true">${xmasArt()}</div>
    </section>
    <div class="home-city-row">
      ${weatherChipHtml(sec.city.name, weather, "weatherChip", "home-weather")}
      <span class="home-city-label">${esc(sec.city.name)} 기준 · ${sec.city.count}곳</span>
      <a class="home-city-link" href="/map">지도에서 보기 ${icon("chevronRight", "", 14)}</a>
    </div>
    ${feedSec("근처 맛집", `/map?city=${sec.city.slug}&tab=dining`, sec.dining)}
    ${feedSec("근처 카페", `/map?city=${sec.city.slug}&tab=cafe`, sec.cafe)}
    ${feedSec("지금 급상승", `/trends`, sec.rising, true)}
    ${feedSec("근처 명소", `/map?city=${sec.city.slug}&tab=attraction`, sec.places)}
    ${brandFoot(snap)}
  </div>
  ${pillTabbar("explore")}
</main>`;

  const desk = mapAppHtml({ snap, city: sec.city, weather, freshness, places, tab, chip, sort });

  const body = `${feed}
${desk}
${searchOverlayHtml()}`;

  return doc({
    meta: headMeta({ title, desc, canonical, ogImage: "/og/home.png", jsonLd }),
    body, boot, bodyClass: "page-home",
  });
}

function feedSec(title, href, list, showBadge = false) {
  if (!list.length) return "";
  return `<section class="feed-sec">
  <div class="sec-head"><h2>${esc(title)}</h2><a class="sec-more" href="${href}">전체 ${icon("chevronRight", "", 16)}</a></div>
  <div class="card-grid">${list.map((p) => pcardHtml(p)).join("\n")}</div>
</section>`;
}

function xmasArt() {
  return `<svg viewBox="0 0 180 180" width="180" height="180" fill="none" stroke="#EA580C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M90 18 62 66h14L54 104h16L48 146h84l-22-42h16L104 66h14L90 18Z" fill="#FFF7ED"/>
  <path d="M90 146v22M74 168h32"/>
  <path d="M90 18v-8M82 14l8-4 8 4"/>
  <circle cx="90" cy="58" r="4" fill="#F97316" stroke="none"/>
  <circle cx="76" cy="96" r="4" fill="#F97316" stroke="none"/>
  <circle cx="104" cy="96" r="4" fill="#F97316" stroke="none"/>
  <circle cx="72" cy="132" r="4" fill="#F97316" stroke="none"/>
  <circle cx="108" cy="132" r="4" fill="#F97316" stroke="none"/>
  <circle cx="90" cy="120" r="4" fill="#F97316" stroke="none"/>
  <path d="M34 60l6 6M40 60l-6 6M142 44l6 6M148 44l-6 6M146 122l5 5M151 122l-5 5" stroke="#FDBA74"/>
</svg>`;
}

// ---------- MAP ----------
export function renderMap({ snap, city, weather, freshness, simQuery, places, tab, chip, sort }) {
  const m = snap.meta;
  const isGenrank = (city.dataSource || "genrank") === "genrank";
  const title = city.overseas
    ? `${city.name} 여행 지도 — 해외 명소 ${city.count}곳 | 핀트 (Pint)`
    : isGenrank ? `${city.name} 트렌드 지도 — 지금 뜨는 장소 ${city.count}곳 | 핀트 (Pint)`
      : `${city.name} 맛집·카페 지도 — 카카오맵 기준 ${city.count}곳 | 핀트 (Pint)`;
  const desc = city.overseas
    ? `${city.name}의 해외 명소 ${city.count}곳을 OpenFreeMap 지도에서. 위키데이터·위키백과 공개 좌표 · 카카오 상세 미지원 · Google Maps 길찾기.`
    : isGenrank ? `${city.name}에서 AI 6곳이 꼽은 지금 뜨는 카페·맛집·명소 ${city.count}곳을 지도에서. GenRank.com 실측 데이터 · ${m.edition_label}.`
      : `${city.name} 맛집·카페·명소 ${city.count}곳을 카카오맵 기준으로. AI 실측 질문이 아직 없는 지역이라 점수 없이 실제 장소만 표시합니다. 출처: GenRank.com.`;
  const canonical = `${SITE.baseUrl}/map?city=${city.slug}`;
  const boot = {
    page: "map", tab, chip, sort, sim: simQuery, weather,
    city: { slug: city.slug, name: city.name, count: city.count, center: city.center, group: city.group, dataSource: city.dataSource, overseas: !!city.overseas },
    cities: bootCities(snap),
    places: places.map((p) => compactPlace(p)),
    meta: { edition: m.edition_label, week_start: m.week_start, methodology: m.methodology_version },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: city.overseas ? false : KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const body = `${fallbackBanner(freshness)}
${mapAppHtml({ snap, city, weather, freshness, places, tab, chip, sort })}
${searchOverlayHtml()}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "ItemList", name: `${city.name} 트렌드 장소`,
    numberOfItems: city.count, itemListElement: places.slice(0, 10).map((p, i) => ({
      "@type": "ListItem", position: i + 1, name: p.name, url: `${SITE.baseUrl}/place/${encodeURIComponent(p.slug)}`,
    })),
  };
  return doc({ meta: headMeta({ title, desc, canonical, ogImage: `/og/city-${city.slug}.png`, jsonLd }), body, boot, bodyClass: "page-map" });
}

// ---------- CITY ----------
export function renderCity({ snap, city, weather, freshness, places, top, simQuery }) {
  const m = snap.meta;
  const src = city.dataSource || "genrank";
  const overseas = !!city.overseas;
  const isGenrank = src === "genrank";
  const title = overseas
    ? `${city.name} 여행 명소 — 위키백과·위키데이터 기준 ${city.name} 명소 ${city.count}곳 | 핀트 (Pint)`
    : isGenrank
      ? `${city.name} 트렌드 지도 — ${city.name} 카페·맛집·명소 ${city.count}곳 | 핀트 (Pint)`
      : `${city.name} 맛집·카페·명소 — 카카오맵 기준 ${city.name} 인기 장소 ${city.count}곳 | 핀트 (Pint)`;
  const desc = overseas
    ? `${city.name}(${city.fullName})의 명소 ${city.count}곳. 위키데이터·한국어 위키백과에 등재된 실제 좌표 장소를 지도와 목록으로. 해외 장소는 카카오 상세 미지원 · Google Maps 길찾기 · 출처: GenRank.com ${m.edition_label}.`
    : isGenrank
      ? `${city.name}에서 AI 6곳이 공통으로 꼽은 지금 뜨는 장소 ${city.count}곳. 카페·맛집·명소를 지도와 순위로 보고 바로 길찾기하세요. GenRank.com · ${m.edition_label}.`
      : `${city.name}의 맛집·카페·명소 ${city.count}곳을 카카오맵 실제 장소로. 이 지역은 GenRank AI 실측 질문이 아직 없어 AI 점수 없이 카카오맵 기준으로만 표시합니다. 출처: GenRank.com · ${m.edition_label}.`;
  const canonical = `${SITE.baseUrl}/city/${city.slug}`;
  const boot = {
    page: "city", sim: simQuery, weather,
    city: { slug: city.slug, name: city.name, count: city.count, center: city.center, group: city.group, dataSource: city.dataSource, overseas },
    cities: bootCities(snap),
    places: places.map((p) => compactPlace(p)),
    meta: { edition: m.edition_label, week_start: m.week_start, methodology: m.methodology_version },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: overseas ? false : KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const groups = overseas
    ? [{ key: "attraction", label: "명소" }]
    : [{ key: "dining", label: "맛집" }, { key: "cafe", label: "카페" }, { key: "attraction", label: "명소" }];
  const jsonLd = {
    "@context": "https://schema.org", "@type": "ItemList", name: `${city.name} ${overseas ? "여행 명소" : "트렌드 장소"}`,
    numberOfItems: city.count, itemListElement: top.slice(0, 20).map((p, i) => ({
      "@type": "ListItem", position: i + 1, name: p.name, url: `${SITE.baseUrl}/place/${encodeURIComponent(p.slug)}`,
    })),
  };
  const edition = `출처: GenRank.com · ${esc(m.edition_label)}`;
  const headMetaLine = overseas
    ? `<span class="city-edition">해외 장소 · 카카오 상세 미지원 · 위키데이터·위키백과 좌표 · 출처: GenRank.com</span>`
    : isGenrank
      ? `<span class="city-edition">출처: GenRank.com · ${esc(m.edition_label)}</span>`
      : `<span class="city-edition">카카오맵 기준 · AI 실측 없는 지역 · 출처: GenRank.com</span>`;
  const lede = overseas
    ? `위키데이터와 한국어 위키백과에 문서가 있는 <strong>${esc(city.name)}</strong>의 명소 <strong>${city.count}곳</strong>을 실제 좌표로 지도에 표시합니다. 해외 장소라 AI 실측 점수는 넣지 않았고, 카카오 상세 대신 Google Maps 길찾기와 원문 출처를 안내합니다.`
    : isGenrank
      ? `AI 6곳이 공통으로 꼽은 ${esc(city.name)}의 뜨는 장소 <strong>${city.count}곳</strong>을 지도에서 바로 찾고, 길찾기·저장까지 이어서 하세요.`
      : `GenRank.com의 AI 실측 질문이 아직 없는 지역이라, 카카오맵에서 찾은 <strong>${esc(city.name)}</strong>의 실제 맛집·카페·명소 <strong>${city.count}곳</strong>을 보여드려요. AI 점수·순위는 표시하지 않습니다.`;
  const cta2 = isGenrank
    ? `<a class="btn" href="/trends?city=${esc(city.slug)}">${icon("trend", "", 18)} 급상승만 보기</a>`
    : overseas
      ? `<a class="btn" href="#genrank-overseas">${icon("trend", "", 18)} GenRank 해외 질문</a>`
      : `<a class="btn" href="/map?city=${esc(city.slug)}&tab=dining">${icon("map", "", 18)} 맛집 지도</a>`;
  const mapBadge = overseas ? "OpenStreetMap · 위키데이터" : isGenrank ? "GenRank.com" : "카카오맵 기준";

  // overseas: GenRank's real city-level travel questions that mention this city
  const gq = (city.genrankOverseas && city.genrankOverseas.questions) || [];
  const gqBlock = gq.length ? `<section class="city-desc city-genrank-overseas" id="genrank-overseas">
    <h2>GenRank.com 해외 여행 질문 실측</h2>
    <p>도쿄·파리 같은 해외 도시에는 지역 장소 질문이 아직 없지만, GenRank.com이 매주 측정하는 해외 여행 질문에는 이 도시가 실제로 꼽힙니다. 점수는 지어내지 않고 질문별 측정값을 그대로 옮겼습니다.</p>
    <ul class="ovs-q-list">${gq.map((q) => `<li><a href="${SITE.grBase}/q/${esc(q.slug)}" target="_blank" rel="noopener"><strong>${esc(q.text)}</strong><span>순위 ${q.rank}위 · AI 6곳 중 ${q.mentions}곳${q.rank1 ? ` · 1순위 ${q.rank1}곳` : ""}</span>${icon("arrowUpRight", "", 13)}</a></li>`).join("")}</ul>
  </section>` : "";

  const descBlock = overseas
    ? `<section class="city-desc">
    <h2>${esc(city.name)} 데이터는 어디서 왔나요</h2>
    <p>이 페이지의 명소는 <strong>위키데이터</strong>에 좌표가 있고 <strong>한국어 위키백과</strong> 문서가 있는 관광지·박물관·공원을 언어판 문서 수 순으로 모은 것입니다. 인기 점수나 AI 추천 점수를 지어내지 않습니다. 해외 지역은 카카오맵 상세 정보(영업시간·메뉴·로드뷰)를 지원하지 않아 카카오 상세 칸을 넣지 않았고, 각 장소의 출처 원문(위키백과)과 Google Maps 길찾기로 바로 이어집니다.</p>
  </section>${gqBlock}`
    : isGenrank
      ? `<section class="city-desc">
    <h2>${esc(city.name)}에서는 지금 무엇이 뜨나요</h2>
    <p>핀트는 GenRank.com이 ${esc(m.edition_label)}에 실제로 측정한 AI 6곳(${esc(m.models.map((x) => x.name).join(", "))})의 추천과 인용 출처를 모아 ${esc(city.name)}의 장소를 보여 줍니다. 합의 점수는 ${esc(m.methodology_version)} 방법론에 따라 언급한 AI 수·1순위 수·평균 순위를 묶어 계산하고, 지난주(${esc(m.prev_week_start)}) 대비 순위 변동(▲)과 새로 진입한 곳(NEW)을 함께 표시합니다.</p>
  </section>`
      : `<section class="city-desc">
    <h2>${esc(city.name)} 데이터는 어디서 왔나요</h2>
    <p>GenRank.com의 AI 6곳 실측 질문이 아직 이 지역에 없어서, <strong>카카오맵 실제 장소 검색</strong>으로 찾은 맛집·카페·명소를 보여 드립니다. AI 합의 점수·순위·주간 변동은 지어내지 않고 표시하지 않습니다. 영업시간·전화·주소·사진은 카카오맵 등록 정보를 그대로 불러옵니다.</p>
  </section>`;

  const body = `${simpleTop({ back: "/" })}
${fallbackBanner(freshness)}
<main class="city-page">
  <section class="city-head">
    <p class="kicker">${overseas ? "해외 도시 · 위키백과 기준" : isGenrank ? "도시별 트렌드 지도" : "카카오맵 기준 지역 지도"}</p>
    <h1>${esc(city.name)} ${overseas ? "여행 명소" : isGenrank ? "트렌드 지도" : "인기 장소"}</h1>
    <p class="lede">${lede}</p>
    <div class="city-head-meta">${weatherChipHtml(city.name, weather, "weatherChip", "home-weather")}${headMetaLine}</div>
    <div class="city-head-cta"><a class="btn btn-primary" href="/map?city=${esc(city.slug)}">${icon("map", "", 18)} 지도에서 보기</a>${cta2}</div>
  </section>
  <section class="city-map-wrap">
    <div id="map" class="map-canvas" data-city-map></div>
    <div class="map-badge"><span class="mb-dot"></span>${mapBadge}</div>
  </section>
  <section class="city-groups">
    ${groups.map((g) => `<a class="city-group-link" href="/map?city=${esc(city.slug)}&tab=${g.key}"><strong>${g.label}</strong><span>${filterPlaces(snap, { city: city.slug, tab: g.key }).length}곳</span>${icon("chevronRight", "", 16)}</a>`).join("")}
  </section>
  <section class="city-list-sec">
    <div class="sec-head"><h2>${esc(city.name)} ${overseas ? "명소 목록" : isGenrank ? "트렌드 순위" : "인기 장소"}</h2><a class="sec-more" href="/map?city=${esc(city.slug)}">지도에서 보기 ${icon("chevronRight", "", 16)}</a></div>
    <div class="card-grid card-grid-city">${top.map((p) => pcardHtml(p)).join("\n")}</div>
  </section>
  ${descBlock}
  <section class="city-others">
    <h2>다른 도시</h2>
    <div class="city-chips">${snap.cities.filter((c) => c.slug !== city.slug).map((c) => `<a class="city-chip" href="/city/${esc(c.slug)}">${esc(c.name)} <span>${c.count}</span></a>`).join("")}</div>
  </section>
  ${brandFoot(snap)}
</main>
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical, ogImage: `/og/city-${city.slug}.png`, jsonLd }), body, boot, bodyClass: "page-city" });
}

// ---------- PLACE ----------
function kakaoInfoHtml(place, kd) {
  const k = place.kakao;
  if (!k) {
    const q = encodeURIComponent(`${place.name} ${place.cityName}`);
    return `<div class="kakao-miss">
      <p class="km-title">${icon("info", "", 18)} 카카오 상세 정보 미확인</p>
      <p>이 장소의 카카오맵 등록 정보를 이름·좌표로 자동 확인하지 못했어요. 영업시간·전화번호 같은 정보는 넣지 않았습니다.</p>
      <a class="btn btn-sm" href="https://map.kakao.com/?q=${q}" target="_blank" rel="noopener">카카오맵에서 검색하기 ${icon("arrowUpRight", "", 14)}</a>
    </div>`;
  }
  if (!kd || !kd.ok) {
    return `<div class="kakao-miss" id="kakaoMiss" data-kakao-id="${esc(k.id)}">
      <p class="km-title">${icon("info", "", 18)} 카카오 상세 정보 미확인</p>
      <p>카카오맵(${esc(k.placeUrl)})에는 연결됐지만 상세 응답을 받지 못했어요. 잠시 후 다시 불러오거나 카카오맵에서 확인해 주세요.</p>
      <a class="btn btn-sm" href="${esc(k.placeUrl)}" target="_blank" rel="noopener">카카오맵에서 보기 ${icon("arrowUpRight", "", 14)}</a>
    </div>`;
  }
  const o = kd.open || {};
  const hours = (o.hours || []).slice(0, 4);
  const menus = (kd.menu || []).slice(0, 4);
  const r = kd.rating || {};
  return `<div class="kakao-info" id="kakaoInfo" data-kakao-id="${esc(k.id)}">
    <dl class="k-info">
      ${o.status || o.detail ? `<div class="k-row"><dt>${icon("clock", "", 16)} 영업</dt><dd><strong>${esc(o.status || "정보 없음")}${o.detail ? " · " + esc(o.detail) : ""}</strong></dd></div>` : ""}
      ${kd.roadAddress ? `<div class="k-row"><dt>${icon("pin", "", 16)} 주소</dt><dd>${esc(kd.roadAddress)}${kd.zoneNo ? ` <span class="k-zone">(${esc(kd.zoneNo)})</span>` : ""}</dd></div>` : ""}
      ${kd.phone ? `<div class="k-row"><dt>${icon("phone", "", 16)} 전화</dt><dd><a href="tel:${esc(kd.phone.replace(/[^0-9+]/g, ""))}">${esc(kd.phone)}</a></dd></div>` : ""}
      ${kd.categoryPath ? `<div class="k-row"><dt>${icon("sliders", "", 16)} 분류</dt><dd>${esc(kd.categoryPath)}</dd></div>` : ""}
      ${r.score > 0 ? `<div class="k-row"><dt>${icon("star", "", 16)} 평점</dt><dd>${r.score.toFixed(1)} <span class="k-muted">· 리뷰 ${r.reviews}개 (카카오맵)</span></dd></div>` : ""}
      ${kd.subway ? `<div class="k-row"><dt>${icon("route", "", 16)} 지하철</dt><dd>${esc(kd.subway.station)} ${esc(kd.subway.exit)}번 출구 · 도보 ${kd.subway.minutes}분</dd></div>` : ""}
    </dl>
    ${hours.length ? `<ul class="k-hours">${hours.map((h) => `<li class="${h.today ? "is-today" : ""}"><span>${esc(h.day)}</span><span>${esc(h.time)}</span></li>`).join("")}</ul>` : ""}
    ${menus.length ? `<div class="k-menu"><h3>대표 메뉴</h3><ul>${menus.map((m) => `<li><span class="km-name">${esc(m.name)}</span><span class="km-price">${m.price ? Number(m.price).toLocaleString("ko-KR") + "원" : ""}</span></li>`).join("")}</ul><p class="k-src">메뉴·가격은 카카오맵 등록 정보 · 바뀔 수 있음</p></div>` : ""}
    <div class="k-actions">
      <a class="btn btn-sm" href="${esc(k.placeUrl)}" target="_blank" rel="noopener">카카오맵에서 보기 ${icon("arrowUpRight", "", 14)}</a>
      ${kd.homepages && kd.homepages[0] ? `<a class="btn btn-sm" href="${esc(kd.homepages[0])}" target="_blank" rel="noopener">홈페이지 ${icon("arrowUpRight", "", 14)}</a>` : ""}
    </div>
  </div>`;
}

export function renderPlace({ snap, place, nearby, kd, freshness, simQuery, origin }) {
  const m = snap.meta;
  const src = srcOf(place);
  const isGenrank = src === "genrank";
  const isOverseas = src === "overseas";
  const q = (place.srcs && place.srcs[0]) ? place.srcs[0].q : "";
  const qinfo = snap.questions[q] || { text: "", catName: place.catName };
  const qUrl = grQuestion(q, SITE.grBase);
  const rank = topRankLabel(place);
  const title = `${place.name} — ${place.cityName} ${place.catShort}${isOverseas ? " (해외 · 위키 기준)" : isGenrank ? "" : " (카카오맵 기준)"} | 핀트 (Pint)`;
  const desc = isOverseas
    ? `${place.name}: ${place.cityName}(${place.fullName || place.cityName})의 해외 명소. 위키데이터·한국어 위키백과 공개 좌표 기준 · 해외 장소는 카카오 상세 미지원 · Google Maps 길찾기 · 출처: GenRank.com.`
    : isGenrank
      ? `${place.name}: AI 6곳 중 ${place.mentions}곳이 꼽은 ${place.cityName} ${place.catShort}${place.hood ? " (" + place.hood + ")" : ""}. ${trendSentence(place)} 출처: GenRank.com · ${m.edition_label}.`
      : `${place.name}: 카카오맵 기준 ${place.cityName} ${place.catShort}${place.hood ? " (" + place.hood + ")" : ""}. AI 실측 질문이 아직 없는 지역이라 AI 점수 없이 카카오맵 실제 장소 정보만 표시합니다. 출처: GenRank.com.`;
  const canonical = `${SITE.baseUrl}/place/${encodeURIComponent(place.slug)}`;
  const kk = place.kakao;
  const lat = place.lat, lon = place.lon;
  const kakaoDir = kk ? `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${lat},${lon}` : `https://map.kakao.com/?q=${encodeURIComponent(place.name + " " + place.cityName)}`;
  const naverUrl = `https://map.naver.com/p/search/${encodeURIComponent(place.name + " " + (place.hood || place.cityName))}`;
  const googleUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  const googleSearch = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  const roadviewUrl = isOverseas ? googleSearch : `https://map.kakao.com/link/roadview/${lat},${lon}`;
  const streetLabel = isOverseas ? "Google 지도" : "거리보기";
  const hasRoad = isOverseas ? false : (!!(kk && kd && kd.ok && kd.roadview) || !!kk);
  const evalBadge = isOverseas ? "해외 장소" : place.trend ? `${place.hood || place.cityName} ${place.catShort} TOP ${place.trend.rankNow}` : `${place.cityName} ${place.catShort}`;
  const cites = place.cites || [];
  const wiki = place.wikipedia || null;
  const cityObj = snap.cities.find((c) => c.slug === place.city);
  const gq = (cityObj && cityObj.genrankOverseas && cityObj.genrankOverseas.questions) || [];
  const boot = {
    page: "place", sim: simQuery, weather: null,
    place: { slug: place.slug, name: place.name, city: place.city, cityName: place.cityName, hood: place.hood, lat, lon, catShort: place.catShort, hasKakao: !!kk, kakaoId: kk ? kk.id : null, roadview: hasRoad, roadviewUrl, placeUrl: kk ? kk.placeUrl : "", source: src, overseas: isOverseas },
    nearby: nearby.map((p) => compactPlace(p)),
    cities: bootCities(snap),
    meta: { edition: m.edition_label, week_start: m.week_start, week_label: m.week_label, prev_week_start: m.prev_week_start, methodology: m.methodology_version },
    placeMeta: { rank: rank ? rank.rank : null, total: rank ? rank.total : null },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: isOverseas ? false : KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Place", name: place.name,
    address: kd && kd.ok ? (kd.roadAddress || kd.address || `${place.cityName} ${place.hood || ""}`) : { "@type": "PostalAddress", addressLocality: place.cityName, addressRegion: place.cityName },
    geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lon },
    url: canonical,
    ...(kk ? { sameAs: kk.placeUrl } : {}),
    ...(wiki ? { sameAs: wiki.url } : {}),
    ...(kk && kd && kd.ok && kd.phone ? { telephone: kd.phone } : {}),
  };

  const openPill = isOverseas
    ? `<span class="open-pill is-unknown" id="openState" data-kakao-id="">해외 장소 · 카카오 상세 미지원</span>`
    : `<span class="open-pill" id="openState" data-kakao-id="${esc(kk ? kk.id : "")}">${kd && kd.ok && kd.open && kd.open.status ? esc(kd.open.status) : (kk ? "영업 정보 확인 중" : "카카오 상세 정보 미확인")}</span>`;

  const evalCard = isGenrank
    ? `<h2>평가</h2>
          <div class="eval-badge-row"><span class="eval-badge">${esc(evalBadge)}</span>${badgeHtml(place)}</div>
          <p class="eval-line"><strong>AI 6곳 중 ${place.mentions}곳</strong> 추천 · 1순위 ${place.rank1}곳 · 평균 ${place.meanRank}위</p>
          <p class="eval-trend">${esc(trendSentence(place))}</p>
          <a class="eval-link" href="${esc(qUrl)}" target="_blank" rel="noopener">GenRank.com 원문 질문 보기 ${icon("arrowUpRight", "", 14)}</a>
          ${cites.length ? `<div class="cite-block"><h3>AI가 실제로 인용한 출처</h3><ul class="cite-list">${cites.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener nofollow"><span class="cite-dom">${esc(c.domain)}</span><span class="cite-title">${esc(c.title)}</span></a></li>`).join("")}</ul><p class="cite-note">${place.citeLevel === "place" ? "이 장소를 상위 5위 안에 꼽은 AI 응답의 인용" : "질문 전체 대표 인용"}</p></div>` : ""}`
    : isOverseas
      ? `<h2>출처 · 안내</h2>
          <div class="eval-badge-row"><span class="eval-badge">${esc(evalBadge)}</span><span class="badge badge-overseas">위키 기준</span></div>
          <p class="eval-line"><strong>위키백과·위키데이터 공개 데이터</strong></p>
          <p class="eval-trend">해외 장소는 GenRank.com의 지역 장소 실측 질문 대상이 아니라서 AI 점수·순위를 표시하지 않아요. 위치와 이름은 위키데이터와 한국어 위키백과 문서에서 가져왔습니다.</p>
          <a class="eval-link" href="${esc(wiki ? wiki.url : place.wikidataUrl || googleSearch)}" target="_blank" rel="noopener">위키백과 원문 보기 ${icon("arrowUpRight", "", 14)}</a>
          ${gq.length ? `<div class="cite-block"><h3>이 도시가 꼽힌 GenRank.com 해외 여행 질문</h3><ul class="cite-list">${gq.map((x) => `<li><a href="${SITE.grBase}/q/${esc(x.slug)}" target="_blank" rel="noopener"><span class="cite-dom">GenRank · ${x.rank}위</span><span class="cite-title">${esc(x.text)} — AI 6곳 중 ${x.mentions}곳</span></a></li>`).join("")}</ul><p class="cite-note">인용 출처 원문 링크 · 도시 단위 측정값이며 장소별 점수가 아닙니다</p></div>` : ""}`
      : `<h2>평가</h2>
          <div class="eval-badge-row"><span class="eval-badge">카카오맵 기준</span></div>
          <p class="eval-line"><strong>카카오맵 실제 장소</strong> · AI 실측 없음</p>
          <p class="eval-trend">이 지역은 GenRank.com의 AI 6곳 실측 질문이 아직 없어서 AI 점수·순위를 표시하지 않아요. 영업시간·주소·평점·사진은 카카오맵 등록 정보를 그대로 보여드립니다.</p>
          ${kk ? `<a class="eval-link" href="${esc(kk.placeUrl)}" target="_blank" rel="noopener">카카오맵에서 보기 ${icon("arrowUpRight", "", 14)}</a>` : ""}`;

  const menuCard = isOverseas
    ? `<div class="kakao-miss overseas-miss" id="kakaoOverseasMiss">
          <p class="km-title">${icon("info", "", 18)} 해외 장소 · 카카오 상세 미지원</p>
          <p>해외 지역은 카카오맵 상세 정보(영업시간·메뉴·로드뷰·평점)를 지원하지 않아요. 아래 Google Maps에서 위치와 길찾기를 바로 확인하세요.</p>
          <a class="btn btn-primary btn-sm" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps 길찾기 ${icon("arrowUpRight", "", 14)}</a>
          <a class="btn btn-sm" href="${esc(googleSearch)}" target="_blank" rel="noopener">Google 지도에서 보기 ${icon("arrowUpRight", "", 14)}</a>
        </div>`
    : kakaoInfoHtml(place, kd);

  const whySec = isGenrank
    ? `<h2>왜 지금 뜨나요</h2>
        <p class="why-lead">${esc(trendSentence(place))}</p>
        <ul class="why-facts">
          <li><span>합의 점수</span><strong>${place.score}점</strong>${place.trend ? `<em>(지난주 ${place.trend.prevScore}점 → ${place.trend.delta >= 0 ? "+" : ""}${place.trend.delta})</em>` : ""}</li>
          <li><span>꼽은 AI</span><strong>6곳 중 ${place.mentions}곳</strong><em>${esc((place.models || []).join(", "))}</em></li>
          <li><span>1순위 지지</span><strong>${place.rank1}곳</strong><em>${esc((place.rank1Models || []).join(", ") || "없음")}</em></li>
          <li><span>평균 순위</span><strong>${place.meanRank}위</strong><em>최고 ${place.bestRank}위</em></li>
          <li><span>측정 질문</span><strong>“${esc(qinfo.text)}”</strong><em><a href="${esc(qUrl)}" target="_blank" rel="noopener">GenRank 질문 원문 ${icon("arrowUpRight", "", 12)}</a></em></li>
          <li><span>측정 주</span><strong>${esc(m.edition_label)}</strong><em>지난주 ${esc(m.prev_week_start)} 대비 · 방법론 v${esc(m.methodology_version)}</em></li>
        </ul>
        <p class="why-method">합의 점수 = 언급한 AI 수 × 10 + 1순위 수 × 15 − 평균 순위. GenRank.com의 방법론 v${esc(m.methodology_version)} 측정값을 그대로 집계했습니다.</p>`
    : isOverseas
      ? `<h2>어떤 곳인가요</h2>
        <p class="why-lead">${esc(trendSentence(place))}</p>
        <ul class="why-facts">
          <li><span>분류</span><strong>${esc(place.catName)}</strong><em>위키데이터 분류 기준</em></li>
          <li><span>위치</span><strong>${esc(place.cityName)} · ${lat.toFixed(4)}, ${lon.toFixed(4)}</strong><em>${esc(place.fullName || place.cityName)}</em></li>
          <li><span>위키백과 문서</span><strong>${place.sitelinks || 0}개 언어판</strong><em><a href="${esc(wiki ? wiki.url : "")}" target="_blank" rel="noopener">한국어 위키백과 원문 ${icon("arrowUpRight", "", 12)}</a></em></li>
          <li><span>위키데이터</span><strong>${esc((place.wikidataUrl || "").split("/").pop() || "-")}</strong><em><a href="${esc(place.wikidataUrl || "")}" target="_blank" rel="noopener">위키데이터 항목 ${icon("arrowUpRight", "", 12)}</a></em></li>
          <li><span>데이터</span><strong>해외 장소 · 카카오 상세 미지원</strong><em>Google Maps 길찾기 · 위키백과 원문 링크 사용</em></li>
          <li><span>기준 주</span><strong>${esc(m.edition_label)}</strong><em>GenRank.com 방법론 v${esc(m.methodology_version)} · 해외 명소는 AI 실측 대상 아님</em></li>
        </ul>
        <p class="why-method">명소 순서는 한국어 위키백과 문서가 있는 위키데이터 관광지·박물관·공원을 언어판 문서 수가 많은 순으로 정렬한 것입니다. 인기 점수나 AI 점수를 지어내지 않습니다.</p>`
      : `<h2>어떤 곳인가요</h2>
        <p class="why-lead">${esc(trendSentence(place))}</p>
        <ul class="why-facts">
          <li><span>분류</span><strong>${esc(place.catName)}</strong><em>카카오맵 분류 기준</em></li>
          <li><span>주소</span><strong>${esc((kd && kd.ok && (kd.roadAddress || kd.address)) || (kk && (kk.roadAddress || kk.address)) || place.cityName)}</strong><em>${esc(place.hood || place.cityName)}</em></li>
          <li><span>데이터</span><strong>카카오맵 기준 인기 장소</strong><em>AI 실측 질문이 아직 없는 지역 · 점수 없음</em></li>
          <li><span>기준 주</span><strong>${esc(m.edition_label)}</strong><em>출처: GenRank.com · 방법론 v${esc(m.methodology_version)}</em></li>
        </ul>
        <p class="why-method">이 지역은 GenRank.com의 AI 6곳 지역 질문이 아직 측정되지 않아, 카카오맵 실제 장소 검색 결과를 그대로 보여 드립니다. AI 합의 점수·주간 변동은 지어내지 않습니다.</p>`;

  const directions = isOverseas
    ? `<div class="action-row action-row-3">
          <a class="btn btn-primary" href="${esc(googleUrl)}" target="_blank" rel="noopener">${icon("route", "", 18)} Google Maps 길찾기</a>
          <a class="btn" href="${esc(googleSearch)}" target="_blank" rel="noopener">Google 지도에서 보기</a>
          <a class="btn" href="${esc(wiki ? wiki.url : place.wikidataUrl || googleSearch)}" target="_blank" rel="noopener">위키백과 원문</a>
        </div>
        <div class="action-row action-row-3">
          <button class="btn" id="saveBtn2" type="button" data-slug="${esc(place.slug)}">${icon("star", "", 18)} <span>저장</span></button>
          <button class="btn" id="stampBtn" type="button" data-slug="${esc(place.slug)}">${icon("stamp", "", 18)} <span>다녀옴 스탬프</span></button>
          <button class="btn" id="copyBtn" type="button">${icon("copy", "", 18)} <span>링크 복사</span></button>
        </div>
        <p class="copy-note">해외 장소는 카카오 상세 정보를 지원하지 않아 Google Maps 길찾기를 기본 버튼으로 둡니다.</p>`
    : `<div class="action-row action-row-3">
          <a class="btn btn-primary" href="${esc(kakaoDir)}" target="_blank" rel="noopener">${icon("route", "", 18)} 카카오맵 길찾기</a>
          <a class="btn" href="${esc(naverUrl)}" target="_blank" rel="noopener">네이버지도</a>
          <a class="btn" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps</a>
        </div>
        <div class="action-row action-row-3">
          <button class="btn" id="saveBtn2" type="button" data-slug="${esc(place.slug)}">${icon("star", "", 18)} <span>저장</span></button>
          <button class="btn" id="stampBtn" type="button" data-slug="${esc(place.slug)}">${icon("stamp", "", 18)} <span>다녀옴 스탬프</span></button>
          <button class="btn" id="copyBtn" type="button">${icon("copy", "", 18)} <span>링크 복사</span></button>
        </div>
        <p class="copy-note" id="copyNote" role="status" hidden>링크를 복사했어요.</p>`;

  const dirSheet = isOverseas
    ? `<a class="sheet-opt" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps 길찾기 <span>${esc(place.name)}</span></a>
      <a class="sheet-opt" href="${esc(googleSearch)}" target="_blank" rel="noopener">Google 지도에서 보기 <span>좌표 ${lat.toFixed(4)}, ${lon.toFixed(4)}</span></a>
      <a class="sheet-opt" href="${esc(wiki ? wiki.url : place.wikidataUrl || googleSearch)}" target="_blank" rel="noopener">위키백과 원문 <span>출처 원문 링크</span></a>
      <button class="sheet-opt" id="copyPlaceLink" type="button">링크 복사 <span>이 장소 페이지 주소</span></button>`
    : `<a class="sheet-opt" href="${esc(kakaoDir)}" target="_blank" rel="noopener">카카오맵 길찾기 <span>${esc(place.name)}</span></a>
      <a class="sheet-opt" href="${esc(naverUrl)}" target="_blank" rel="noopener">네이버지도 <span>검색으로 열기</span></a>
      <a class="sheet-opt" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps <span>좌표 ${lat.toFixed(4)}, ${lon.toFixed(4)}</span></a>
      <button class="sheet-opt" id="copyPlaceLink" type="button">링크 복사 <span>이 장소 페이지 주소</span></button>`;

  const nearbyTitle = isOverseas ? "주변 다른 해외 명소" : isGenrank ? "주변 비슷한 트렌드 장소" : "주변 다른 장소";
  const nearbyHtml = nearby.map((p) => {
    const ps = srcOf(p);
    const sub = ps === "overseas" ? `${p.catShort} · 위키 문서 ${p.sitelinks || 0}개 언어` : ps === "kakao" ? `${p.catShort} · 카카오맵 기준` : `${p.catShort} · AI 6곳 중 ${p.mentions}곳 ${p.badge ? "· " + esc(p.badge) : ""}`;
    return `<a class="nearby-item" href="/place/${encodeURIComponent(p.slug)}">
          <div class="nearby-thumb" data-thumb="${esc(p.slug)}"><span class="thumb-fallback">${icon(catIcon(p), "", 20)}</span><img alt="" loading="lazy" hidden></div>
          <div class="nearby-info"><strong>${esc(p.name)}</strong><span>${sub}</span></div>
        </a>`;
  }).join("");

  const foot = isOverseas
    ? `해외 장소 · 카카오 상세 미지원 · 이름·좌표: 위키데이터·위키백과 · 출처: GenRank.com · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}`
    : isGenrank
      ? `출처: GenRank.com · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)} · 카카오 장소 상세: velomaps-api`
      : `카카오맵 기준 인기 장소 · AI 실측 없는 지역 · 출처: GenRank.com · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}`;
  const mapBadge = isOverseas ? "OpenStreetMap · 위키데이터" : isGenrank ? "GenRank.com" : "카카오맵 기준";

  const body = `<main class="detail-page" data-slug="${esc(place.slug)}">
  <header class="detail-top">
    <button class="icon-btn" id="detailClose" type="button" aria-label="닫기">${icon("close", "", 22)}</button>
    <div class="detail-crumb"><a href="/city/${esc(place.city)}">${esc(place.cityName)}</a><span>·</span><span>${esc(place.hood || place.catShort)}</span></div>
    <button class="icon-btn" id="detailShareTop" type="button" aria-label="공유">${icon("share", "", 20)}</button>
  </header>
  ${fallbackBanner(freshness)}
  <div class="detail-grid">
    <article class="detail-panel">
      <div class="detail-hero">
        <a class="hero-street" href="${esc(roadviewUrl)}" target="_blank" rel="noopener" id="roadviewBtn" data-roadview="${esc(isOverseas ? "" : (place.roadviewUrl || ""))}">
          <div class="mini-map" id="detailMiniMap" data-lat="${lat}" data-lon="${lon}"></div>
          <span class="street-label">${icon("route", "", 16)} ${streetLabel}</span>
        </a>
        <div class="hero-photo" data-thumb-hero="${esc(place.slug)}" data-photo-url="${esc(kd && kd.ok ? photoResize(kd.photo, 800, 600) : "")}">
          <span class="thumb-fallback">${icon(catIcon(place), "", 34)}</span>
          ${kd && kd.ok && kd.photo ? `<img src="${esc(photoResize(kd.photo, 800, 600))}" alt="${esc(place.name)} 대표 사진" loading="eager" decoding="async">` : `<img alt="" hidden>`}
        </div>
      </div>
      <div class="detail-title">
        <div class="title-main">
          <div class="title-row"><h1>${esc(place.name)}</h1>${badgeHtml(place)}${isGenrank ? "" : srcBadge(place)}</div>
          <p class="title-sub">${openPill}<span>${esc(place.catName)}</span><span>${esc(place.hood || place.cityName)}</span></p>
        </div>
        <div class="title-actions">
          <button class="round-btn" id="saveBtn" type="button" data-slug="${esc(place.slug)}" aria-pressed="false" aria-label="저장">${icon("star", "", 22)}</button>
          <button class="round-btn round-orange" id="routeBtn" type="button" aria-label="길찾기">${icon("arrowUpRight", "", 22)}</button>
        </div>
      </div>
      <div class="info-cards">
        <section class="info-card eval-card">
          ${evalCard}
        </section>
        <section class="info-card menu-card" id="menuCard">
          <h2>${isOverseas ? "위치 · 길찾기" : "메뉴 / 정보"}</h2>
          ${menuCard}
        </section>
      </div>
      <section class="detail-sec why">
        ${whySec}
      </section>
      <section class="detail-sec actions" id="directions">
        <h2>길찾기 · 저장</h2>
        ${directions}
      </section>
      <section class="detail-sec nearby">
        <h2>${nearbyTitle}</h2>
        <div class="nearby-list">${nearbyHtml}</div>
      </section>
      <footer class="detail-foot">${foot}</footer>
    </article>
    <aside class="detail-map-wrap" aria-label="위치 지도"><div id="map" class="map-canvas"></div><div class="map-badge"><span class="mb-dot"></span>${mapBadge}</div></aside>
  </div>
  <div class="dir-sheet" id="dirSheet" hidden>
    <div class="overlay-card overlay-card-sm">
      <div class="overlay-head"><strong>길찾기</strong><button class="icon-btn" id="dirSheetClose" type="button" aria-label="닫기">${icon("close", "", 20)}</button></div>
      ${dirSheet}
    </div>
  </div>
  <div class="toast" id="toast" role="status" hidden></div>
</main>
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical, ogImage: "/og/place.png", jsonLd }), body, boot, bodyClass: "page-place" });
}

// ---------- LIVE KAKAO PLACE (from /api/explore · /api/nearby) ----------
export function renderKakaoPlace({ snap, kid, kd, freshness, simQuery, lat, lon }) {
  const m = snap.meta;
  const cat = kakaoCatOf(kd.categoryPath || kd.category || "") || { cat: "places-travel-attractions", catName: "장소", catShort: "장소", catGroup: "attractions", tags: [] };
  const idNum = String(kid || "").replace(/[^0-9]/g, "");
  const la = Number.isFinite(lat) ? lat : 37.5665;
  const lo = Number.isFinite(lon) ? lon : 126.978;
  const addr = kd.roadAddress || kd.address || "";
  const cityName = addr ? addr.split(" ").slice(0, 2).join(" ") : (kd.category || "실시간 검색");
  const dm = String(kd.address || "").match(/([가-힣]{1,5}(?:동|읍|면|가))\s/);
  const hood = dm && dm[1].length <= 6 ? dm[1] : null;
  const place = {
    slug: "kakao-" + idNum, id: "k" + idNum.slice(-7), name: kd.name || "장소", city: "live", cityName, hood,
    lat: la, lon: lo, prec: "exact", tags: cat.tags, cat: cat.cat, catName: cat.catName, catShort: cat.catShort, catGroup: cat.catGroup,
    mentions: 0, rank1: 0, meanRank: null, bestRank: null, score: 0, models: [], rank1Models: [], srcs: [], cites: [], citeLevel: "none",
    trend: null, badge: "", hot: false,
    kakao: { id: idNum, placeUrl: "https://place.map.kakao.com/" + idNum, phone: kd.phone || "", roadAddress: kd.roadAddress || "", address: kd.address || "", category: kd.category || "", lat: la, lon: lo, distanceM: 0, exact: true },
    source: "kakao", live: true, kakaoRank: 1,
  };
  const kk = place.kakao;
  const canonical = `${SITE.baseUrl}/place/${encodeURIComponent(place.slug)}`;
  const title = `${place.name} — ${cityName} ${place.catShort} · 카카오맵 실시간 검색 | 핀트 (Pint)`;
  const desc = `${place.name}: 카카오맵 실시간 검색으로 찾은 ${cityName} ${place.catShort}. AI 6곳 실측 평가 없음 · 영업·주소·사진은 카카오맵 등록 정보.`;
  const kakaoDir = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${la},${lo}`;
  const naverUrl = `https://map.naver.com/p/search/${encodeURIComponent(place.name + " " + cityName)}`;
  const googleUrl = `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}`;
  const roadviewUrl = `https://map.kakao.com/link/roadview/${la},${lo}`;
  const boot = {
    page: "place", sim: simQuery, weather: null,
    place: { slug: place.slug, name: place.name, city: "live", cityName, hood, lat: la, lon: lo, catShort: place.catShort, hasKakao: true, kakaoId: idNum, roadview: !!kd.roadview, roadviewUrl, placeUrl: kk.placeUrl, source: "kakao", live: true },
    nearby: [], cities: bootCities(snap),
    meta: { edition: m.edition_label, week_start: m.week_start, week_label: m.week_label, prev_week_start: m.prev_week_start, methodology: m.methodology_version },
    placeMeta: { rank: null, total: null },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Place", name: place.name,
    address: kd.roadAddress || kd.address || { "@type": "PostalAddress", addressLocality: cityName },
    geo: { "@type": "GeoCoordinates", latitude: la, longitude: lo }, url: canonical, sameAs: kk.placeUrl,
    ...(kd.phone ? { telephone: kd.phone } : {}),
  };
  const body = `<main class="detail-page" data-slug="${esc(place.slug)}">
  <header class="detail-top">
    <button class="icon-btn" id="detailClose" type="button" aria-label="닫기">${icon("close", "", 22)}</button>
    <div class="detail-crumb"><a href="/map">실시간 검색</a><span>·</span><span>${esc(cityName)}</span></div>
    <button class="icon-btn" id="detailShareTop" type="button" aria-label="공유">${icon("share", "", 20)}</button>
  </header>
  ${fallbackBanner(freshness)}
  <div class="detail-grid">
    <article class="detail-panel">
      <div class="detail-hero">
        <a class="hero-street" href="${esc(roadviewUrl)}" target="_blank" rel="noopener" id="roadviewBtn" data-roadview="">
          <div class="mini-map" id="detailMiniMap" data-lat="${la}" data-lon="${lo}"></div>
          <span class="street-label">${icon("route", "", 16)} 거리보기</span>
        </a>
        <div class="hero-photo" data-thumb-hero="${esc(place.slug)}" data-photo-url="${esc(kd.photo ? photoResize(kd.photo, 800, 600) : "")}">
          <span class="thumb-fallback">${icon(catIcon(place), "", 34)}</span>
          ${kd.photo ? `<img src="${esc(photoResize(kd.photo, 800, 600))}" alt="${esc(place.name)} 대표 사진" loading="eager" decoding="async">` : `<img alt="" hidden>`}
        </div>
      </div>
      <div class="detail-title">
        <div class="title-main">
          <div class="title-row"><h1>${esc(place.name)}</h1><span class="badge badge-live">실시간 검색</span></div>
          <p class="title-sub"><span class="open-pill" id="openState" data-kakao-id="${esc(idNum)}">${kd.open && kd.open.status ? esc(kd.open.status) : "영업 정보 확인 중"}</span><span>${esc(place.catName)}</span><span>${esc(hood || cityName)}</span></p>
        </div>
        <div class="title-actions">
          <button class="round-btn" id="saveBtn" type="button" data-slug="${esc(place.slug)}" aria-pressed="false" aria-label="저장">${icon("star", "", 22)}</button>
          <button class="round-btn round-orange" id="routeBtn" type="button" aria-label="길찾기">${icon("arrowUpRight", "", 22)}</button>
        </div>
      </div>
      <div class="info-cards">
        <section class="info-card eval-card">
          <h2>출처 · 안내</h2>
          <div class="eval-badge-row"><span class="eval-badge">카카오맵 실시간 검색</span></div>
          <p class="eval-line"><strong>카카오맵 실제 장소</strong> · AI 실측 평가 없음</p>
          <p class="eval-trend">핀트의 실시간 검색(/api/explore · /api/nearby)이 카카오맵 장소 검색으로 찾은 곳이에요. GenRank.com의 AI 6곳 실측 평가는 없어서 점수·순위를 지어내지 않습니다.</p>
          <a class="eval-link" href="${esc(kk.placeUrl)}" target="_blank" rel="noopener">카카오맵 원문 보기 ${icon("arrowUpRight", "", 14)}</a>
        </section>
        <section class="info-card menu-card" id="menuCard">
          <h2>메뉴 / 정보</h2>
          ${kakaoInfoHtml(place, kd)}
        </section>
      </div>
      <section class="detail-sec actions" id="directions">
        <h2>길찾기 · 저장</h2>
        <div class="action-row action-row-3">
          <a class="btn btn-primary" href="${esc(kakaoDir)}" target="_blank" rel="noopener">${icon("route", "", 18)} 카카오맵 길찾기</a>
          <a class="btn" href="${esc(naverUrl)}" target="_blank" rel="noopener">네이버지도</a>
          <a class="btn" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps</a>
        </div>
        <div class="action-row action-row-3">
          <button class="btn" id="saveBtn2" type="button" data-slug="${esc(place.slug)}">${icon("star", "", 18)} <span>저장</span></button>
          <button class="btn" id="stampBtn" type="button" data-slug="${esc(place.slug)}">${icon("stamp", "", 18)} <span>다녀옴 스탬프</span></button>
          <button class="btn" id="copyBtn" type="button">${icon("copy", "", 18)} <span>링크 복사</span></button>
        </div>
        <p class="copy-note" id="copyNote" role="status" hidden>링크를 복사했어요.</p>
      </section>
      <footer class="detail-foot">카카오맵 실시간 검색 · AI 실측 없음 · 출처: GenRank.com · ${esc(m.edition_label)}</footer>
    </article>
    <aside class="detail-map-wrap" aria-label="위치 지도"><div id="map" class="map-canvas"></div><div class="map-badge"><span class="mb-dot"></span>카카오맵 실시간</div></aside>
  </div>
  <div class="dir-sheet" id="dirSheet" hidden>
    <div class="overlay-card overlay-card-sm">
      <div class="overlay-head"><strong>길찾기</strong><button class="icon-btn" id="dirSheetClose" type="button" aria-label="닫기">${icon("close", "", 20)}</button></div>
      <a class="sheet-opt" href="${esc(kakaoDir)}" target="_blank" rel="noopener">카카오맵 길찾기 <span>${esc(place.name)}</span></a>
      <a class="sheet-opt" href="${esc(naverUrl)}" target="_blank" rel="noopener">네이버지도 <span>검색으로 열기</span></a>
      <a class="sheet-opt" href="${esc(googleUrl)}" target="_blank" rel="noopener">Google Maps <span>좌표 ${la.toFixed(4)}, ${lo.toFixed(4)}</span></a>
      <button class="sheet-opt" id="copyPlaceLink" type="button">링크 복사 <span>이 장소 페이지 주소</span></button>
    </div>
  </div>
  <div class="toast" id="toast" role="status" hidden></div>
</main>
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical, ogImage: "/og/place.png", jsonLd }), body, boot, bodyClass: "page-place" });
}

// ---------- TRENDS ----------
export function renderTrends({ snap, cities, city, items, theme, weather, freshness, simQuery }) {
  const m = snap.meta;
  const xmas = theme === "christmas";
  const title = xmas ? "크리스마스 명소 TOP 10 — 이번 주 서울 | 핀트 (Pint)" : `지금 급상승 트렌드 — ${city ? city.name : "전국"} | 핀트 (Pint)`;
  const desc = xmas
    ? `AI 6곳이 꼽은 이번 주 서울 크리스마스 명소·문화·카페 TOP 10. 지난주 대비 새로 진입했거나 순위가 오른 곳. 출처: GenRank.com · ${m.edition_label}.`
    : `${city ? city.name : "전국"}에서 지난주(${m.prev_week_start}) 대비 새로 진입(NEW)했거나 순위가 오른(▲) 트렌드 장소. 출처: GenRank.com · ${m.edition_label}.`;
  const canonical = `${SITE.baseUrl}/trends${xmas ? "?theme=christmas" : city ? `?city=${city.slug}` : ""}`;
  const boot = {
    page: "trends", sim: simQuery, weather, city: city ? { slug: city.slug, name: city.name } : null, theme: theme || "",
    cities: bootCities(snap),
    places: items.map((p) => compactPlace(p)),
    meta: { edition: m.edition_label, week_start: m.week_start, methodology: m.methodology_version },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const body = `${simpleTop({ back: "/" })}
${fallbackBanner(freshness)}
<main class="trends-page">
  <section class="trends-head">
    <p class="kicker">${xmas ? "12월 · 이번 주" : "주간 변동"}</p>
    <h1>${xmas ? "크리스마스 명소 TOP 10" : "지금 급상승하는 곳"}</h1>
    <p class="lede">${xmas ? "AI 6곳이 꼽은 서울의 명소·문화·카페 상위 10곳. 오늘 12월 25일에 어울리는 곳부터 정렬했어요." : `GenRank.com이 이번 주(${esc(m.week_start)}) 측정한 결과와 지난주(${esc(m.prev_week_start)})를 비교해 새로 꼽히거나 순위가 오른 곳만 모았어요.`}</p>
    <div class="trends-city-row">
      <a class="chip ${!city && !xmas ? "is-active" : ""}" href="/trends">전국</a>
      ${snap.cities.map((c) => `<a class="chip ${city && city.slug === c.slug && !xmas ? "is-active" : ""}" href="/trends?city=${esc(c.slug)}">${esc(c.name)}</a>`).join("")}
    </div>
  </section>
  <section class="trends-list-sec">
    <div class="trends-summary">${items.length}곳 · 출처: GenRank.com · ${esc(m.edition_label)}</div>
    <div class="trend-cards">${items.map((p, i) => `<a class="trend-card" href="/place/${encodeURIComponent(p.slug)}">
      <span class="trend-num">${i + 1}</span>
      <div class="trend-thumb" data-thumb="${esc(p.slug)}"><span class="thumb-fallback">${icon(catIcon(p), "", 22)}</span><img alt="" loading="lazy" hidden></div>
      <div class="trend-info">
        <strong>${esc(p.name)}</strong>
        <span class="trend-sub">${esc(p.cityName)}${p.hood ? " · " + esc(p.hood) : ""} · ${esc(p.catShort)} · AI 6곳 중 ${p.mentions}곳</span>
        <span class="trend-move">${badgeHtml(p)}<em>${esc(trendSentence(p))}</em></span>
      </div>
    </a>`).join("\n")}</div>
  </section>
  ${brandFoot(snap)}
</main>
${pillTabbar("trend")}
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical, ogImage: "/og/home.png" }), body, boot, bodyClass: "page-trends" });
}

// ---------- SAVED ----------
export function renderSaved({ snap, weather, simQuery }) {
  const m = snap.meta;
  const title = "저장됨 — 저장한 곳과 다녀온 곳 | 핀트 (Pint)";
  const desc = "핀트에서 저장(☆)하거나 다녀옴 스탬프를 찍은 장소를 모아 보는 화면. 기록은 이 기기(localStorage)에만 저장됩니다.";
  const boot = {
    page: "saved", sim: simQuery, weather,
    cities: bootCities(snap),
    meta: { edition: m.edition_label, week_start: m.week_start, methodology: m.methodology_version },
    kakaoKey: KAKAO_JS_KEY, kakaoOk: KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl,
  };
  const body = `${simpleTop({ back: "/" })}
${fallbackBanner(simQuery ? { stale: true, message: "GenRank API 오류로 스냅샷 데이터를 표시 중이에요." } : null)}
<main class="saved-page">
  <section class="saved-head">
    <p class="kicker">내 기록</p>
    <h1>저장됨</h1>
    <p class="lede">마음에 든 장소의 ☆를 누르면 여기에 모여요. 다녀온 곳에는 스탬프를 찍어 둘 수 있어요. 기록은 서버로 보내지 않고 이 브라우저에만 저장됩니다.</p>
    <div class="saved-tabs" role="tablist">
      <button class="tab is-active" type="button" data-saved-tab="saved" role="tab" aria-selected="true">저장한 곳 <span id="savedCount">0</span></button>
      <button class="tab" type="button" data-saved-tab="visited" role="tab" aria-selected="false">다녀온 곳 <span id="visitedCount">0</span></button>
    </div>
  </section>
  <section class="saved-body" id="savedBody">
    <div class="empty-state" id="savedEmpty">
      <div class="empty-art">${icon("bookmark", "", 30)}</div>
      <strong>아직 저장한 곳이 없어요</strong>
      <p>지도나 탐색에서 마음에 드는 장소의 ☆를 눌러 저장해 두세요.</p>
      <a class="btn btn-primary" href="/">탐색하러 가기</a>
    </div>
    <div class="saved-grid" id="savedGrid"></div>
  </section>
  ${brandFoot(snap)}
</main>
${pillTabbar("saved")}
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical: `${SITE.baseUrl}/saved` }), body, boot, bodyClass: "page-saved" });
}

// ---------- ABOUT ----------
export function renderAbout({ snap }) {
  const m = snap.meta;
  const c = m.counts;
  const title = "소개 — 핀트 (Pint)는 어떻게 작동하나 | AI 6곳이 고른 근처 추천";
  const desc = `핀트(Pint)는 GenRank.com이 매주 실제로 측정한 AI 6곳의 추천과 인용 출처로 지금 뜨는 장소를 지도에서 찾는 서비스입니다. 데이터 출처·캐시·폴백·0원 운영 구조 안내.`;
  const body = `${simpleTop({ back: "/" })}
<main class="about-page">
  <section class="about-head">
    <p class="kicker">소개</p>
    <h1>지금 핀 찍힌<br>트렌드 지도, 핀트</h1>
    <p class="lede">${esc(SITE.description)}</p>
    <div class="about-chips"><span>AI 6곳이 고른 근처 추천</span><span>출처: GenRank.com</span><span>${esc(m.edition_label)}</span><span>방법론 v${esc(m.methodology_version)}</span></div>
  </section>
  <section class="about-sec">
    <h2>어떻게 작동하나요</h2>
    <ol class="about-steps">
      <li><strong>GenRank.com이 매주 측정</strong><p>Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna, Google AI Overviews, Naver AI Tab, Naver AI Briefing — AI 6곳에 “서울 강남 카페 추천해 줘” 같은 지역 질문을 실제로 묻고, 각 응답이 꼽은 장소와 인용한 출처를 기록합니다.</p></li>
      <li><strong>핀트가 합의로 묶기</strong><p>장소마다 몇 곳이 언급했는지(mentions), 1순위로 꼽힌 수(rank1), 평균 순위(meanRank)를 집계해 합의 점수 = 언급 수 × 10 + 1순위 수 × 15 − 평균 순위로 정렬합니다. 공식 순위가 아니라 핀트의 내부 정렬 기준입니다.</p></li>
      <li><strong>지난주와 비교</strong><p>같은 질문의 지난주(${esc(m.prev_week_start)}) 측정값과 이번 주(${esc(m.week_start)})를 비교해 순위가 오르면 <span class="badge badge-up">▲N</span>, 지난주에 없던 곳은 <span class="badge badge-new">NEW</span>로 표시합니다.</p></li>
      <li><strong>지도와 카카오 상세</strong><p>좌표는 검증된 장소 스냅샷을 쓰고, 장소 이름·좌표로 카카오맵 장소를 매칭해 영업시간·전화·도로명 주소·메뉴·평점·로드뷰를 <code>velomaps-api</code> 프록시로 불러옵니다. 매칭·조회에 실패하면 “카카오 상세 정보 미확인”으로 정직하게 표시하고, 영업시간 같은 정보를 지어내지 않습니다.</p></li>
      <li><strong>날씨와 실내 추천</strong><p>Open-Meteo 무료 API로 도시의 현재 기온·날씨·강수확률을 1시간 캐시로 읽어, 비·눈·강추위에는 <strong>실내</strong> 필터를 강조합니다.</p></li>
      <li><strong>지역마다 정직하게 다른 출처</strong><p>GenRank.com 지역 질문이 있는 ${c.genrankCities}개 도시(서울·김포·수원·부산 등)는 AI 6곳 실측 점수·주간 변동을 그대로 보여줍니다. 질문이 아직 없는 지역(속초)은 카카오맵 실제 장소를 <strong>카카오맵 기준 인기 장소</strong>로, 해외 ${c.overseasCities}개 도시는 단어별 점수 없이 위키데이터·한국어 위키백과에 문서가 있는 실제 명소를 보여줍니다. 없는 점수는 지어내지 않습니다.</p></li>
      <li><strong>전국 어디든 실시간 검색</strong><p>도시 스냅샷 밖의 동네·역을 검색하거나 <code>내 위치</code>를 누르면 Worker의 <code>/api/explore</code>·<code>/api/nearby</code>가 카카오맵 장소 검색을 실시간으로 불러 영업시간·사진·주소와 함께 핀을 띄웁니다. 영업시간·전화·메뉴·평점은 카카오맵 등록 정보 그대로이고, 위치는 지도 엔진(국내 카카오맵 SDK → OpenFreeMap, 해외는 OpenFreeMap)으로 표시합니다.</p></li>
    </ol>
  </section>
  <section class="about-sec">
    <h2>데이터·API 경로</h2>
    <div class="about-table-wrap"><table class="about-table">
      <thead><tr><th>용도</th><th>경로</th><th>비고</th></tr></thead>
      <tbody>
        <tr><td>주간 완료 주차 확인</td><td><code>GET /api/v2/runs?language=ko&amp;weeks=2</code></td><td>Worker가 1시간 Cache API로 확인</td></tr>
        <tr><td>질문별 주간 변동</td><td><code>GET /api/v2/questions/{slug}/history?language=ko</code></td><td>빌드 시 ${c.questions}개 질문 수집 → 주간 순위 비교</td></tr>
        <tr><td>AI 응답·엔티티·인용 출처</td><td><code>GET /api/v2/questions/{slug}/results?language=ko</code></td><td>질문 ${c.questions}개 · AI 실측 장소 ${c.genrankPlaces}곳 · 인용 ${c.citations}건</td></tr>
        <tr><td>실시간 동네 검색</td><td><code>GET /api/explore?q=김포 장기동</code></td><td>카카오맵 Local 키워드·주변 카테고리 검색 · 10분 캐시</td></tr>
        <tr><td>내 위치 주변</td><td><code>GET /api/nearby?lat=&amp;lng=</code></td><td>카카오맵 Local 카테고리 검색(맛집·카페·명소·문화) · 10분 캐시</td></tr>
        <tr><td>해외 도시 명소</td><td>Wikidata SPARQL · 한국어 위키백과</td><td>실제 좌표·문서만 사용 · 점수 없음 · 카카오 상세 미지원</td></tr>
        <tr><td>도시 날씨</td><td><code>api.open-meteo.com/v1/forecast</code></td><td>키 없음 · 30분 캐시</td></tr>
        <tr><td>카카오 장소 상세</td><td><code>velomaps-api /place?id={kakaoPlaceId}</code></td><td>place.map.kakao.com panel3 프록시 · 6시간 캐시</td></tr>
        <tr><td>지도</td><td>카카오맵 JavaScript SDK (1순위) → OpenFreeMap 벡터(폴백)</td><td>도메인 미등록 시 자동 폴백</td></tr>
      </tbody>
    </table></div>
  </section>
  <section class="about-sec">
    <h2>안정성·캐시·0원 운영</h2>
    <ul class="about-facts">
      <li><strong>캐시</strong> — GenRank 주차 확인은 엣지에서 1시간, 카카오 장소 상세는 6시간, 날씨는 30분 캐시합니다.</li>
      <li><strong>폴백</strong> — GenRank API가 429·5xx·네트워크 오류를 돌려주면 직전 정상 스냅샷(${esc(m.edition_label)})으로 계속 동작하고 상단에 안내 배너를 띄웁니다. 주소에 <code>?sim=error</code>를 붙이면 같은 배너를 재현할 수 있습니다.</li>
      <li><strong>느린 응답</strong> — 도시·필터를 바꿀 때 목록에 스켈레톤을 먼저 보여 주고, <code>?sim=slow</code>로 지연 상황을 재현할 수 있습니다.</li>
      <li><strong>빈 결과</strong> — 조건에 맞는 장소가 없으면 필터 초기화 버튼이 있는 빈 상태를 보여 줍니다.</li>
      <li><strong>개인 기록</strong> — 저장(☆)과 다녀옴 스탬프는 이 브라우저 localStorage(<code>pint.v1</code>)에만 저장되고 서버로 보내지 않습니다.</li>
      <li><strong>키</strong> — <code>GENRANK_API_KEY</code>는 Cloudflare Worker 시크릿에만 저장하며, 프론트엔드·저장소 어디에도 값을 남기지 않습니다. 카카오는 프론트에 꼭 필요한 JavaScript SDK 공개 키만 씁니다.</li>
    </ul>
  </section>
  <section class="about-sec">
    <h2>포함 범위</h2>
    <div class="about-stats">
      <div><strong>${c.places}</strong><span>전체 장소</span></div>
      <div><strong>${c.cities}</strong><span>도시 (국내 ${c.domesticCities} · 해외 ${c.overseasCities})</span></div>
      <div><strong>${c.questions}</strong><span>측정 질문</span></div>
      <div><strong>${c.genrankPlaces}</strong><span>AI 실측 장소</span></div>
      <div><strong>${c.kakaoPlaces}</strong><span>카카오맵 기준 장소</span></div>
      <div><strong>${c.overseasPlaces}</strong><span>해외 명소(위키 기준)</span></div>
    </div>
  </section>
  <section class="about-sec about-links">
    <h2>함께 보기</h2>
    <div class="about-link-row">
      <a class="btn" href="/">탐색</a><a class="btn" href="/map">지도</a><a class="btn" href="/trends">트렌드</a><a class="btn" href="/city/gimpo">김포</a><a class="btn" href="/city/sokcho">속초</a><a class="btn" href="/city/tokyo">도쿄</a><a class="btn" href="/saved">저장됨</a><a class="btn" href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com ${icon("arrowUpRight", "", 14)}</a>
    </div>
  </section>
  ${brandFoot(snap)}
</main>
${searchOverlayHtml()}`;
  return doc({ meta: headMeta({ title, desc, canonical: `${SITE.baseUrl}/about`, ogImage: "/og/about.png" }), body, boot: { page: "about", cities: bootCities(snap), kakaoKey: KAKAO_JS_KEY, kakaoOk: KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl, meta: { edition: m.edition_label } }, bodyClass: "page-about" });
}

// ---------- 404 ----------
export function render404({ snap }) {
  const body = `${simpleTop({ back: "/" })}
<main class="notfound-page">
  <div class="empty-art">${icon("pin", "", 34)}</div>
  <h1>찾는 페이지가 없어요</h1>
  <p>주소가 바뀌었거나 없는 장소예요. 지도에서 지금 뜨는 곳을 찾아보세요.</p>
  <div class="action-row"><a class="btn btn-primary" href="/">탐색</a><a class="btn" href="/map">지도</a><a class="btn" href="/trends">트렌드</a></div>
</main>`;
  return doc({ meta: headMeta({ title: "페이지를 찾을 수 없어요 | 핀트 (Pint)", desc: "요청한 페이지를 찾을 수 없습니다.", canonical: `${SITE.baseUrl}/404` }), body, boot: { page: "404", cities: bootCities(snap), kakaoKey: KAKAO_JS_KEY, kakaoOk: KAKAO_OK, ofmStyle: OFM_STYLE_LIGHT, baseUrl: SITE.baseUrl, meta: { edition: snap.meta.edition_label } }, bodyClass: "page-404" });
}

export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.baseUrl}/sitemap.xml\n`;
}

export function renderSitemap(snap) {
  const urls = [
    { loc: `${SITE.baseUrl}/`, pr: "1.0", cf: "daily" },
    { loc: `${SITE.baseUrl}/map`, pr: "0.9", cf: "daily" },
    { loc: `${SITE.baseUrl}/trends`, pr: "0.9", cf: "daily" },
    { loc: `${SITE.baseUrl}/about`, pr: "0.4", cf: "monthly" },
    ...snap.cities.map((c) => ({ loc: `${SITE.baseUrl}/city/${c.slug}`, pr: "0.8", cf: "daily" })),
    ...snap.places.map((p) => ({ loc: `${SITE.baseUrl}/place/${encodeURIComponent(p.slug)}`, pr: "0.6", cf: "weekly" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u.loc.replace(/&/g, "&amp;")}</loc><changefreq>${u.cf}</changefreq><priority>${u.pr}</priority></url>`).join("\n")}\n</urlset>\n`;
}
