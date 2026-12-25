// Pint (핀트) — configuration. Everything on the screen comes from the bundled
// GenRank.com snapshot; there are no runtime AI calls.
export const SITE = {
  name: "Pint",
  nameKo: "핀트",
  logoText: "Pint",
  tagline: "AI 6곳이 고른 근처 추천",
  description:
    "핀트(Pint)는 GenRank.com이 매주 실제로 측정한 AI 6곳의 추천·인용 데이터로 지금 내 주변에서 뜨는 장소를 지도에서 바로 찾는 트렌드 지도입니다.",
  baseUrl: "https://pint-map.helpaboutflux.workers.dev",
  accent: "#F97316",
  accentDark: "#EA580C",
  grBase: "https://www.genrank.com/ko-kr",
  sourceLabel: "GenRank.com",
};

// Kakao Developers "Velo Maps" app JavaScript key — a public SDK key by design
// (the same key Velo Maps web ships in its front-end). No REST secret is used
// or exposed anywhere in this project.
export const KAKAO_JS_KEY = "8485d7b6686ff4d131d8a85285714656";
export const VELOMAPS_API = "https://velomaps-api.helpaboutflux.workers.dev";
export const OFM_STYLE_LIGHT = "https://tiles.openfreemap.org/styles/positron";
export const OFM_STYLE_BRIGHT = "https://tiles.openfreemap.org/styles/bright";

// Kakao Local REST (keyword / category search) from the Worker uses the same public
// Velo Maps JavaScript key with the web-origin KA header the front-end SDK already uses.
export const KAKAO_KA = "sdk/1.4.0 os/web origin/https://helpaboutflux-cpu.github.io";

// City picker region tabs (권역 탭) + overseas
export const CITY_GROUPS = [
  { id: "seoul", label: "서울" },
  { id: "metro", label: "경기·인천" },
  { id: "local", label: "지방" },
  { id: "overseas", label: "해외" },
];

export const SOURCE_LABEL = {
  genrank: "GenRank 실측",
  kakao: "카카오맵 기준",
  wikidata: "해외 · 위키백과 기준",
};

export const TABS = [
  { id: "all", label: "전체" },
  { id: "dining", label: "맛집" },
  { id: "attraction", label: "명소" },
  { id: "cafe", label: "카페" },
];

export const CHIPS = [
  { id: "hot", label: "급상승" },
  { id: "indoor", label: "실내" },
  { id: "solo", label: "혼밥" },
  { id: "date", label: "데이트" },
  { id: "saved", label: "저장됨" },
];

export const TAB_GROUPS = {
  dining: ["dining"],
  cafe: ["cafe", "study"],
  attraction: ["attractions", "cultural", "parks", "beaches", "camp"],
};

export const SORTS = [
  { id: "trend", label: "트렌드순" },
  { id: "distance", label: "거리순" },
];

export const WMO = {
  0: ["맑음", "sun"], 1: ["대체로 맑음", "sun"], 2: ["구름 조금", "cloud"], 3: ["흐림", "cloud"],
  45: ["안개", "cloud"], 48: ["안개", "cloud"], 51: ["이슬비", "rain"], 53: ["이슬비", "rain"], 55: ["이슬비", "rain"],
  56: ["어는 이슬비", "rain"], 57: ["어는 이슬비", "rain"], 61: ["비", "rain"], 63: ["비", "rain"], 65: ["강한 비", "rain"],
  66: ["어는 비", "rain"], 67: ["어는 비", "rain"], 71: ["눈", "snow"], 73: ["눈", "snow"], 75: ["강한 눈", "snow"],
  77: ["눈 알갱이", "snow"], 80: ["소나기", "rain"], 81: ["소나기", "rain"], 82: ["강한 소나기", "rain"],
  85: ["눈 소나기", "snow"], 86: ["눈 소나기", "snow"], 95: ["뇌우", "rain"], 96: ["뇌우", "rain"], 99: ["뇌우", "rain"],
};

export const WEATHER_FALLBACK = {
  temp: null, feels: null, code: null, label: "날씨 정보 없음", icon: "cloud",
  tmax: null, tmin: null, pop: null, source: "기본 안내값", fallback: true,
};

export const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
export const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);

export const OPEN_LABEL = {
  OPEN: "영업중",
  BREAK_TIME: "브레이크타임",
  BREAK_TIME_SOON: "곧 브레이크타임",
  DAY_OFF: "휴무일",
  CLOSED: "영업전",
  PREPARING: "영업 준비중",
};
