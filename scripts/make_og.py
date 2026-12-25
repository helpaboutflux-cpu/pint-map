#!/usr/bin/env python3
"""Generate 1200x630 PNG OG cards for Pint pages (home / 11 cities / about / place)."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = json.load(open(os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "public", "og")
os.makedirs(OUT, exist_ok=True)

FONT_REG = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
FONT_BOLD = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.ttf"
if not os.path.exists(FONT_REG):
    FONT_REG = FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = FONT_REG

BG = (255, 247, 237)
SURFACE = (255, 255, 255)
INK = (24, 24, 27)
SOFT = (63, 63, 70)
MUTED = (113, 113, 122)
ORANGE = (249, 115, 22)
ORANGE_D = (234, 88, 12)
ORANGE_TINT = (255, 237, 213)
LINE = (231, 229, 228)


def font(size, bold=False):
    try:
        return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)
    except Exception:
        return ImageFont.load_default()


def draw_logo(d, x, y, scale=1.0):
    r = int(26 * scale)
    cx, cy = x + r, y + r
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ORANGE)
    rr = int(r * 0.44)
    d.ellipse([cx - rr, cy - rr - int(r * 0.12), cx + rr, cy + rr - int(r * 0.12)], outline=(255, 255, 255), width=max(3, int(4 * scale)))
    d.ellipse([cx - int(r * 0.1), cy - int(r * 0.12) - int(r * 0.1), cx + int(r * 0.1), cy - int(r * 0.12) + int(r * 0.1)], fill=(255, 255, 255))
    d.line([cx, cy + int(r * 0.32), cx, cy + int(r * 0.86)], fill=(255, 255, 255), width=max(3, int(4 * scale)))
    return x + 2 * r + int(12 * scale)


def card(name, kicker, title, sub, chips=None, big_number=None):
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 1200, 14], fill=ORANGE)
    # soft decorative circles
    d.ellipse([860, -140, 1340, 340], fill=(255, 237, 213))
    d.ellipse([960, 360, 1300, 700], fill=(255, 244, 232))
    # logo
    lx = draw_logo(d, 72, 64, 1.2)
    d.text((lx, 74), "Pint", font=font(44, True), fill=INK)
    d.text((1100, 82), "핀트", font=font(26, True), fill=ORANGE_D, anchor="ra")
    # kicker
    d.text((76, 178), kicker, font=font(28, True), fill=ORANGE_D)
    # title
    t_size = 88 if len(title) <= 16 else (74 if len(title) <= 24 else 60)
    d.text((72, 220), title, font=font(t_size, True), fill=INK)
    # sub
    d.text((76, 392), sub, font=font(28), fill=SOFT)
    # chips
    x = 76
    for c in (chips or ["AI 6곳이 고른 근처 추천", "출처: GenRank.com"]):
        f = font(22, True)
        w = int(d.textlength(c, font=f)) + 36
        if x + w > 1120:
            break
        d.rounded_rectangle([x, 470, x + w, 520], radius=25, fill=SURFACE, outline=LINE, width=2)
        d.text((x + 18, 482), c, font=f, fill=ORANGE_D)
        x += w + 12
    # footer
    m = SNAP["meta"]
    d.text((76, 566), f"{m['edition_label']} · 방법론 v{m['methodology_version']} · 카카오맵 장소 상세", font=font(20), fill=MUTED)
    if big_number is not None:
        d.text((1120, 250), str(big_number), font=font(150, True), fill=ORANGE, anchor="ra")
        d.text((1120, 420), "곳", font=font(36, True), fill=ORANGE_D, anchor="ra")
    img.save(os.path.join(OUT, name), "PNG", optimize=True)


def main():
    m = SNAP["meta"]
    c = m["counts"]
    dc = c.get("domesticCities", 11)
    oc = c.get("overseasCities", 0)
    card("home.png", "AI 6곳이 고른 근처 추천", "지금 핀 찍힌 트렌드 지도", f"국내 {dc}개 도시 · 해외 {oc}개 도시 {c['places']}곳 · AI 합의와 주간 변동을 지도에서", ["김포 포함 전국", "해외 도시", "카카오맵 장소 상세"], None)
    for city in SNAP["cities"]:
        src = city.get("dataSource", "genrank")
        if src == "wikidata":
            card(f"city-{city['slug']}.png", "해외 도시 · 위키백과 기준", f"{city['name']} 여행 명소", f"{city.get('fullName', city['name'])} · 위키데이터·위키백과 실제 좌표 명소", ["해외 · 카카오 상세 미지원", f"{city['count']}곳"], city["count"])
        elif src == "kakao":
            card(f"city-{city['slug']}.png", "카카오맵 기준 지역 지도", f"{city['name']} 인기 장소", f"카카오맵에서 찾은 {city['name']}의 실제 맛집·카페·명소", [city.get("fullName", city["name"]), f"{city['count']}곳"], city["count"])
        else:
            card(f"city-{city['slug']}.png", "도시별 트렌드 지도", f"{city['name']} 트렌드 지도", f"AI 6곳이 꼽은 {city['name']}의 뜨는 장소를 지도와 순위로", [city.get("fullName", city["name"]), f"{city['count']}곳"], city["count"])
    card("about.png", "소개", "핀트는 어떻게 작동하나", "GenRank.com 실측 추천 · 캐시·폴백 · 0원 운영 구조", ["출처: GenRank.com", f"질문 {c['questions']}개", f"인용 {c['citations']}건"], None)
    card("place.png", "장소 상세", "왜 지금 뜨는지까지", "AI 합의·주간 변동·인용 출처와 카카오맵 영업·메뉴·로드뷰", ["출처: GenRank.com", "카카오맵 상세"], None)
    print("OG cards written:", len(os.listdir(OUT)))


if __name__ == "__main__":
    main()
