/* Pint map engine — Kakao Maps JavaScript SDK first, OpenFreeMap (MapLibre GL) automatic fallback.
   Exposes window.PintMap. No secrets here: only the public Kakao JavaScript SDK key. */
(function () {
  "use strict";
  var cfg = { kakaoKey: "", ofmStyle: "https://tiles.openfreemap.org/styles/positron", kakaoOk: true };
  var engine = null;          // "kakao" | "ofm"
  var sdkPromise = null;
  var mlPromise = null;
  var instances = new WeakMap();

  function loadKakaoSdk(key) {
    if (window.kakao && window.kakao.maps && window.kakao.maps.Map) return Promise.resolve(true);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(function (resolve) {
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(key) + "&autoload=false&libraries=services";
      s.onload = function () {
        if (!window.kakao || !window.kakao.maps || !window.kakao.maps.Map) return finish(false);
        try {
          window.kakao.maps.load(function () { finish(true); });
        } catch (e) { finish(false); }
      };
      s.onerror = function () { finish(false); };
      document.head.appendChild(s);
      setTimeout(function () {
        if (!done) finish(!!(window.kakao && window.kakao.maps && window.kakao.maps.Map));
      }, 2200);
    });
    return sdkPromise;
  }

  function loadMaplibre() {
    if (window.maplibregl && window.maplibregl.Map) return Promise.resolve(true);
    if (mlPromise) return mlPromise;
    mlPromise = new Promise(function (resolve) {
      if (!document.querySelector('link[data-maplibre]')) {
        var l = document.createElement("link");
        l.rel = "stylesheet"; l.href = "/vendor/maplibre/maplibre-gl.css"; l.setAttribute("data-maplibre", "1");
        document.head.appendChild(l);
      }
      var s = document.createElement("script");
      s.src = "/vendor/maplibre/maplibre-gl.js"; s.async = true;
      s.onload = function () { resolve(!!(window.maplibregl && window.maplibregl.Map)); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return mlPromise;
  }

  function detectEngine() {
    if (engine) return Promise.resolve(engine);
    if (cfg.kakaoOk === false) { engine = "ofm"; return Promise.resolve(engine); }
    return loadKakaoSdk(cfg.kakaoKey).then(function (ok) {
      engine = ok ? "kakao" : "ofm";
      return engine;
    });
  }

  var PIN_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6.5-5.4 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10" r="2.3"/></svg>';
  function pinEl(p, idx, opts) {
    var el = document.createElement("button");
    el.type = "button";
    if (p._main) {
      el.className = "pin is-main";
      el.dataset.slug = p.slug;
      el.setAttribute("aria-label", p.name || "위치");
      el.innerHTML = '<span class="pin-num">' + PIN_ICON + "</span>";
      return el;
    }
    el.className = "pin" + (p.hot || p.badge ? " is-hot" : "") + (p.badge === "NEW" ? " is-new" : "");
    el.dataset.slug = p.slug;
    el.setAttribute("aria-label", p.name);
    var num = p._num != null ? String(p._num) : (idx == null ? "" : String(idx + 1));
    el.innerHTML = '<span class="pin-num">' + (opts && opts.icon ? opts.icon : num) + "</span>" + (p.badge ? '<span class="pin-tag">' + p.badge + "</span>" : "");
    return el;
  }
  function simplePin(p) {
    var el = document.createElement("button");
    el.type = "button"; el.className = "pin is-main"; el.setAttribute("aria-label", p.name || "위치");
    el.innerHTML = '<span class="pin-num">' + (window.PINT_ICON_PIN || "") + "</span>";
    return el;
  }
  function userEl() {
    var el = document.createElement("div"); el.className = "pin-me"; el.setAttribute("aria-label", "내 위치");
    return el;
  }
  function attrEl(map) {
    var d = document.createElement("div"); d.className = "ml-attr";
    d.innerHTML = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · © OpenStreetMap';
    map.getContainer().appendChild(d);
  }

  // opts: { places, center:[lat,lon], zoom, kakaoKey, ofmStyle, onSelect, onReady, interactive, engineEl, paddingBottom }
  function init(container, opts) {
    opts = opts || {};
    if (opts.kakaoKey) cfg.kakaoKey = opts.kakaoKey;
    if (opts.ofmStyle) cfg.ofmStyle = opts.ofmStyle;
    if (opts.kakaoOk !== undefined) cfg.kakaoOk = opts.kakaoOk;
    var center = opts.center || [37.5665, 126.978];
    if (opts.forceOfm) { return mountOfm(container, opts, center, "ofm"); }
    return detectEngine().then(function (eng) {
      if (eng === "kakao") {
        try { return mountKakao(container, opts, center, eng); }
        catch (e) { engine = "ofm"; return mountOfm(container, opts, center, "ofm"); }
      }
      return mountOfm(container, opts, center, eng);
    }).catch(function () { return mountOfm(container, opts, center, "ofm"); });
  }

  function mountKakao(container, opts, center, eng) {
    var kakao = window.kakao;
    var lv = opts.level || (opts.zoom ? Math.max(1, Math.min(12, Math.round(19 - opts.zoom))) : 7);
    var map = new kakao.maps.Map(container, { center: new kakao.maps.LatLng(center[0], center[1]), level: lv });
    try { map.setMapTypeId(kakao.maps.MapTypeId.ROADMAP); } catch (e) {}
    if (opts.interactive === false) {
      try { map.setDraggable(false); map.setZoomable(false); } catch (e) {}
    } else {
      kakao.maps.event.addListener(map, "click", function () { if (opts.onSelect) opts.onSelect(null); });
    }
    var inst = { engine: "kakao", map: map, markers: {}, container: container, opts: opts };
    instances.set(container, inst);
    addControlsIfNeeded(inst);
    if (opts.places) setPlaces(container, opts.places, opts);
    if (opts.onReady) opts.onReady(eng);
    return eng;
  }

  function mountOfm(container, opts, center, eng) {
    return loadMaplibre().then(function (ok) {
      if (!ok) { if (opts.onReady) opts.onReady("none"); return "none"; }
      var interactive = opts.interactive !== false;
      var map = new window.maplibregl.Map({
        container: container, style: cfg.ofmStyle, center: [center[1], center[0]], zoom: opts.zoom || 11.2,
        attributionControl: false, interactive: interactive, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      });
      if (interactive) {
        map.on("click", function () { if (opts.onSelect) opts.onSelect(null); });
      }
      attrEl(map);
      var inst = { engine: "ofm", map: map, markers: {}, container: container, opts: opts };
      instances.set(container, inst);
      if (opts.places) setPlaces(container, opts.places, opts);
      if (opts.onReady) opts.onReady(eng);
      return eng;
    });
  }

  function addControlsIfNeeded() {}

  function setPlaces(container, places, opts) {
    var inst = instances.get(container);
    if (!inst) return;
    opts = opts || inst.opts || {};
    Object.keys(inst.markers).forEach(function (k) {
      var m = inst.markers[k];
      if (inst.engine === "kakao") { try { m.overlay.setMap(null); } catch (e) {} }
      else { try { m.remove(); } catch (e) {} }
    });
    inst.markers = {};
    (places || []).forEach(function (p, i) {
      var el = pinEl(p, i, opts);
      el.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        if (opts.onSelect) opts.onSelect(p.slug);
      });
      if (inst.engine === "kakao") {
        var ov = new window.kakao.maps.CustomOverlay({
          position: new window.kakao.maps.LatLng(p.lat, p.lon), content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: 5, clickable: true,
        });
        ov.setMap(inst.map);
        inst.markers[p.slug] = { overlay: ov, el: el, lat: p.lat, lon: p.lon };
      } else {
        var marker = new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([p.lon, p.lat]).addTo(inst.map);
        inst.markers[p.slug] = { marker: marker, el: el, lat: p.lat, lon: p.lon, remove: function () { marker.remove(); } };
      }
    });
    inst.places = places || [];
  }

  function select(container, slug, opts) {
    var inst = instances.get(container);
    if (!inst) return;
    Object.keys(inst.markers).forEach(function (k) {
      inst.markers[k].el.classList.toggle("is-selected", k === slug);
    });
    if (!slug || !inst.markers[slug]) return;
    var m = inst.markers[slug];
    var padY = (opts && opts.offsetY) || 0;
    if (inst.engine === "kakao") {
      var pos = new window.kakao.maps.LatLng(m.lat, m.lon);
      inst.map.panTo(pos);
      if (padY) setTimeout(function () { try { inst.map.panBy(0, padY); } catch (e) {} }, 60);
    } else {
      var o = { center: [m.lon, m.lat], zoom: Math.max(inst.map.getZoom(), 14) };
      if (padY) o.offset = [0, padY];
      try { inst.map.easeTo(o); } catch (e) {}
    }
  }

  function fit(container, places, opts) {
    var inst = instances.get(container);
    if (!inst || !places || !places.length) return;
    opts = opts || {};
    var pad = opts.padding || { top: 60, right: 40, bottom: 60, left: 40 };
    if (places.length === 1) {
      if (inst.engine === "kakao") inst.map.panTo(new window.kakao.maps.LatLng(places[0].lat, places[0].lon));
      else inst.map.easeTo({ center: [places[0].lon, places[0].lat], zoom: 14 });
      return;
    }
    if (inst.engine === "kakao") {
      var b = new window.kakao.maps.LatLngBounds();
      places.forEach(function (p) { b.extend(new window.kakao.maps.LatLng(p.lat, p.lon)); });
      try { inst.map.setBounds(b, pad.top, pad.right, pad.bottom, pad.left); } catch (e) { inst.map.setBounds(b); }
    } else {
      var minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
      places.forEach(function (p) {
        if (p.lat < minLat) minLat = p.lat; if (p.lat > maxLat) maxLat = p.lat;
        if (p.lon < minLon) minLon = p.lon; if (p.lon > maxLon) maxLon = p.lon;
      });
      try { inst.map.fitBounds([[minLon, minLat], [maxLon, maxLat]], { padding: pad, maxZoom: 14, duration: 400 }); } catch (e) {}
    }
  }

  function moveTo(container, lat, lon, zoom) {
    var inst = instances.get(container);
    if (!inst) return;
    if (inst.engine === "kakao") {
      inst.map.setCenter(new window.kakao.maps.LatLng(lat, lon));
      if (zoom) { try { inst.map.setLevel(Math.max(1, Math.min(12, Math.round(19 - zoom)))); } catch (e) {} }
    } else {
      inst.map.easeTo({ center: [lon, lat], zoom: zoom || inst.map.getZoom() });
    }
  }

  function zoomBy(container, delta) {
    var inst = instances.get(container);
    if (!inst) return;
    if (inst.engine === "kakao") {
      inst.map.setLevel(inst.map.getLevel() - delta, { animate: true });
    } else {
      var z = inst.map.getZoom() + delta * 0.75;
      inst.map.easeTo({ zoom: Math.max(3, Math.min(19, z)) });
    }
  }

  function setUser(container, lat, lon) {
    var inst = instances.get(container);
    if (!inst) return;
    if (inst.userMarker) {
      if (inst.engine === "kakao") { try { inst.userMarker.overlay.setMap(null); } catch (e) {} }
      else { try { inst.userMarker.remove(); } catch (e) {} }
    }
    var el = userEl();
    if (inst.engine === "kakao") {
      var ov = new window.kakao.maps.CustomOverlay({ position: new window.kakao.maps.LatLng(lat, lon), content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: 9 });
      ov.setMap(inst.map);
      inst.userMarker = { overlay: ov };
    } else {
      var marker = new window.maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(inst.map);
      inst.userMarker = marker;
    }
  }

  function engineOf(container) {
    var inst = instances.get(container);
    return inst ? inst.engine : null;
  }
  function resize(container) {
    var inst = instances.get(container);
    if (!inst) return;
    try { if (inst.engine === "kakao") inst.map.relayout(); else inst.map.resize(); } catch (e) {}
  }

  window.PintMap = {
    init: init, setPlaces: setPlaces, select: select, fit: fit, moveTo: moveTo, zoomBy: zoomBy,
    setUser: setUser, engineOf: engineOf, resize: resize, detectEngine: detectEngine,
    iconPin: "◉",
  };
})();
