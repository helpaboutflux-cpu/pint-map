/* Pint (핀트) client — map interactions, bottom sheet, search, saved/visited, place detail live Kakao info. */
(function () {
  "use strict";
  var boot = window.__PINT__ || {};
  var page = boot.page || "home";
  var simSlow = boot.sim === "slow";
  var LS_KEY = "pint.v1";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function api(path) {
    var p = fetch(path, { headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
    if (simSlow) return sleep(1600).then(function () { return p; });
    return p;
  }
  function haversine(aLat, aLon, bLat, bLon) {
    var R = 6371, p = function (d) { return d * Math.PI / 180; };
    var dLat = p(bLat - aLat), dLon = p(bLon - aLon);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(p(aLat)) * Math.cos(p(bLat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
  }

  // ---------- icons (subset for client-rendered cards) ----------
  var IP = {
    coffee: '<path d="M5 8.5h11v5.2a4.8 4.8 0 0 1-4.8 4.8h-1.4A4.8 4.8 0 0 1 5 13.7V8.5Z"/><path d="M16 10h1.6a2.4 2.4 0 0 1 0 4.8H16"/><path d="M8 5.5c0 1 .8 1.2.8 2.2M11.5 5.5c0 1 .8 1.2.8 2.2"/>',
    dining: '<path d="M7 3.5v7.5a2 2 0 0 0 4 0V3.5"/><path d="M9 11v9.5"/><path d="M16.5 3.5c-1.4 1.4-2 3.2-2 5.2 0 1.4.7 2.3 2 2.6v9.2"/>',
    landmark: '<path d="M4 9.5 12 5l8 4.5"/><path d="M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7"/><path d="M3.5 19.5h17"/>',
    tree: '<path d="M12 3.5 7.5 9.5h2.3L6.5 14.5h3L6 19.5h12l-3.5-5h3l-3.3-5h2.3L12 3.5Z"/>',
    tent: '<path d="M12 4.5 3.5 19.5h17L12 4.5Z"/><path d="M12 12.5 8.5 19.5h7L12 12.5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6"/>',
    cloud: '<path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/>',
    rain: '<path d="M7.5 15.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/><path d="M8.5 18.5l-.8 2.2M12.5 18.5l-.8 2.2M16.5 18.5l-.8 2.2"/>',
    snow: '<path d="M7.5 15.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/><path d="M8.5 19h.01M12 20.5h.01M15.5 19h.01"/>',
    pin: '<path d="M12 21s6.5-5.4 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10" r="2.3"/>',
    chevronRight: '<path d="M9 5.5 15.5 12 9 18.5"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    star: '<path d="M12 3.8 14.5 9l5.7.7-4.2 4 1.1 5.6L12 16.6 6.9 19.3 8 13.7 3.8 9.7 9.5 9 12 3.8Z"/>',
    starFill: '<path d="M12 3.8 14.5 9l5.7.7-4.2 4 1.1 5.6L12 16.6 6.9 19.3 8 13.7 3.8 9.7 9.5 9 12 3.8Z" fill="currentColor"/>',
    check: '<path d="M5 12.5 9.8 17 19 7.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.3V12l3.1 1.9"/>',
    phone: '<path d="M6.5 4.5h3l1.4 3.6-1.9 1.6a11.5 11.5 0 0 0 5.3 5.3l1.6-1.9 3.6 1.4v3c0 .8-.7 1.5-1.5 1.4C10.4 19.2 4.8 13.6 4.1 6c-.1-.8.6-1.5 1.4-1.5h1Z"/>',
    sliders: '<path d="M4.5 7.5h9M17 7.5h2.5M4.5 16.5h2.5M10.5 16.5h9"/><circle cx="15.2" cy="7.5" r="2"/><circle cx="8.8" cy="16.5" r="2"/>',
    route: '<path d="M5 18.5c0-3 2-3.5 4-4.5s4-1.5 4-4.5-2-3.5-4-3.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8.5 7H17v8.5"/>',
    refresh: '<path d="M19 8.5A7.5 7.5 0 0 0 5.5 7L4 9"/><path d="M4 4.5V9h4.5"/><path d="M5 15.5A7.5 7.5 0 0 0 18.5 17l1.5-2"/><path d="M20 19.5V15h-4.5"/>',
    locate: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.6"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2.2 5-4.8 2 2.2-5 4.8-2Z"/>',
    bookmark: '<path d="M7 4.5h10v15l-5-3.4-5 3.4v-15Z"/>',
    trend: '<path d="M4 16.5l5-5 3.5 3.5L20 7"/><path d="M15 7h5v5"/>',
  };
  function ico(name, size, cls) {
    size = size || 20;
    return '<svg class="ico ' + (cls || "") + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IP[name] || IP.pin) + "</svg>";
  }
  function catIcon(p) {
    var map = { cafe: "coffee", study: "coffee", dining: "dining", attractions: "landmark", cultural: "landmark", parks: "tree", beaches: "sun", camp: "tent" };
    return map[p.catGroup] || "pin";
  }
  function badgeHtml(p) {
    if (!p.badge) return "";
    return '<span class="badge ' + (p.badge === "NEW" ? "badge-new" : "badge-up") + '">' + esc(p.badge) + "</span>";
  }
  function srcOf(p) { return (p && p.source) || "genrank"; }
  function isLive(p) { return srcOf(p) === "kakao" && !!p.live; }
  function srcBadge(p) {
    var src = srcOf(p);
    if (src === "overseas") return '<span class="badge badge-overseas">해외 · 위키</span>';
    if (src === "kakao" && p.live) return '<span class="badge badge-live">실시간</span>';
    if (src === "kakao") return '<span class="badge badge-kakao">카카오맵</span>';
    return "";
  }
  function placeHref(p) {
    return "/place/" + encodeURIComponent(p.slug) + (isLive(p) && p.lat != null ? "?lat=" + p.lat + "&lon=" + p.lon : "");
  }
  function placeSub(p) {
    var src = srcOf(p);
    if (src === "overseas") return "위키 문서 " + (p.sitelinks || 0) + "개 언어";
    if (src === "kakao") return isLive(p) ? "카카오맵 실시간" : "카카오맵 기준";
    return "AI 6곳 중 " + p.mentions + "곳";
  }

  // ---------- localStorage (saved / visited) ----------
  function lsGet() { try { var o = JSON.parse(localStorage.getItem(LS_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function lsSet(o) { try { localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) {} }
  function savedList() { var a = lsGet().saved; return Array.isArray(a) ? a : []; }
  function visitedList() { var a = lsGet().visited; return Array.isArray(a) ? a : []; }
  function toggleIn(key, slug) {
    var o = lsGet(); var arr = Array.isArray(o[key]) ? o[key].slice() : [];
    var i = arr.indexOf(slug);
    if (i >= 0) { arr.splice(i, 1); } else { arr.unshift(slug); }
    o[key] = arr; lsSet(o);
    return i < 0;
  }

  // ---------- toast ----------
  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    if (!t) {
      t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t);
    }
    t.textContent = msg; t.hidden = false; t.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-show"); setTimeout(function () { t.hidden = true; }, 220); }, 2400);
  }

  // ---------- Kakao card hydration (photo thumb + open status) ----------
  var cardCache = {};
  var pending = {};
  var flushTimer = null;
  var io = null;
  function statusOf(open) {
    if (!open) return { label: "영업 정보 미확인", cls: "is-unknown" };
    var code = open.code || "", label = open.status || "";
    if (code === "OPEN") return { label: "영업중", cls: "is-open" };
    if (code === "BREAK_TIME" || code === "BREAK_TIME_SOON") return { label: "브레이크타임", cls: "is-break" };
    if (code === "DAY_OFF") return { label: "오늘 휴무", cls: "is-closed" };
    if (code === "CLOSED") return { label: "영업전", cls: "is-closed" };
    if (label.indexOf("영업 중") >= 0 || label.indexOf("운영 중") >= 0) return { label: "영업중", cls: "is-open" };
    if (label.indexOf("종료") >= 0 || label.indexOf("영업전") >= 0) return { label: "영업전", cls: "is-closed" };
    return { label: label || "영업 정보 미확인", cls: "is-unknown" };
  }
  function applyCard(slug, card) {
    var sel = window.CSS && CSS.escape ? CSS.escape(slug) : slug.replace(/["\\]/g, "\\$&");
    $$('[data-status="' + sel + '"]').forEach(function (el) {
      var st = card && card.ok ? statusOf(card.open) : { label: "영업 정보 미확인", cls: "is-unknown" };
      el.textContent = st.label;
      el.classList.remove("is-open", "is-closed", "is-break", "is-unknown");
      el.classList.add(st.cls);
    });
    if (card && card.ok && card.photoThumb) {
      $$('[data-thumb="' + sel + '"]').forEach(function (box) {
        var img = box.querySelector("img"); if (!img) return;
        if (img.getAttribute("src") === card.photoThumb) return;
        img.loading = "eager";
        img.onload = function () { img.hidden = false; img.style.opacity = ""; box.classList.add("has-img"); };
        img.onerror = function () { img.hidden = true; img.style.opacity = ""; };
        img.style.opacity = "0"; img.hidden = false;
        img.src = card.photoThumb;
      });
    }
    if (card && card.ok && (card.photoHero || card.photoThumb)) {
      $$('[data-thumb-hero="' + sel + '"]').forEach(function (box) {
        var img = box.querySelector("img"); if (!img || img.getAttribute("src")) return;
        img.loading = "eager";
        img.onload = function () { img.hidden = false; img.style.opacity = ""; box.classList.add("has-img"); };
        img.style.opacity = "0"; img.hidden = false;
        img.src = card.photoHero || card.photoThumb;
      });
    }
  }
  function flushCards() {
    var slugs = Object.keys(pending).filter(function (s) { return cardCache[s] === undefined; }).slice(0, 12);
    if (!slugs.length) return;
    slugs.forEach(function (s) { cardCache[s] = "loading"; delete pending[s]; });
    api("/api/cards?slugs=" + slugs.map(encodeURIComponent).join(",")).then(function (d) {
      (d.cards || []).forEach(function (c) { cardCache[c.slug] = c; applyCard(c.slug, c); });
    }).catch(function () { slugs.forEach(function (s) { delete cardCache[s]; }); });
    if (Object.keys(pending).length) setTimeout(flushCards, 120);
  }
  function observeThumbs(root) {
    var els = $$("[data-thumb],[data-status],[data-thumb-hero]", root || document);
    els.forEach(function (el) {
      var slug = el.getAttribute("data-thumb") || el.getAttribute("data-status") || el.getAttribute("data-thumb-hero");
      if (!slug) return;
      if (cardCache[slug] && cardCache[slug] !== "loading") { applyCard(slug, cardCache[slug]); if (el.getAttribute("data-thumb-hero") && cardCache[slug].ok) return; }
      if (!io) {
        io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var s = en.target.getAttribute("data-thumb") || en.target.getAttribute("data-status") || en.target.getAttribute("data-thumb-hero");
            if (s && cardCache[s] === undefined && !pending[s]) pending[s] = 1;
            io.unobserve(en.target);
          });
          clearTimeout(flushTimer); flushTimer = setTimeout(flushCards, 80);
        }, { rootMargin: "160px 0px" });
      }
      if (!el.__pintObs) { el.__pintObs = true; io.observe(el); }
    });
  }

  // ---------- shared templates ----------
  function grQ(p) { return p && p.q ? "https://www.genrank.com/ko-kr/q/" + encodeURIComponent(p.q) : ""; }
  function rankRow(p, i, origin) {
    var dist = "";
    if (origin) dist = '<span class="rank-dist">' + (p.distanceKm != null ? p.distanceKm : Math.round(haversine(origin.lat, origin.lon, p.lat, p.lon) * 10) / 10) + "km</span>";
    var src = srcOf(p), q = src === "genrank" ? grQ(p) : "";
    var extra = src === "genrank" ? '<span class="rank-ai">AI 6곳 중 ' + p.mentions + "곳</span>"
      : src === "overseas" ? '<span class="rank-ai rank-ai-alt">위키 문서 ' + (p.sitelinks || 0) + "개 언어</span>"
      : '<span class="rank-ai rank-ai-alt">' + (isLive(p) ? "카카오맵 실시간" : "카카오맵 기준") + "</span>";
    var statusPill = src === "overseas" ? '<span class="status-pill is-unknown">카카오 상세 미지원</span>' : '<span class="status-pill" data-status="' + esc(p.slug) + '">정보 확인 중</span>';
    var srcLink = q ? '<a class="rank-src" href="' + esc(q) + '" target="_blank" rel="noopener" aria-label="GenRank.com 원문 질문" title="GenRank.com 원문 질문">' + ico("arrowUpRight", 13) + "</a>"
      : (src === "overseas" && p.wikipediaUrl ? '<a class="rank-src" href="' + esc(p.wikipediaUrl) + '" target="_blank" rel="noopener" aria-label="위키백과 원문" title="위키백과 원문">' + ico("arrowUpRight", 13) + "</a>" : "");
    return '<li class="rank-row" data-slug="' + esc(p.slug) + '" data-id="' + esc(p.id) + '">' +
      '<button class="rank-main" type="button" data-select="' + esc(p.slug) + '">' +
      '<span class="rank-num">' + (i + 1) + "</span>" +
      '<span class="rank-info"><span class="rank-name-row"><strong class="rank-name">' + esc(p.name) + "</strong>" + badgeHtml(p) + "</span>" +
      '<span class="rank-sub">' + statusPill + '<span class="rank-cat">' + esc(p.catShort) + (p.hood ? " · " + esc(p.hood) : "") + "</span>" + extra + dist + "</span></span></button>" +
      srcLink +
      '<a class="rank-thumb" href="' + esc(placeHref(p)) + '" data-thumb="' + esc(p.slug) + '" aria-label="' + esc(p.name) + ' 사진"><span class="thumb-fallback">' + ico(catIcon(p), 20) + '</span><img alt="" loading="lazy" decoding="async" hidden></a>' +
      "</li>";
  }
  function pcard(p) {
    var q = srcOf(p) === "genrank" ? grQ(p) : "";
    var src = srcOf(p);
    var srcLink = q ? '<a class="pcard-src" href="' + esc(q) + '" target="_blank" rel="noopener" title="GenRank.com 원문 질문">GenRank.com 원문 ' + ico("arrowUpRight", 12) + "</a>"
      : (src === "overseas" && p.wikipediaUrl ? '<a class="pcard-src pcard-src-alt" href="' + esc(p.wikipediaUrl) + '" target="_blank" rel="noopener">위키백과 원문 ' + ico("arrowUpRight", 12) + "</a>"
        : (src === "kakao" ? '<span class="pcard-src pcard-src-alt">' + (isLive(p) ? "카카오맵 실시간 검색" : "카카오맵 기준 인기 장소") + "</span>" : ""));
    return '<div class="pcard" data-slug="' + esc(p.slug) + '"><a class="pcard-main" href="' + esc(placeHref(p)) + '">' +
      '<div class="pcard-thumb" data-thumb="' + esc(p.slug) + '"><span class="thumb-fallback">' + ico(catIcon(p), 26) + '</span><img alt="" loading="lazy" decoding="async" hidden>' + (p.badge ? '<span class="badge ' + (p.badge === "NEW" ? "badge-new" : "badge-up") + ' pcard-badge">' + esc(p.badge) + "</span>" : "") + (src !== "genrank" ? '<span class="pcard-badge-src">' + srcBadge(p) + "</span>" : "") + "</div>" +
      '<div class="pcard-body"><strong class="pcard-name">' + esc(p.name) + '</strong><span class="pcard-meta"><span class="status-pill" data-status="' + esc(p.slug) + '">영업 정보 확인 중</span><span class="pcard-cat">' + esc(p.catShort) + "</span></span></div></a>" +
      srcLink + "</div>";
  }
  function previewHtml(p, origin) {
    var sub = [p.catShort, p.hood || p.cityName, placeSub(p)];
    if (origin) sub.push(Math.round(haversine(origin.lat, origin.lon, p.lat, p.lon) * 10) / 10 + "km");
    return '<div class="preview-main"><strong class="preview-name">' + esc(p.name) + " " + badgeHtml(p) + " " + srcBadge(p) + '</strong><span class="preview-sub">' + esc(sub.join(" · ")) + '</span></div><a class="preview-cta" href="' + esc(placeHref(p)) + '">상세 ' + ico("chevronRight", 16) + '</a><button class="preview-close" type="button" aria-label="닫기">' + ico("close", 16) + "</button>";
  }

  // ---------- MAP APP ----------
  function initMapApp() {
    var app = $("#mapApp"); if (!app) return;
    var mqMobile = window.matchMedia("(max-width:1023px)");
    if (page === "home" && mqMobile.matches) return; // desktop-only block on home; mobile uses the feed
    var mapEl = $("#map"); if (!mapEl) return;
    var state = {
      city: boot.city || { slug: "seoul", name: "서울", center: [37.5665, 126.978] },
      tab: boot.tab || "all", chip: boot.chip || "", sort: boot.sort || "trend", q: "",
      places: boot.places || [], origin: null, radius: null, selected: null, weather: boot.weather || null,
      live: null, nearby: null, liveMeta: null,
    };
    var cities = boot.cities || [];
    var panel = $("#panel"), handle = $("#sheetHandle"), previewCard = $("#previewCard");
    var snapName = "peek", curY = 0, dragging = false;

    function isMobile() { return mqMobile.matches; }
    function mapPad() {
      return isMobile() ? { top: 140, right: 28, bottom: 208, left: 28 } : { top: 100, right: 56, bottom: 70, left: 56 };
    }
    function cityObj(slug) { return cities.filter(function (c) { return c.slug === slug; })[0] || state.city; }
    function cityLabel() {
      if (state.q) {
        var lm = state.liveMeta;
        if (lm && lm.regionLabel) return "‘" + state.q + "’ 실시간 검색 · " + lm.regionLabel;
        return "‘" + state.q + "’ 검색";
      }
      if (state.origin && state.radius) return "내 주변 " + state.radius + "km";
      if (state.origin) return "내 주변 실시간";
      return state.city.name || "서울";
    }
    function isOverseasCity() { return !!(state.city && state.city.overseas); }
    function cityDataSource() { return (state.city && state.city.dataSource) || "genrank"; }
    function sortLabel() {
      if (state.sort === "distance") return "거리순";
      if (isOverseasCity()) return "위키 문서순";
      return cityDataSource() === "genrank" ? "트렌드순" : "카카오 추천순";
    }
    function updateEngineLabel(eng) {
      var el = $("#mapEngine"); if (!el) return;
      el.hidden = false;
      el.classList.toggle("is-fallback", eng !== "kakao");
      el.textContent = eng === "kakao" ? "지도 · 카카오맵" : eng === "ofm" ? (isOverseasCity() ? "지도 · OpenFreeMap (해외 지도)" : "지도 · OpenFreeMap (카카오맵 도메인 등록 전 임시)") : "지도 엔진을 불러오지 못했어요";
    }

    // ---- boot map ----
    var mapReady = false;
    function pinList() {
      var top = state.places.slice(0, 36).map(function (p, i) { var o = Object.assign({}, p); o._num = i + 1; return o; });
      if (state.selected) {
        var idx = state.places.map(function (p) { return p.slug; }).indexOf(state.selected);
        if (idx >= 36) { var o2 = Object.assign({}, state.places[idx]); o2._num = idx + 1; top.push(o2); }
      }
      return top;
    }
    var initOpts = {
      places: pinList(), center: state.city.center || [37.5665, 126.978], zoom: isOverseasCity() ? 12 : 11,
      kakaoKey: boot.kakaoKey, kakaoOk: boot.kakaoOk, ofmStyle: boot.ofmStyle,
      onSelect: function (slug) { selectPlace(slug, { fromMap: true }); },
      onReady: function (eng) { mapReady = true; updateEngineLabel(eng); if (state.places.length) { PintMap.fit(mapEl, state.places.slice(0, 36), { padding: mapPad() }); } if (state.selected) PintMap.select(mapEl, state.selected, {}); },
    };
    if (window.PintMap) PintMap.init(mapEl, initOpts);

    // ---- sheet ----
    function snaps() { var h = panel.offsetHeight; return { peek: Math.max(0, h - 204), mid: Math.round(h * 0.46), full: 0 }; }
    function applySnap(name) {
      snapName = name;
      if (!isMobile()) { panel.style.transform = ""; panel.removeAttribute("data-snap"); if (state.selected) showPreview(); return; }
      var s = snaps(); curY = s[name]; panel.style.transform = "translateY(" + curY + "px)"; panel.setAttribute("data-snap", name);
      if (name === "peek") { if (state.selected) showPreview(); else previewCard.hidden = true; }
      else previewCard.hidden = true;
    }
    function startDrag(e) {
      if (!isMobile()) return;
      dragging = true; panel.classList.add("is-dragging");
      var startY = e.touches ? e.touches[0].clientY : e.clientY; var startT = curY;
      var s = snaps();
      function move(ev) {
        if (!dragging) return;
        var y = ev.touches ? ev.touches[0].clientY : ev.clientY;
        curY = Math.max(0, Math.min(s.peek, startT + (y - startY)));
        panel.style.transform = "translateY(" + curY + "px)";
        if (ev.cancelable) ev.preventDefault();
      }
      function end() {
        if (!dragging) return; dragging = false; panel.classList.remove("is-dragging");
        var d = { full: Math.abs(curY - s.full), mid: Math.abs(curY - s.mid), peek: Math.abs(curY - s.peek) };
        var best = "peek"; if (d.full < d[best]) best = "full"; if (d.mid < d[best]) best = "mid";
        applySnap(best);
        document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", end);
        document.removeEventListener("touchmove", move); document.removeEventListener("touchend", end);
      }
      document.addEventListener("mousemove", move); document.addEventListener("mouseup", end);
      document.addEventListener("touchmove", move, { passive: false }); document.addEventListener("touchend", end);
    }
    if (handle) {
      handle.addEventListener("mousedown", startDrag);
      handle.addEventListener("touchstart", startDrag, { passive: true });
      handle.addEventListener("click", function () { if (isMobile()) applySnap(snapName === "peek" ? "mid" : snapName === "mid" ? "full" : "peek"); });
      handle.addEventListener("keydown", function (e) {
        if (e.key === "ArrowUp") { applySnap(snapName === "full" ? "mid" : "full"); e.preventDefault(); }
        if (e.key === "ArrowDown") { applySnap(snapName === "peek" ? "mid" : "peek"); e.preventDefault(); }
      });
    }
    window.addEventListener("resize", function () { applySnap(snapName); if (mapReady) PintMap.resize(mapEl); });

    // ---- controls render ----
    function tabsForCity() {
      return isOverseasCity()
        ? [{ id: "all", label: "전체" }, { id: "attraction", label: "명소" }]
        : [{ id: "all", label: "전체" }, { id: "dining", label: "맛집" }, { id: "attraction", label: "명소" }, { id: "cafe", label: "카페" }];
    }
    function CHIPS() {
      var base = [{ id: "hot", label: "급상승" }, { id: "indoor", label: "실내" }, { id: "solo", label: "혼밥" }, { id: "date", label: "데이트" }, { id: "saved", label: "저장됨" }];
      return cityDataSource() === "genrank" ? base : base.filter(function (c) { return c.id !== "hot"; });
    }
    function renderControls() {
      var tabs = tabsForCity();
      if (tabs.every(function (t) { return t.id !== state.tab; })) state.tab = "all";
      var tr = $("#tabRow");
      if (tr) tr.innerHTML = tabs.map(function (t) { return '<button class="tab' + (state.tab === t.id ? " is-active" : "") + '" type="button" role="tab" data-tab="' + t.id + '" aria-selected="' + (state.tab === t.id) + '">' + t.label + "</button>"; }).join("");
      var chips = CHIPS();
      if (chips.every(function (c) { return c.id !== state.chip; })) state.chip = "";
      var cr = $("#chipRow");
      if (cr) cr.innerHTML = chips.map(function (c) { return '<button class="chip' + (state.chip === c.id ? " is-active" : "") + '" type="button" data-chip="' + c.id + '">' + c.label + "</button>"; }).join("");
      $$("[data-chip]", app).forEach(function (b) {
        var on = b.getAttribute("data-chip") === state.chip;
        if (b.parentNode && b.parentNode.id === "chipRow") return;
        b.classList.toggle("is-active", on);
        if (b.getAttribute("data-chip") === "indoor" && state.weather && !state.weather.fallback) {
          var hint = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99, 71, 73, 75, 77, 85, 86].indexOf(state.weather.code) >= 0 || state.weather.pop >= 60 || state.weather.temp <= 2;
          b.classList.toggle("is-weather-hint", hint);
        }
      });
      var sb = $("#sortBtn"); if (sb) sb.innerHTML = '<span id="sortLabel">' + sortLabel() + "</span> " + ico("chevronDown", 14);
      var mc = $("#mobileChips"); if (mc) mc.innerHTML = chips.map(function (c) { return '<button class="chip' + (state.chip === c.id ? " is-active" : "") + '" type="button" data-chip="' + c.id + '">' + c.label + "</button>"; }).join("");
      var cb = $("#cityBtn"); if (cb) cb.innerHTML = (state.origin && state.radius ? "내 근처" : esc(state.city.name)) + " " + ico("chevronDown", 16);
      var mb = $(".map-badge", app);
      if (mb) mb.innerHTML = '<span class="mb-dot"></span>' + (isOverseasCity() ? "OpenStreetMap · 위키데이터" : cityDataSource() === "genrank" ? "GenRank.com" : "카카오맵 기준");
    }

    // ---- list ----
    function skeleton(n) {
      var rows = "";
      for (var i = 0; i < n; i++) rows += '<li class="rank-row sk-row" aria-hidden="true"><span class="sk-num"></span><span class="sk-lines"><span class="sk-line sk-w60"></span><span class="sk-line sk-w40"></span></span><span class="sk-thumb"></span></li>';
      return rows;
    }
    function renderList() {
      var list = $("#placeList"); if (!list) return;
      $("#listCount").textContent = cityLabel() + " · " + state.places.length + "곳";
      var empty = $("#emptyState");
      if (!state.places.length) {
        list.innerHTML = ""; list.hidden = true; empty.hidden = false;
        var ed = $("#emptyDesc"); if (ed) ed.textContent = state.chip === "saved" ? "저장(☆)한 장소가 아직 없어요. 마음에 드는 곳의 ☆를 눌러 보세요." : (state.q ? "‘" + state.q + "’에 맞는 장소가 없어요. 동네·역 이름(예: 김포 장기동, 구래역)으로 검색하면 카카오맵 실시간 검색으로 주변 장소를 찾아드려요." : "이 조건에 맞는 장소가 없어요. 필터를 초기화해 보세요.");
        if (isMobile() && snapName === "peek") applySnap("mid");
        return;
      }
      empty.hidden = true; list.hidden = false;
      list.innerHTML = state.places.map(function (p, i) { return rankRow(p, i, state.sort === "distance" ? state.origin : null); }).join("");
      observeThumbs(list);
      syncSelection();
    }
    function updateMap() {
      if (!window.PintMap || !mapReady) return;
      PintMap.setPlaces(mapEl, pinList(), { onSelect: function (slug) { selectPlace(slug, { fromMap: true }); } });
      if (state.selected && state.places.some(function (p) { return p.slug === state.selected; })) { PintMap.select(mapEl, state.selected, {}); }
      else { state.selected = null; previewCard.hidden = true; PintMap.fit(mapEl, state.places.slice(0, 36), { padding: mapPad() }); }
    }
    function syncSelection() {
      $$("#placeList .rank-row").forEach(function (li) { li.classList.toggle("is-selected", li.getAttribute("data-slug") === state.selected); });
    }
    function showPreview() {
      var p = state.places.filter(function (x) { return x.slug === state.selected; })[0]; if (!p) { previewCard.hidden = true; return; }
      previewCard.innerHTML = previewHtml(p, state.sort === "distance" ? state.origin : null);
      previewCard.hidden = false;
      var close = previewCard.querySelector(".preview-close");
      if (close) close.addEventListener("click", function () { selectPlace(null); });
    }
    function selectPlace(slug, opts) {
      var hadExtra = state.selected && state.places.slice(0, 36).every(function (p) { return p.slug !== state.selected; });
      state.selected = slug || null;
      syncSelection();
      if (!slug) { previewCard.hidden = true; if (window.PintMap && mapReady) { PintMap.setPlaces(mapEl, pinList(), { onSelect: function (s) { selectPlace(s, { fromMap: true }); } }); PintMap.select(mapEl, null, {}); } return; }
      var needsPin = state.places.slice(0, 36).every(function (p) { return p.slug !== slug; });
      if (window.PintMap && mapReady && (needsPin || hadExtra)) {
        PintMap.setPlaces(mapEl, pinList(), { onSelect: function (s) { selectPlace(s, { fromMap: true }); } });
      }
      if (window.PintMap && mapReady) PintMap.select(mapEl, slug, {});
      if (isMobile()) { if (snapName !== "peek") applySnap("peek"); showPreview(); }
      else showPreview();
    }

    // ---- data load ----
    var reqSeq = 0;
    function liveByTab(list, tab) {
      if (!tab || tab === "all") return list;
      var g = { dining: ["dining"], cafe: ["cafe", "study"], attraction: ["attractions", "cultural", "parks", "beaches", "camp"] }[tab] || [];
      return list.filter(function (p) { return g.indexOf(p.catGroup) >= 0; });
    }
    function liveByChip(list, chip) {
      if (!chip) return list;
      var tag = { indoor: "실내", solo: "혼밥", date: "데이트" }[chip];
      if (!tag) return [];
      return list.filter(function (p) { return (p.tags || []).indexOf(tag) >= 0; });
    }
    function loadPlaces(opts) {
      opts = opts || {};
      var seq = ++reqSeq;
      if (opts.skeleton !== false) { var list = $("#placeList"); list.hidden = false; $("#emptyState").hidden = true; list.innerHTML = skeleton(6); }
      var params = new URLSearchParams();
      params.set("city", state.city.slug); params.set("tab", state.tab);
      if (state.chip) params.set("chip", state.chip);
      if (state.q) params.set("q", state.q);
      if (state.chip === "saved") params.set("saved", savedList().join(","));
      if (state.sort === "distance" && state.origin) { params.set("sort", "distance"); params.set("near", state.origin.lat + "," + state.origin.lon); }
      var snapReq = api("/api/places?" + params.toString());
      var liveReq = null;
      if (state.q) {
        var ex = new URLSearchParams(); ex.set("q", state.q); ex.set("tab", state.tab);
        if (state.origin) { ex.set("lat", state.origin.lat); ex.set("lng", state.origin.lon); }
        liveReq = api("/api/explore?" + ex.toString()).then(function (d) { state.live = d; state.liveMeta = d; return d; }).catch(function () { state.live = { places: [] }; return state.live; });
      } else {
        state.live = null; state.liveMeta = null;
        if (state.origin) {
          var nk = Math.round(state.origin.lat * 200) / 200 + "," + Math.round(state.origin.lon * 200) / 200;
          if (!state.nearby || state.nearby.key !== nk || state.nearby.tab !== state.tab) {
            var nb = new URLSearchParams(); nb.set("lat", state.origin.lat); nb.set("lng", state.origin.lon); nb.set("tab", state.tab);
            liveReq = api("/api/nearby?" + nb.toString()).then(function (d) { state.nearby = { key: nk, tab: state.tab, places: d.places || [] }; return d; }).catch(function () { state.nearby = { key: nk, tab: state.tab, places: [] }; });
          }
        } else { state.nearby = null; }
      }
      return Promise.all([snapReq, liveReq || Promise.resolve()]).then(function (res) {
        if (seq !== reqSeq) return;
        var d = res[0] || {};
        var places = (d.places || []).slice();
        var live = state.q ? ((state.live && state.live.places) || []) : ((state.nearby && state.nearby.places) || []);
        if (state.q) live = liveByTab(live, state.tab);
        live = liveByChip(live, state.chip);
        var seen = {};
        places.forEach(function (p) { if (p.kakaoId) seen[p.kakaoId] = 1; });
        live = live.filter(function (p) { return !p.kakaoId || !seen[p.kakaoId]; });
        if (state.radius && state.origin) places = places.filter(function (p) { return haversine(state.origin.lat, state.origin.lon, p.lat, p.lon) <= state.radius; });
        if (state.radius && state.origin) live = live.filter(function (p) { return haversine(state.origin.lat, state.origin.lon, p.lat, p.lon) <= state.radius; });
        var merged = places.concat(live);
        if (state.sort === "distance" && state.origin) {
          merged.forEach(function (p) { p._d = haversine(state.origin.lat, state.origin.lon, p.lat, p.lon); });
          merged.sort(function (a, b) { return a._d - b._d; });
          merged.forEach(function (p) { if (p.distanceKm == null) p.distanceKm = Math.round(p._d * 10) / 10; });
        }
        state.places = merged;
        state.liveCount = live.length;
        var lf = $("#listFoot");
        if (lf) {
          var ed = (boot.meta && boot.meta.edition) || "";
          if (state.q) lf.textContent = "실시간 검색: 카카오맵 Local · AI 실측: GenRank.com" + (ed ? " · " + ed : "");
          else if (state.origin) lf.textContent = "내 주변 실시간: 카카오맵 Local · AI 실측: GenRank.com" + (ed ? " · " + ed : "");
          else lf.textContent = (cityDataSource() === "overseas" ? "해외 장소: 위키데이터·위키백과 공개 데이터 · 카카오 상세 미지원 · 출처: GenRank.com" : cityDataSource() === "genrank" ? "출처: GenRank.com · " + ed + " · 방법론 v" + ((boot.meta && boot.meta.methodology) || "7.2") : "카카오맵 기준 인기 장소 · AI 실측 없는 지역 · 출처: GenRank.com") + (ed && cityDataSource() !== "genrank" ? " · " + ed : "");
        }
        renderList(); updateMap();
      }).catch(function () {
        if (seq !== reqSeq) return;
        var list = $("#placeList"); list.innerHTML = '<li class="list-error">불러오지 못했어요. 잠시 후 다시 시도해 주세요. <button class="btn btn-sm" type="button" id="retryLoad">다시 시도</button></li>';
        var rb = $("#retryLoad"); if (rb) rb.addEventListener("click", function () { loadPlaces(); });
      });
    }

    // ---- interactions ----
    app.addEventListener("click", function (e) {
      var t = e.target;
      var tabBtn = t.closest("button[data-tab]"); if (tabBtn) { if (state.tab !== tabBtn.getAttribute("data-tab")) { state.tab = tabBtn.getAttribute("data-tab"); renderControls(); loadPlaces(); } return; }
      var chipBtn = t.closest("button[data-chip]"); if (chipBtn) { var c = chipBtn.getAttribute("data-chip"); state.chip = state.chip === c ? "" : c; renderControls(); loadPlaces(); return; }
      var sel = t.closest("[data-select]"); if (sel) { selectPlace(sel.getAttribute("data-select"), {}); return; }
      var cityCell = t.closest(".city-cell"); if (cityCell) { setCity(cityCell.getAttribute("data-city")); closeSheets(); return; }
      var sortOpt = t.closest(".sheet-opt[data-sort]"); if (sortOpt) { applySort(sortOpt.getAttribute("data-sort")); closeSheets(); return; }
    });
    function openSheet(id) { var s = $(id); if (s) s.hidden = false; }
    function closeSheets() { $$(".overlay-sheet", app).forEach(function (s) { s.hidden = true; }); }
    $$(".overlay-sheet", app).forEach(function (s) { s.addEventListener("click", function (e) { if (e.target === s) closeSheets(); }); });
    // region picker: group tabs(서울/경기·인천/지방/해외) + search filter
    var citySheetSearch = $("#citySheetSearch"), cityClear = $("#citySheetClear");
    var activeGroup = (state.city && state.city.group) || "local";
    function applyCityFilter() {
      var cq = ((citySheetSearch && citySheetSearch.value) || "").trim().toLowerCase();
      var cells = $$("#cityGrid .city-cell");
      var shown = 0;
      cells.forEach(function (cell) {
        var g = cell.getAttribute("data-group");
        var hay = cell.getAttribute("data-search") || "";
        var ok = cq ? hay.indexOf(cq) >= 0 : g === activeGroup;
        cell.hidden = !ok; if (ok) shown++;
      });
      var empty = $("#cityEmpty"); if (empty) empty.hidden = shown > 0;
      $$(".city-group-tab").forEach(function (b) { b.classList.toggle("is-active", !cq && b.getAttribute("data-city-group") === activeGroup); });
    }
    if (citySheetSearch) {
      citySheetSearch.addEventListener("input", function () { if (cityClear) cityClear.hidden = !citySheetSearch.value; applyCityFilter(); });
      if (cityClear) cityClear.addEventListener("click", function () { citySheetSearch.value = ""; cityClear.hidden = true; applyCityFilter(); citySheetSearch.focus(); });
    }
    $$(".city-group-tab").forEach(function (b) {
      b.addEventListener("click", function () { activeGroup = b.getAttribute("data-city-group"); if (citySheetSearch) { citySheetSearch.value = ""; if (cityClear) cityClear.hidden = true; } applyCityFilter(); });
    });
    applyCityFilter();
    var cb = $("#cityBtn"); if (cb) cb.addEventListener("click", function () {
      activeGroup = (state.city && state.city.group) || "local";
      if (citySheetSearch) { citySheetSearch.value = ""; if (cityClear) cityClear.hidden = true; }
      applyCityFilter(); openSheet("#citySheet");
    });
    var csc = $("#citySheetClose"); if (csc) csc.addEventListener("click", closeSheets);
    var ssc = $("#sortSheetClose"); if (ssc) ssc.addEventListener("click", closeSheets);
    var sb = $("#sortBtn"); if (sb) sb.addEventListener("click", function () { openSheet("#sortSheet"); });
    var zi = $("#zoomIn"); if (zi) zi.addEventListener("click", function () { if (window.PintMap) PintMap.zoomBy(mapEl, 1); });
    var zo = $("#zoomOut"); if (zo) zo.addEventListener("click", function () { if (window.PintMap) PintMap.zoomBy(mapEl, -1); });

    function applySort(id) {
      if (id === "distance" && !state.origin) { requestLocation(function () { state.sort = "distance"; renderControls(); loadPlaces(); }); return; }
      state.sort = id; renderControls(); loadPlaces();
    }
    function setCity(slug) {
      var c = cityObj(slug); if (!c) return;
      state.city = c; state.origin = null; state.radius = null; state.q = ""; state.selected = null; state.live = null; state.nearby = null; state.liveMeta = null;
      try { var u = new URL(location.href); u.searchParams.set("city", slug); u.searchParams.delete("tab"); u.searchParams.delete("chip"); history.replaceState(null, "", u.pathname + "?" + u.searchParams.toString()); } catch (e) {}
      state.weather = null;
      if (c.overseas && window.PintMap && mapReady && PintMap.engineOf(mapEl) === "kakao") {
        // 해외 도시는 카카오맵 타일(한국 전용) 대신 OpenFreeMap으로 다시 그립니다.
        mapReady = false;
        PintMap.init(mapEl, Object.assign({}, initOpts, { forceOfm: true, places: pinList(), center: c.center, zoom: 12, onReady: function (eng) { mapReady = true; updateEngineLabel(eng); if (state.places.length) PintMap.fit(mapEl, state.places.slice(0, 36), { padding: mapPad() }); } }));
      } else if (window.PintMap && mapReady) {
        PintMap.moveTo(mapEl, c.center[0], c.center[1], c.overseas ? 12 : 11); updateEngineLabel(PintMap.engineOf(mapEl) || "ofm");
      }
      renderControls(); loadPlaces();
      api("/api/weather?city=" + encodeURIComponent(slug)).then(function (d) { if (d && d.weather) { state.weather = d.weather; updateWeatherChip(); renderControls(); } }).catch(function () {});
    }
    function requestLocation(then) {
      if (!navigator.geolocation) { toast("이 브라우저에서는 위치를 쓸 수 없어요."); if (then) then(null); return; }
      var btn = $("#locateBtn"); if (btn) btn.classList.add("is-loading");
      navigator.geolocation.getCurrentPosition(function (pos) {
        if (btn) btn.classList.remove("is-loading");
        state.origin = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        if (window.PintMap && mapReady) PintMap.setUser(mapEl, state.origin.lat, state.origin.lon);
        if (then) then(state.origin); else cycleRadius();
      }, function () {
        if (btn) btn.classList.remove("is-loading");
        toast("위치 권한이 없어 도시 기준으로 보여드려요.");
        if (then) then(null);
      }, { timeout: 8000, maximumAge: 60000 });
    }
    function nearestCity(origin) {
      var best = cities[0], bd = 99999;
      cities.forEach(function (c) { if (!c.center) return; var d = haversine(origin.lat, origin.lon, c.center[0], c.center[1]); if (d < bd) { bd = d; best = c; } });
      return { city: best, km: bd };
    }
    function cycleRadius() {
      if (!state.origin) return;
      if (!state.radius) state.radius = 1; else if (state.radius === 1) state.radius = 3; else state.radius = null;
      if (state.radius) state.sort = "distance";
      var btn = $("#locateBtn");
      if (btn) { btn.classList.toggle("is-active", !!state.radius); btn.setAttribute("data-radius", state.radius ? state.radius + "km" : "전체"); }
      if (window.PintMap && mapReady) {
        PintMap.moveTo(mapEl, state.origin.lat, state.origin.lon, state.radius === 3 ? 11 : state.radius === 1 ? 13 : 11);
      }
      renderControls(); loadPlaces();
      toast(state.radius ? "내 위치 반경 " + state.radius + "km · 실시간 주변 검색" : "내 위치 주변 실시간 검색");
    }
    var locateBtn = $("#locateBtn");
    if (locateBtn) locateBtn.addEventListener("click", function () {
      if (state.origin) { cycleRadius(); return; }
      requestLocation(function (origin) {
        if (!origin) return;
        var near = nearestCity(origin);
        var curKm = state.city && state.city.center ? haversine(origin.lat, origin.lon, state.city.center[0], state.city.center[1]) : 0;
        if (near.city && curKm > 25 && near.city.slug !== state.city.slug) {
          setCity(near.city.slug);
          if (window.PintMap && mapReady) { PintMap.setUser(mapEl, origin.lat, origin.lon); }
          state.origin = origin; state.radius = 1; state.sort = "distance";
          renderControls(); loadPlaces();
          toast(near.city.name + " 기준 · 내 위치 반경 1km 실시간 검색");
        } else {
          cycleRadius();
        }
      });
    });
    var nearBtn = $("#nearMeBtn"); if (nearBtn) nearBtn.addEventListener("click", function () {
      requestLocation(function (origin) {
        if (!origin) return;
        var best = nearestCity(origin).city;
        closeSheets(); setCity(best.slug);
        state.origin = origin; state.sort = "distance"; state.radius = null;
        if (window.PintMap && mapReady) { PintMap.setUser(mapEl, origin.lat, origin.lon); }
        renderControls(); loadPlaces();
        toast(best.name + " · 내 위치 주변 실시간 검색");
      });
    });

    // search input — snapshot filter + real-time Kakao Local explore (merged in loadPlaces)
    var si = $("#mapSearchInput");
    if (si) {
      var st = null;
      si.addEventListener("input", function () {
        $("#mapSearchClear").hidden = !si.value;
        clearTimeout(st); st = setTimeout(function () { state.q = si.value.trim(); loadPlaces({ skeleton: false }); }, 260);
      });
      si.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (typeof window.__openSearchOverlay === "function") window.__openSearchOverlay(si.value.trim()); } });
      var sc = $("#mapSearchClear"); if (sc) sc.addEventListener("click", function () { si.value = ""; sc.hidden = true; state.q = ""; state.live = null; state.liveMeta = null; loadPlaces({ skeleton: false }); si.focus(); });
    }
    function updateWeatherChip() {
      var el = $("#weatherChipMap"); if (!el || !state.weather) return;
      var w = state.weather; var hint = !w.fallback && (w.temp <= 2 || w.pop >= 60 || [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99,71,73,75,77,85,86].indexOf(w.code) >= 0);
      el.classList.toggle("is-indoor-hint", hint);
      el.innerHTML = ico(w.fallback ? "cloud" : (w.icon || "cloud"), 16) + '<span class="wc-temp">' + esc(w.fallback || w.temp == null ? "날씨 기본 안내값" : w.temp + "° " + w.label) + "</span>" + (hint ? '<span class="wc-hint">실내 추천</span>' : "");
    }
    var wc = $("#weatherChipMap");
    if (wc) wc.addEventListener("click", function () {
      var w = state.weather; if (!w) return;
      if (w.fallback || w.temp == null) { toast("지금은 날씨 정보를 불러오지 못했어요 (기본 안내값)."); return; }
      toast(state.city.name + " " + w.temp + "° " + w.label + " · 체감 " + w.feels + "° · 최고 " + w.tmax + "° 최저 " + w.tmin + "° · 강수 " + w.pop + "% (Open-Meteo)");
    });

    // empty reset
    var er = $("#emptyReset"); if (er) er.addEventListener("click", function (e) {
      state.tab = "all"; state.chip = ""; state.q = ""; state.live = null; state.liveMeta = null; if (si) { si.value = ""; $("#mapSearchClear").hidden = true; }
      renderControls(); loadPlaces();
    });

    renderControls();
    if (isMobile()) applySnap("peek");
    observeThumbs(app);
  }

  // ---------- SEARCH OVERLAY ----------
  function initSearchOverlay() {
    var ov = $("#searchOverlay"); if (!ov) return;
    var input = $("#searchOverlayInput"), body = $("#searchOverlayBody"), closeBtn = $("#searchOverlayClose");
    var timer = null, seq = 0;
    var HINT = '<p class="search-hint">서울·김포·부산·제주 등 전국 28개 도시와 도쿄·파리 같은 해외 도시의 장소를 찾아볼 수 있어요. 동네·역 이름(김포 장기동, 구래역)을 입력하면 카카오맵 실시간 검색으로 주변 장소도 함께 보여드려요.</p>';
    function open(q) {
      ov.hidden = false; document.body.classList.add("no-scroll");
      input.value = q || "";
      setTimeout(function () { input.focus(); }, 30);
      if (q) doSearch(); else body.innerHTML = HINT;
    }
    function close() { ov.hidden = true; document.body.classList.remove("no-scroll"); }
    window.__openSearchOverlay = open;
    function liveItem(p) {
      var href = placeHref(p);
      var meta = [p.cityName, p.hood || p.catShort, p.categoryName || "카카오맵 실시간 검색"].filter(Boolean).join(" · ");
      return '<a class="sr-item" href="' + esc(href) + '"><span class="sr-thumb" data-thumb="' + esc(p.slug) + '"><span class="thumb-fallback">' + ico(catIcon(p), 20) + '</span><img alt="" hidden></span>' +
        '<span class="sr-info"><strong>' + esc(p.name) + ' <span class="badge badge-live">실시간</span></strong><span>' + esc(meta) + (p.distanceKm != null ? " · " + p.distanceKm + "km" : "") + "</span></span></a>";
    }
    function doSearch() {
      var q = input.value.trim();
      if (!q) { body.innerHTML = HINT; return; }
      var my = ++seq;
      body.innerHTML = '<div class="sr-loading"><span class="spinner"></span>찾는 중…</div>';
      var a = api("/api/search?q=" + encodeURIComponent(q)).catch(function () { return { places: [] }; });
      var b = api("/api/explore?q=" + encodeURIComponent(q)).catch(function () { return { places: [] }; });
      Promise.all([a, b]).then(function (res) {
        if (my !== seq || input.value.trim() !== q) return;
        var snap = (res[0] && res[0].places) || [];
        var live = (res[1] && res[1].places) || [];
        var seen = {}; snap.forEach(function (p) { if (p.kakaoId) seen[p.kakaoId] = 1; });
        live = live.filter(function (p) { return !p.kakaoId || !seen[p.kakaoId]; });
        var html = "";
        if (snap.length) {
          html += '<div class="sr-group-title">핀트 GenRank 실측 장소 <em>' + snap.length + "곳</em></div>";
          html += snap.map(function (p) {
            return '<a class="sr-item" href="' + esc(placeHref(p)) + '"><span class="sr-thumb" data-thumb="' + esc(p.slug) + '"><span class="thumb-fallback">' + ico(catIcon(p), 20) + '</span><img alt="" hidden></span>' +
              '<span class="sr-info"><strong>' + esc(p.name) + " " + badgeHtml(p) + " " + srcBadge(p) + "</strong><span>" + esc(p.cityName) + (p.hood ? " · " + esc(p.hood) : "") + " · " + esc(p.catShort) + " · " + esc(placeSub(p)) + "</span></span></a>";
          }).join("");
        }
        if (live.length) {
          var reg = res[1].regionLabel ? " · " + esc(res[1].regionLabel) : "";
          html += '<div class="sr-group-title sr-group-live">카카오맵 실시간 검색 <em>' + live.length + "곳" + reg + "</em></div>";
          html += live.slice(0, 24).map(liveItem).join("");
        }
        if (!html) html = '<div class="sr-empty">‘' + esc(q) + '’에 맞는 곳이 없어요. 동네·역 이름이나 카테고리(카페, 맛집)로 다시 찾아보세요.</div>';
        body.innerHTML = html;
        observeThumbs(body);
      });
    }
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(doSearch, 240); });
    closeBtn.addEventListener("click", close);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !ov.hidden) close(); });
    $$("#searchOpenBtn, #homeSearchBtn").forEach(function (b) { b.addEventListener("click", function () { open(""); }); });
  }

  // ---------- DETAIL PAGE ----------
  function kakaoInfoHtml(kd, bp) {
    var o = kd.open || {};
    var hours = (o.hours || []).slice(0, 4);
    var menus = (kd.menu || []).slice(0, 4);
    var r = kd.rating || {};
    var h = '<div class="kakao-info" id="kakaoInfo" data-kakao-id="' + esc(kd.id) + '"><dl class="k-info">';
    if (o.status || o.detail) h += '<div class="k-row"><dt>' + ico("clock", 16) + ' 영업</dt><dd><strong>' + esc(o.status || "정보 없음") + (o.detail ? " · " + esc(o.detail) : "") + "</strong></dd></div>";
    if (kd.roadAddress) h += '<div class="k-row"><dt>' + ico("pin", 16) + ' 주소</dt><dd>' + esc(kd.roadAddress) + (kd.zoneNo ? ' <span class="k-zone">(' + esc(kd.zoneNo) + ")</span>" : "") + "</dd></div>";
    if (kd.phone) h += '<div class="k-row"><dt>' + ico("phone", 16) + ' 전화</dt><dd><a href="tel:' + esc(String(kd.phone).replace(/[^0-9+]/g, "")) + '">' + esc(kd.phone) + "</a></dd></div>";
    if (kd.categoryPath) h += '<div class="k-row"><dt>' + ico("sliders", 16) + ' 분류</dt><dd>' + esc(kd.categoryPath) + "</dd></div>";
    if (r.score > 0) h += '<div class="k-row"><dt>' + ico("star", 16) + ' 평점</dt><dd>' + Number(r.score).toFixed(1) + ' <span class="k-muted">· 리뷰 ' + r.reviews + "개 (카카오맵)</span></dd></div>";
    if (kd.subway) h += '<div class="k-row"><dt>' + ico("route", 16) + ' 지하철</dt><dd>' + esc(kd.subway.station) + " " + esc(kd.subway.exit) + "번 출구 · 도보 " + kd.subway.minutes + "분</dd></div>";
    h += "</dl>";
    if (hours.length) h += '<ul class="k-hours">' + hours.map(function (x) { return '<li class="' + (x.today ? "is-today" : "") + '"><span>' + esc(x.day) + "</span><span>" + esc(x.time) + "</span></li>"; }).join("") + "</ul>";
    if (menus.length) h += '<div class="k-menu"><h3>대표 메뉴</h3><ul>' + menus.map(function (m) { return '<li><span class="km-name">' + esc(m.name) + '</span><span class="km-price">' + (m.price ? Number(m.price).toLocaleString("ko-KR") + "원" : "") + "</span></li>"; }).join("") + '</ul><p class="k-src">메뉴·가격은 카카오맵 등록 정보 · 바뀔 수 있음</p></div>';
    h += '<div class="k-actions"><a class="btn btn-sm" href="https://place.map.kakao.com/' + esc(kd.id) + '" target="_blank" rel="noopener">카카오맵에서 보기 ' + ico("arrowUpRight", 14) + "</a>";
    if (kd.homepages && kd.homepages[0]) h += '<a class="btn btn-sm" href="' + esc(kd.homepages[0]) + '" target="_blank" rel="noopener">홈페이지 ' + ico("arrowUpRight", 14) + "</a>";
    h += "</div></div>";
    return h;
  }
  function missHtml(k, bp) {
    var url = k && k.placeUrl ? k.placeUrl : "https://map.kakao.com/?q=" + encodeURIComponent(bp.name + " " + bp.cityName);
    return '<div class="kakao-miss" id="kakaoMiss" data-kakao-id="' + esc(k ? k.id : "") + '"><p class="km-title">' + ico("info", 18) + ' 카카오 상세 정보 미확인</p><p>' + (k ? "카카오맵(" + esc(url) + ")에는 연결됐지만 상세 응답을 받지 못했어요. 잠시 후 다시 불러오거나 카카오맵에서 확인해 주세요." : "이 장소의 카카오맵 등록 정보를 이름·좌표로 자동 확인하지 못했어요. 영업시간·전화번호 같은 정보는 넣지 않았습니다.") + '</p><a class="btn btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">' + (k ? "카카오맵에서 보기" : "카카오맵에서 검색하기") + " " + ico("arrowUpRight", 14) + "</a></div>";
  }
  function applyOpenState(open) {
    var el = $("#openState"); if (!el) return;
    var st = statusOf(open);
    el.textContent = (open && (open.status || open.detail)) ? (open.status || "영업 정보") : st.label;
    el.classList.remove("is-open", "is-closed", "is-break", "is-unknown"); el.classList.add(st.cls);
  }
  function initDetail() {
    var pg = $(".detail-page"); if (!pg) return;
    var bp = boot.place || {}; var slug = bp.slug || pg.getAttribute("data-slug");

    // save / stamp / copy
    function paintSave() {
      var on = savedList().indexOf(slug) >= 0;
      $$("#saveBtn,#saveBtn2").forEach(function (b) {
        b.classList.toggle("is-saved", on); b.setAttribute("aria-pressed", on ? "true" : "false");
        if (b.id === "saveBtn") b.innerHTML = ico(on ? "starFill" : "star", 22);
        else b.innerHTML = ico(on ? "starFill" : "star", 18) + "<span>" + (on ? "저장됨" : "저장") + "</span>";
      });
    }
    function paintVisited() {
      var on = visitedList().indexOf(slug) >= 0;
      var b = $("#stampBtn"); if (!b) return;
      b.classList.toggle("is-visited", on);
      b.innerHTML = ico("check", 18) + "<span>" + (on ? "다녀옴 스탬프 찍음" : "다녀옴 스탬프") + "</span>";
    }
    function wireSave(b) { if (!b) return; b.addEventListener("click", function () { var added = toggleIn("saved", slug); paintSave(); toast(added ? "저장했어요. 저장됨 탭에서 다시 볼 수 있어요." : "저장을 해제했어요."); }); }
    wireSave($("#saveBtn")); wireSave($("#saveBtn2"));
    var stampBtn = $("#stampBtn"); if (stampBtn) stampBtn.addEventListener("click", function () { var added = toggleIn("visited", slug); paintVisited(); toast(added ? "다녀옴 스탬프를 찍었어요." : "스탬프를 취소했어요."); });
    paintSave(); paintVisited();

    function copyLink() {
      var done = function () { var n = $("#copyNote"); if (n) { n.hidden = false; setTimeout(function () { n.hidden = true; }, 2600); } toast("링크를 복사했어요."); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done).catch(fallbackCopy);
      else fallbackCopy();
      function fallbackCopy() { try { var ta = document.createElement("textarea"); ta.value = location.href; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); done(); } catch (e) { toast("복사에 실패했어요. 주소창의 링크를 복사해 주세요."); } }
    }
    var cb = $("#copyBtn"); if (cb) cb.addEventListener("click", copyLink);
    var cpl = $("#copyPlaceLink"); if (cpl) cpl.addEventListener("click", function () { copyLink(); closeDir(); });
    var st = $("#detailShareTop"); if (st) st.addEventListener("click", function () { if (navigator.share) { navigator.share({ title: document.title, url: location.href }).catch(function () {}); } else copyLink(); });
    var dc = $("#detailClose"); if (dc) dc.addEventListener("click", function () { if (history.length > 1) history.back(); else location.href = "/"; });
    var rb = $("#routeBtn"), ds = $("#dirSheet");
    function closeDir() { if (ds) ds.hidden = true; }
    if (rb && ds) rb.addEventListener("click", function () { ds.hidden = false; });
    var dsc = $("#dirSheetClose"); if (dsc) dsc.addEventListener("click", closeDir);
    if (ds) ds.addEventListener("click", function (e) { if (e.target === ds) closeDir(); });

    // maps: mini map (hero left) + desktop detail map
    if (window.PintMap) {
      var mini = $("#detailMiniMap");
      if (mini) PintMap.init(mini, {
        center: [Number(mini.getAttribute("data-lat")), Number(mini.getAttribute("data-lon"))], zoom: 15, level: 4,
        places: [{ slug: slug, name: bp.name, lat: Number(mini.getAttribute("data-lat")), lon: Number(mini.getAttribute("data-lon")), _main: true }],
        kakaoKey: boot.kakaoKey, kakaoOk: boot.kakaoOk, ofmStyle: boot.ofmStyle, interactive: false,
      });
      var desk = $("#map");
      if (desk && window.matchMedia("(min-width:1024px)").matches) {
        var pts = [{ slug: slug, name: bp.name, lat: bp.lat, lon: bp.lon, _main: true }].concat(boot.nearby || []);
        PintMap.init(desk, {
          places: pts, center: [bp.lat, bp.lon], zoom: 13, kakaoKey: boot.kakaoKey, kakaoOk: boot.kakaoOk, ofmStyle: boot.ofmStyle,
          onSelect: function (s) { if (s && s !== slug) location.href = "/place/" + encodeURIComponent(s); },
          onReady: function () { PintMap.select(desk, slug, {}); PintMap.moveTo(desk, bp.lat, bp.lon, 14); },
        });
      }
    }

    // nearby + thumbnails
    observeThumbs(document);

    // live Kakao detail if SSR couldn't get it
    if (bp.hasKakao) {
      var menuCard = $("#menuCard");
      var hasInfo = !!(menuCard && menuCard.querySelector("#kakaoInfo"));
      if (!hasInfo) {
        api("/api/place-detail?slug=" + encodeURIComponent(slug)).then(function (d) {
          if (d && d.ok && d.kakao) {
            if (menuCard) menuCard.innerHTML = "<h2>메뉴 / 정보</h2>" + kakaoInfoHtml(d.kakao, bp);
            applyOpenState(d.kakao.open);
            if (d.kakao.open && d.kakao.open.status) {
              var op = $("#openState"); if (op) op.textContent = d.kakao.open.status + (d.kakao.open.detail ? " · " + d.kakao.open.detail : "");
            }
            var box = $("[data-thumb-hero]");
            if (box && d.kakao.photo) {
              var img = box.querySelector("img");
              if (img && !img.getAttribute("src")) { img.onload = function () { img.hidden = false; box.classList.add("has-img"); }; img.src = box.getAttribute("data-photo-url") || d.card.photoHero || d.card.photoThumb; }
            }
          } else if (menuCard && !menuCard.querySelector("#kakaoMiss")) {
            menuCard.innerHTML = "<h2>메뉴 / 정보</h2>" + missHtml(null, bp);
          }
        }).catch(function () {});
      }
    }
  }

  // ---------- SAVED PAGE ----------
  function initSaved() {
    var pg = $(".saved-page"); if (!pg) return;
    var tab = "saved";
    function render() {
      var sc = $("#savedCount"), vc = $("#visitedCount");
      if (sc) sc.textContent = savedList().length; if (vc) vc.textContent = visitedList().length;
      $$("[data-saved-tab]").forEach(function (b) { var on = b.getAttribute("data-saved-tab") === tab; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
      var grid = $("#savedGrid"), empty = $("#savedEmpty");
      var slugs = tab === "saved" ? savedList() : visitedList();
      if (!slugs.length) {
        grid.innerHTML = ""; empty.hidden = false;
        var s = empty.querySelector("strong"); if (s) s.textContent = tab === "saved" ? "아직 저장한 곳이 없어요" : "아직 다녀온 곳이 없어요";
        var p = empty.querySelector("p"); if (p) p.textContent = tab === "saved" ? "지도나 탐색에서 마음에 드는 장소의 ☆를 눌러 저장해 두세요." : "장소 상세에서 ‘다녀옴 스탬프’를 찍으면 여기에 모여요.";
        return;
      }
      empty.hidden = true;
      grid.innerHTML = new Array(Math.min(6, slugs.length) + 1).join('<div class="pcard sk-card"><div class="pcard-thumb sk-thumb"></div><div class="pcard-body"><span class="sk-line sk-w60"></span><span class="sk-line sk-w40"></span></div></div>');
      api("/api/places?slugs=" + slugs.map(encodeURIComponent).join(",")).then(function (d) {
        var by = {}; (d.places || []).forEach(function (p) { by[p.slug] = p; });
        var items = slugs.map(function (s) { return by[s]; }).filter(Boolean);
        if (!items.length) { empty.hidden = false; grid.innerHTML = ""; return; }
        grid.innerHTML = items.map(pcard).join("");
        observeThumbs(grid);
      }).catch(function () { grid.innerHTML = '<div class="sr-empty">불러오지 못했어요. 잠시 후 다시 시도해 주세요.</div>'; });
    }
    $$("[data-saved-tab]").forEach(function (b) { b.addEventListener("click", function () { tab = b.getAttribute("data-saved-tab"); render(); }); });
    render();
  }

  // ---------- WEATHER CHIP (city/saved/trends pages) ----------
  function initWeatherChip() {
    var chips = $$("#weatherChip");
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var w = boot.weather; if (!w) return;
        var city = (boot.city && boot.city.name) || (chip.getAttribute("data-city-weather") || "");
        if (w.fallback || w.temp == null) { toast("지금은 날씨 정보를 불러오지 못했어요 (기본 안내값)."); return; }
        toast(city + " " + w.temp + "° " + w.label + " · 체감 " + w.feels + "° · 최고 " + w.tmax + "° 최저 " + w.tmin + "° · 강수 " + w.pop + "% (Open-Meteo)");
      });
    });
  }

  // ---------- boot ----------
  observeThumbs(document);
  initSearchOverlay();
  if (page === "home" || page === "map") initMapApp();
  if (page === "city") {
    var mapEl = $("#map");
    if (mapEl && window.PintMap && boot.places && boot.city) {
      var cityMap = boot.places.slice(0, 120);
      PintMap.init(mapEl, {
        places: cityMap, center: boot.city.center || [37.5665, 126.978], zoom: boot.city && boot.city.overseas ? 12 : 11,
        kakaoKey: boot.kakaoKey, kakaoOk: boot.kakaoOk, ofmStyle: boot.ofmStyle,
        onSelect: function (slug) { if (slug) location.href = "/place/" + encodeURIComponent(slug); },
        onReady: function () { PintMap.fit(mapEl, cityMap, { padding: { top: 40, right: 30, bottom: 40, left: 30 } }); },
      });
    }
  }
  initDetail();
  initSaved();
  initWeatherChip();

  // crossing mobile/desktop on home changes which block is visible → reload for the other layout
  if (page === "home") {
    var mq = window.matchMedia("(min-width:1024px)");
    var last = mq.matches;
    var onChange = function () { if (mq.matches !== last) location.reload(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }
})();
