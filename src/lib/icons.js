// Crisp line SVG icons for Pint — no emoji anywhere in the UI.
const P = {
  logo: '<circle cx="12" cy="10" r="6.6"/><circle cx="12" cy="10" r="1.7"/><path d="M12 16.6v4.4"/>',
  search: '<circle cx="11" cy="11" r="6.3"/><path d="M16 16l4.2 4.2"/>',
  map: '<path d="M9 4.5 3.5 6.7v12.8L9 17.3l6 2.2 5.5-2.2V4.5L15 6.7 9 4.5Z"/><path d="M9 4.5v12.8M15 6.7v12.8"/>',
  bookmark: '<path d="M6.5 4.5h11v15L12 15.8l-5.5 3.7v-15Z"/>',
  bookmarkFill: '<path d="M6.5 4.5h11v15L12 15.8l-5.5 3.7v-15Z" fill="currentColor"/>',
  stamp: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3 10.8 15l5.2-6"/>',
  trend: '<path d="M4 16.5 9.5 11l3.5 3.5L20 7.5"/><path d="M14.5 7.5H20V13"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.8 13.4 13.4 8.8 15.2 10.6 10.6 15.2 8.8Z"/>',
  close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
  chevronRight: '<path d="M9 5.5 15.5 12 9 18.5"/>',
  chevronDown: '<path d="M6 9.5 12 15.5 18 9.5"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M8.5 7H17v8.5"/>',
  arrowLeft: '<path d="M19.5 12h-15"/><path d="M11 5.5 4.5 12 11 18.5"/>',
  star: '<path d="M12 3.8 14.5 9l5.7.7-4.2 4 1.1 5.6L12 16.6 6.9 19.3 8 13.7 3.8 9.7 9.5 9 12 3.8Z"/>',
  starFill: '<path d="M12 3.8 14.5 9l5.7.7-4.2 4 1.1 5.6L12 16.6 6.9 19.3 8 13.7 3.8 9.7 9.5 9 12 3.8Z" fill="currentColor"/>',
  pin: '<path d="M12 21s6.5-5.4 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10" r="2.3"/>',
  locate: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.6"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  phone: '<path d="M6.5 4.5h3l1.4 3.6-1.9 1.6a11.5 11.5 0 0 0 5.3 5.3l1.6-1.9 3.6 1.4v3c0 .8-.7 1.5-1.5 1.4C10.4 19.2 4.8 13.6 4.1 6c-.1-.8.6-1.5 1.4-1.5h1Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.3V12l3.1 1.9"/>',
  share: '<circle cx="6" cy="12" r="2.2"/><circle cx="17.5" cy="5.5" r="2.2"/><circle cx="17.5" cy="18.5" r="2.2"/><path d="M8 11l7.4-4.4M8 13l7.4 4.4"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M5 12.5 9.8 17 19 7.5"/>',
  refresh: '<path d="M19 8.5A7.5 7.5 0 0 0 5.5 7L4 9"/><path d="M4 4.5V9h4.5"/><path d="M5 15.5A7.5 7.5 0 0 0 18.5 17l1.5-2"/><path d="M20 19.5V15h-4.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6"/>',
  cloud: '<path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/>',
  rain: '<path d="M7.5 15.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/><path d="M8.5 18.5l-.8 2.2M12.5 18.5l-.8 2.2M16.5 18.5l-.8 2.2"/>',
  snow: '<path d="M7.5 15.5h9.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/><path d="M8.5 19h.01M12 20.5h.01M15.5 19h.01"/>',
  coffee: '<path d="M5 8.5h11v5.2a4.8 4.8 0 0 1-4.8 4.8h-1.4A4.8 4.8 0 0 1 5 13.7V8.5Z"/><path d="M16 10h1.6a2.4 2.4 0 0 1 0 4.8H16"/><path d="M8 5.5c0 1 .8 1.2.8 2.2M11.5 5.5c0 1 .8 1.2.8 2.2"/>',
  dining: '<path d="M7 3.5v7.5a2 2 0 0 0 4 0V3.5"/><path d="M9 11v9.5"/><path d="M16.5 3.5c-1.4 1.4-2 3.2-2 5.2 0 1.4.7 2.3 2 2.6v9.2"/>',
  landmark: '<path d="M4 9.5 12 5l8 4.5"/><path d="M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7"/><path d="M3.5 19.5h17"/>',
  tent: '<path d="M12 4.5 3.5 19.5h17L12 4.5Z"/><path d="M12 12.5 8.5 19.5h7L12 12.5Z"/>',
  tree: '<path d="M12 3.5 7.5 9.5h2.3L6.5 14.5h3L6 19.5h12l-3.5-5h3l-3.3-5h2.3L12 3.5Z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
  route: '<path d="M5 18.5c0-3 2-3.5 4-4.5s4-1.5 4-4.5-2-3.5-4-3.5"/>',
  external: '<path d="M13.5 5H19v5.5"/><path d="M19 5 10.5 13.5"/><path d="M17 14v4.5h-11.5V7H10"/>',
  refreshMini: '<path d="M18.5 9.5A7 7 0 0 0 6 8L4.5 10"/><path d="M4.5 5.5V10H9"/><path d="M5.5 14.5A7 7 0 0 0 18 16l1.5-2"/><path d="M19.5 18.5V14H15"/>',
  sliders: '<path d="M4.5 7.5h9M17 7.5h2.5M4.5 16.5h2.5M10.5 16.5h9"/><circle cx="15.2" cy="7.5" r="2"/><circle cx="8.8" cy="16.5" r="2"/>',
  layers: '<path d="M12 4.5 20 9l-8 4.5L4 9l8-4.5Z"/><path d="M4 13l8 4.5L20 13"/>',
  dot: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
};

export function icon(name, cls = "", size = 20) {
  const body = P[name] || P.info;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function iconBody(name) {
  return P[name] || P.info;
}
