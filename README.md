# 핀트 (Pint) — 지금 핀 찍힌 트렌드 지도

GenRank.com이 매주 실제로 측정한 **AI 6곳의 추천과 인용 출처**를 바탕으로, 내 주변과 **국내 28개 도시 + 해외 12개 도시(40개 지역)**의 **지금 뜨는 장소를 지도에서 바로 찾고 결정·저장·길찾기까지 이어서 하는** 트렌드 지도 웹 서비스입니다. 도시 스냅샷 밖의 동네·역을 검색하거나 내 위치를 누르면 **카카오맵 실시간 검색**(`/api/explore`, `/api/nearby`)으로 주변 실제 장소를 즉시 보여 줍니다. 네이버지도처럼 풀스크린 지도 + 상단 검색/칩 + 하단 드래그 바텀시트(모바일) / 좌측 슬림 패널 + 우측 지도(데스크톱) 구조에 **주황 `#F97316`** 포인트를 씁니다.

- **라이브**: https://pint-map.helpaboutflux.workers.dev
- **저장소**: https://github.com/helpaboutflux-cpu/pint-map
- **기준 데이터**: GenRank API v2 · 방법론 v7.2 · `2026-52 주 · 2026-12-20 에디션` (지난주 `2026-12-13` 대비)
- **스택**: Cloudflare Worker(SSR + 정적 자산) + 바닐라 JS · 카카오맵 JavaScript SDK(1순위) → OpenFreeMap/MapLibre(자동 폴백) · 빌드 도구 없음

## 화면 구성

| 화면 | 경로 | 내용 |
| --- | --- | --- |
| **탐색 탭 (모바일 홈)** | `/` (모바일) | 상단 `Pint` 로고 + 지도·검색 아이콘, **크리스마스 명소 TOP 10** 시즌 히어로(선형 SVG 일러스트), `근처 맛집·근처 카페·지금 급상승·근처 명소` 2열 카드(실제 카카오 사진 + 영업중/영업전), 하단 플로팅 알약 탭바 **탐색 · 저장됨 · 트렌드**, `AI 6곳이 고른 근처 추천 · by GenRank.com` |
| **지도 화면 (데스크톱 홈 / `/map`)** | `/`, `/map` | 좌측 패널: `Pint` 로고 + 도시(내 근처) 드롭다운, 탭 `전체·맛집·명소·카페`, 칩 `급상승·실내·혼밥·데이트·저장됨`, 트렌드순/거리순 정렬, 번호+장소명+영업 상태+둥근 정사각 썸네일 순위 리스트. 우측 지도: **번호 핀(1~36)**, 우측 상단 `GenRank.com` 배지, 우측 하단 `내 위치`·줌 컨트롤. 모바일 `/map`은 같은 패널이 **드래그 바텀시트(접힘/중간/전체 3단계 스냅)** |
| **장소 상세** | `/place/{slug}` (SSR) | 분할 히어로(왼쪽 미니 지도 + `거리보기`, 오른쪽 대표 사진), 제목 행(굵은 장소명 + `영업중` + 카테고리 + ☆ 저장 + 주황 원형 길찾기 `↗`), 2열 정보 카드 **`평가`**(AI 합의·순위 배지·인용 출처·GenRank 원문 링크) / **`메뉴 / 정보`**(카카오맵 영업시간·주소·전화·분류·평점·지하철·대표 메뉴·홈페이지), 왜 지금 뜨는지, 길찾기 3종(카카오맵·네이버지도·Google Maps), 저장·다녀옴 스탬프·링크 복사, 주변 비슷한 트렌드 3곳. 데스크톱은 좌측 상세 패널 + 우측 지도 |
| **탐색 탭** | `/` (모바일 홈) | 위 항목 참고 |
| **저장됨 탭** | `/saved` | ☆ 저장한 곳 / 다녀옴 스탬프 찍은 곳 (localStorage `pint.v1` 전용, 서버 전송 없음) |
| **트렌드 탭** | `/trends` | 지난주 대비 새로 진입(`NEW`)·순위 상승(`▲N`)한 곳 모음. `/trends?theme=christmas`는 크리스마스 명소 TOP 10 |
| **도시별 페이지** | `/city/{key}` (SSR) | **40개 지역 개별 SSR 페이지** + 도시 OG 이미지 + 지도 + 상위 40곳. 도시 선택기는 **권역 탭(서울 / 경기·인천 / 지방 / 해외) + 지역 검색 입력창** |
| **실시간 동네 검색** | `/api/explore?q=김포 장기동` · `/api/nearby?lat=&lng=` | 카카오맵 Local 키워드·주변 카테고리 검색(10분 캐시). 지도 검색창·홈 검색·`내 위치` 버튼에서 호출되고, 결과는 `/place/kakao-{id}` 실시간 상세로 이어짐 |
| **소개** | `/about` (SSR) | 작동 방식, 데이터 출처, API 경로, 캐시·폴백 정책, 0원 운영 구조 |
| **기타** | `/robots.txt`, `/sitemap.xml`, `/api/*` | 크롤링·색인(장소 1,947 + 도시 40 + 홈/지도/트렌드/소개 = 1,991 URL), JSON API |

## 지역 확장 (김포 최우선 + 전국 + 해외) — 데이터 출처 정직성 규칙

| 구분 | 도시 | 장소 수 | 점수·순위 | 장소 데이터 출처 |
| --- | --- | --- | --- | --- |
| **GenRank 실측 (기존 11개)** | 서울·부산·제주·대구·인천·대전·강릉·경주·전주·여수·수원 | 1,001곳 | AI 6곳 합의 점수 · 주간 변동(NEW/▲) | 기존 스냅샷(그대로 유지) |
| **GenRank 실측 (신규 16개)** | **김포**·고양·일산·성남·분당·용인·부천·화성·동탄·하남·파주·안양·평촌·남양주·다산·울산·창원·청주·천안·포항·춘천 | 622곳 | AI 6곳 합의 점수 · 주간 변동(NEW/▲) — `/questions/places-cafes|dining|study-cafes|campsites--{region}` 실측 | GenRank 결과 → 카카오맵 장소 매칭(좌표·주소·전화·place ID) |
| **카카오맵 기준 (1개)** | 속초 (GenRank 지역 질문 없음) | 51곳 | **AI 점수 없음** | 카카오맵 실제 장소 검색(맛집·카페·명소·스터디카페) |
| **해외 (12개)** | 도쿄·오사카·후쿠오카·교토·타이베이·방콕·다낭·싱가포르·홍콩·파리·런던·뉴욕 | 274곳 | **장소별 AI 점수 없음.** 도시 단위 GenRank 해외 여행 질문 실측(여행하기 가장 좋은 도시는? 등)만 그대로 표기 | 위키데이터(관광지·박물관·공원, 한국어 위키백과 문서·좌표) — 언어판 문서 수 순 |

- 없는 점수는 절대 지어내지 않습니다. 카카오맵 기준·해외 장소에는 `source: "kakao" | "overseas"`가 붙고 UI에 `카카오맵 기준`·`해외 · 위키` 배지와 안내 문구가 분리 표시됩니다.
- 해외 도시는 지도가 자동으로 **OpenFreeMap(MapLibre GL)**으로 전환됩니다(카카오맵 타일은 한국 전용). 해외 장소 상세는 빈 카카오 정보 칸 대신 **`해외 장소 · 카카오 상세 미지원`** 안내와 **위키백과 원문 링크 · Google Maps 길찾기**를 기본 버튼으로 보여 줍니다.
- 실시간 검색 결과는 `source: "kakao", live: true`로 표시되고 `카카오맵 실시간 검색` 배지가 붙습니다. 영업시간·전화·주소·사진은 기존 `velomaps-api`/panel3 정규화 경로를 그대로 사용합니다.
- 확장 빌드: `scripts/expand_genrank.py`(지역 질문 조회·수집) → `scripts/build_expansion.py`(합의·주간 변동·카카오 매칭·속초 풀) → `scripts/build_overseas.py`(해외 도시: GenRank 해외 질문 + Wikidata) → `scripts/apply_expansion.py`(base 스냅샷에 병합, 멱등).

## 데이터 — GenRank.com API v2

| 용도 | 엔드포인트 | 스냅샷·런타임 반영 |
| --- | --- | --- |
| 주간 완료 주차 확인 | `GET /api/v2/runs?language=ko&weeks=2` | Worker가 1시간 Cache API로 확인. 더 새로운 완료 주차가 있으면 안내 배너 |
| 질문별 주간 변동 | `GET /api/v2/questions/{slug}/history?language=ko` | 빌드 시 질문 85개 수집 → 이번 주(`2026-12-20`) vs 지난주(`2026-12-13`) 합의 점수·순위 비교 (`NEW` / `▲N`) |
| AI 응답·엔티티·인용 출처 | `GET /api/v2/questions/{slug}/results?language=ko` | 질문 85개 · 응답 6개씩 · 엔티티별 인용 집계 (`srcs`, `cites`) |
| 도시 날씨 | `https://api.open-meteo.com/v1/forecast` | 키 없음 · 30분 Cache API. 비/눈/강수확률 ≥60% 또는 ≤2°면 `실내` 칩 강조 |
| 카카오 장소 상세 | `velomaps-api /place?id={kakaoPlaceId}` | `place.map.kakao.com/places/panel3/{id}` 서버 프록시 · 6시간 Cache API |
| 실시간 동네·주변 검색 | `dapi.kakao.com/v2/local/search/{keyword,category}.json` | Worker `/api/explore`·`/api/nearby`가 호출 · 공개 JS 키 + KA 헤더 · 10분 Cache API |
| 해외 도시 명소 | `query.wikidata.org/sparql` + 한국어 위키백과 | 빌드 시 수집 · 실제 좌표·문서만 · 점수 없음 |

- **AI 6곳 패널**(실측 그대로): Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna, Google AI Overviews, Naver AI Tab, Naver AI Briefing.
- **합의 점수**(핀트 내부 정렬 기준, 공식 순위 아님) = `언급한 AI 수 × 10 + 1순위 수 × 15 − 평균 순위`.
- **주간 변동**: 질문별 `history`에서 현재 6개 모델만 골라 주차별 합의 점수·순위를 다시 계산합니다. 지난주에 없던 곳은 `NEW`, 순위가 오른 곳은 `▲N`.
- **포함 범위**: 검증 장소 **1,001곳** · 도시 **11개** · 질문 **85개** · 질문 대표 인용 **340건**(장소별 인용 포함) · 주간 변동 배지 **271곳**(`NEW` 39 + `▲` 232) · 카카오맵 매칭 **576곳**(이름·좌표 완전 일치 405곳).

### 지도 — 카카오맵 JavaScript SDK 1순위 + OpenFreeMap 폴백

- 기본 엔진은 **카카오맵 JavaScript SDK**(Velo Maps 앱의 공개 JavaScript 키, `libraries=services`). 주황색 `CustomOverlay` 핀(번호, 급상승 진한 오렌지, 선택 시 확대·그림자).
- Kakao Developers Web 플랫폼 도메인에 `https://pint-map.helpaboutflux.workers.dev`가 등록되면 Worker의 도메인 확인(`dapi.kakao.com/v2/maps/sdk.js` Referer 응답 200 여부, 1시간 캐시)이 자동으로 `kakaoDomainOk=true`가 되어 **코드 변경 없이 카카오맵으로 전환**됩니다.
- 미등록 상태에서는 SDK 요청이 401(`domain mismatched`)로 막히므로, Worker가 이를 먼저 감지해 **OpenFreeMap 벡터 지도(MapLibre GL, 자체 호스팅)** 로 자동 폴백합니다. 화면 좌하단 라벨에 `지도 · OpenFreeMap (카카오맵 도메인 등록 전 임시)`로 표시됩니다.
- 카카오 JavaScript 키는 프론트엔드 SDK에 꼭 필요한 공개 키일 뿐이며, REST 시크릿은 어디에도 쓰거나 노출하지 않습니다.

### 카카오 장소 상세 — `velomaps-api`

- 빌드 시 장소 이름·좌표로 카카오 Local 키워드 검색(같은 공개 JS 키 + KA 헤더, 완전 일치 우선)을 수행해 **카카오 place ID·전화·도로명 주소·카테고리**를 매칭해 스냅샷에 저장했습니다(`scripts/match_kakao.py`, `scripts/refine_kakao.py`).
- 런타임에는 Worker의 `/api/place-detail`·`/api/cards`가 `https://velomaps-api.helpaboutflux.workers.dev/place?id={id}`를 호출해 **영업 상태·영업시간·전화·도로명/지번 주소·카테고리 경로·평점·리뷰 수·대표 메뉴/가격·지하철 출구·로드뷰 유무·홈페이지**를 가져옵니다(6시간 Cache API). Cloudflare가 같은 `*.workers.dev` 존의 Worker→Worker 호출을 막는 경우(HTTP 404 / 오류 1042)에는 velomaps-api가 쓰는 것과 같은 공개 `place.map.kakao.com/places/panel3/{id}`를 Worker가 직접 호출해 같은 규칙으로 정규화합니다(`source: "panel3-direct"`).
- 매칭·조회 실패 시 **“카카오 상세 정보 미확인”** 으로 정직하게 표시하며, 영업시간·전화번호·메뉴를 지어내지 않습니다.
- 대표 사진은 카카오 CDN 원본(1~3MB)을 그대로 쓰지 않고 `wsrv.nl` 리사이즈 프록시로 320/800px WebP 썸네일을 불러옵니다(실패 시 카테고리 선 아이콘 폴백). 메뉴 사진·로드뷰는 원본 구조만 유지합니다.

## SSR·신선도·폴백·안정성

- `/`, `/map`, `/city/{key}`, `/place/{slug}`, `/trends`, `/saved`, `/about` 모두 완전한 SSR HTML(`title`·`description`·`canonical`·`og:*`·`twitter:*`·JSON-LD 포함). `noindex` 없음, `robots.txt` 허용, `sitemap.xml` 제공.
- 모든 목록 행·카드·상세에 **GenRank 원문 질문 링크**(`https://www.genrank.com/ko-kr/q/{slug}`), `출처: GenRank.com`, 측정 주(`2026-52 주 · 2026-12-20 에디션`), 방법론 버전(`v7.2`)을 표기합니다.
- **폴백 배너**: GenRank API가 429·5xx·네트워크 오류면 직전 정상 스냅샷으로 계속 동작하고 상단에 `data-fallback-banner`를 띄웁니다. `?sim=error`로 재현할 수 있습니다.
- **느린 응답**: 도시·탭·칩·정렬을 바꾸면 목록에 스켈레톤(`.sk-row`)을 먼저 보여 줍니다. `?sim=slow`는 1.6초 지연을 넣어 스켈레톤을 재현합니다.
- **빈 결과**: 조건에 맞는 장소가 0곳이면 안내 문구 + **필터 초기화** 버튼이 있는 빈 상태를 보여 줍니다(모바일에서는 시트가 자동으로 중간 스냅).
- **시크릿**: `GENRANK_API_KEY`는 Cloudflare Worker 시크릿으로만 주입하며 저장소·프론트엔드·로그 어디에도 값을 남기지 않습니다(`.dev.vars.example`은 빈 값).
- **개인 기록**: 저장(☆)·다녀옴 스탬프는 브라우저 `localStorage`(`pint.v1`)에만 저장되고 서버로 보내지 않습니다.

## 디자인

- 주황색 네이버지도 스타일: 포인트 **`#F97316` / `#EA580C`**, 표면 `#FFFFFF`, 웜그레이 `#F5F5F4`, 먹색 `#18181B`, 헤어라인 `#E7E5E4`.
- **Pretendard Variable** 자체 호스팅(`public/vendor/fonts/`), 선(SVG) 아이콘만 사용 — 이모지 0건.
- 보라·파랑 그라데이션, 유리 상자, 색 띠 카드, 비슷비슷한 숫자 상자 격자 없음. `AI 기반`·`한눈에`·`인사이트` 같은 빈말 대신 **`AI 6곳이 고른 근처 추천`**·`by GenRank.com`으로 구체적으로 표기.
- 390×844(모바일)에서 바텀시트·터치 영역·여백을 네이티브 지도 앱처럼, 1440×900(데스크톱)에서 좌측 404px 슬림 패널 + 우측 풀폭 지도.

## 프로젝트 구조

```
src/
  worker.js                Cloudflare Worker 라우터 (SSR + API + 메타)
  snapshot.json            GenRank 실측 스냅샷(1.6MB): 도시 11 · 질문 85 · 장소 1001 · 주간 변동 · 카카오 매칭
  lib/config.js            사이트·탭·칩·정렬·WMO·카카오 공개 JS 키
  lib/icons.js             선형 SVG 아이콘
  lib/data.js              필터·정렬·검색·상세·주변 장소·테마 픽
  lib/genrank.js           /runs 신선도 확인 + Cache API + 폴백 배너
  lib/weather.js           Open-Meteo 도시 날씨 + 실내 추천 힌트
  lib/kakao.js             isKakaoDomainOk + velomaps-api /place 프록시(6h 캐시)
  lib/render.js            SSR 렌더러(홈/지도/도시/장소/트렌드/저장됨/소개/404/robots/sitemap)
public/
  styles.css               스타일시트(주황 네이버지도 스타일)
  app.js                   바텀시트·필터·검색·저장/스탬프·썸네일·상세 라이브 갱신
  map.js                   지도 엔진: 카카오맵 SDK 1순위 → OpenFreeMap(MapLibre) 자동 폴백
  favicon.svg
  vendor/fonts/            PretendardVariable.woff2
  vendor/maplibre/         maplibre-gl.js · maplibre-gl.css
  og/*.png                 OG 카드 14장(홈·도시 11·소개·장소)
scripts/
  fetch_genrank.py         GenRank /runs + 질문 85개 /history 수집 (_build/raw)
  match_kakao.py           카카오 Local 키워드 검색으로 place ID·주소·전화 매칭
  refine_kakao.py          완전 일치 우선 2차 정제 + 미매칭 재시도
  build_snapshot.py        합의 점수·주간 변동·인용·카카오 매칭 병합 → src/snapshot.json
  make_og.py               1200×630 PNG OG 카드 생성
  serve_local.mjs          로컬 프리뷰(Miniflare + public 정적)
  e2e.py                   Playwright E2E(SSR·모바일·데스크톱·오버플로·스크린샷)
```

## 로컬 실행·재빌드

```bash
npm install                              # wrangler 4.86
# 스냅샷 갱신(주 1회): GENRANK_API_KEY를 셸 환경변수로만 전달
python3 scripts/fetch_genrank.py         # /runs + 85개 질문 /history (2.0초 간격, 429/5xx 백오프)
python3 scripts/match_kakao.py           # 카카오 Local 매칭(캐시 _build/kakao_match.json)
python3 scripts/refine_kakao.py
python3 scripts/build_snapshot.py
python3 scripts/make_og.py

node node_modules/wrangler/bin/wrangler.js deploy --dry-run --outdir dist
node scripts/serve_local.mjs 8795        # http://127.0.0.1:8795 (Miniflare)
# 또는: npm run dev (wrangler dev → http://localhost:8787, .dev.vars에 GENRANK_API_KEY)
E2E_BASE=http://127.0.0.1:8795 python3 scripts/e2e.py
```

- `_build/`(원본 API 캐시·매칭 캐시), `.dev.vars`, `.wrangler/`, `dist/`, `node_modules/`는 `.gitignore`에 포함됩니다.
- 시크릿은 `wrangler secret put GENRANK_API_KEY`로만 주입합니다.

## 배포

```bash
CLOUDFLARE_API_TOKEN=... node node_modules/wrangler/bin/wrangler.js deploy
printf '%s' "$GENRANK_API_KEY" | CLOUDFLARE_API_TOKEN=... node node_modules/wrangler/bin/wrangler.js secret put GENRANK_API_KEY
```

- Worker 이름 `pint-map`, `workers_dev = true`, Static Assets `public/` (`ASSETS` 바인딩), `compatibility_date = "2026-05-03"`.
- **알려진 제한**
  - 카카오맵 JS SDK 타일은 `https://pint-map.helpaboutflux.workers.dev`를 Kakao Developers 앱 `Velo Maps`의 Web 플랫폼 도메인에 등록해야 켜집니다. 등록 전에는 OpenFreeMap 폴백으로 동작하며, 등록하면 Worker의 도메인 확인이 1시간 안에 자동 전환합니다.
  - 카카오 Local 매칭은 전체 1,947곳 중 1,248곳입니다(신규 GenRank 16개 도시는 매칭된 좌표만 포함). 미매칭 장소는 “카카오 상세 정보 미확인”으로 표시됩니다.
  - 신규 GenRank 도시 16곳 622곳은 지역 질문(카페·맛집·스터디카페·캠핑장) 상위 12곳 중 카카오맵에서 좌표를 확인한 장소입니다. 나머지 AI 추천 장소는 좌표를 확인할 수 없어 제외했습니다.
  - 해외 도시는 카카오 상세(영업·메뉴·로드뷰)를 지원하지 않으며 Google Maps 길찾기·위키백과 원문으로 연결합니다.
  - `/api/explore`·`/api/nearby`는 카카오맵 Local 검색 한도를 공유하므로 결과를 10분간 엣지 캐시합니다.
  - 장소 사진은 `wsrv.nl` 공개 리사이즈 프록시를 거칩니다(핫링크 실패 시 아이콘 폴백).
