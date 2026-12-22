"""킥오프 홈 화면 아이콘(임시)을 만든다. 노란 바탕에 공 모양.

사용: python tools/pwa-icons/make_icons.py frontend/public/icons
그림을 바꾸려면 이 파일을 고치거나 만들어진 PNG를 덮어쓴다(크기는 그대로).
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

YELLOW = (0xFF, 0xD8, 0x4D)  # index.css --yellow
INK = (0x1B, 0x23, 0x2C)  # index.css --ink
WHITE = (0xFF, 0xFF, 0xFF)
SCALE = 4  # 크게 그린 뒤 줄여 가장자리를 부드럽게 한다.


def draw_icon(size: int, ball_ratio: float) -> Image.Image:
    big = size * SCALE
    image = Image.new('RGB', (big, big), YELLOW)
    draw = ImageDraw.Draw(image)
    center = big / 2
    radius = big * ball_ratio / 2
    draw.ellipse((center - radius, center - radius, center + radius, center + radius), fill=INK)
    # 가운데 흰 오각형(위쪽 꼭짓점부터 시계 방향).
    pentagon_radius = radius * 0.42
    points = [
        (center + pentagon_radius * math.sin(2 * math.pi * i / 5),
         center - pentagon_radius * math.cos(2 * math.pi * i / 5))
        for i in range(5)
    ]
    # 가운데에서 오각형 꼭짓점을 지나 공 테두리 가까이 뻗는 선. 오각형보다 먼저 그려 이음매가 보이지 않게 한다.
    for x, y in points:
        dx, dy = x - center, y - center
        length = math.hypot(dx, dy)
        end = (center + dx / length * radius * 0.92, center + dy / length * radius * 0.92)
        draw.line(((center, center), end), fill=WHITE, width=max(1, round(big * 0.025)))
    draw.polygon(points, fill=WHITE)
    return image.resize((size, size), Image.LANCZOS)


def main(out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 안드로이드가 모서리를 잘라도 남도록 공은 안쪽에 그린다.
    draw_icon(192, 0.62).save(out / 'icon-192.png')
    draw_icon(512, 0.62).save(out / 'icon-512.png')
    # 애플은 모서리만 둥글게 깎으므로 조금 더 크게.
    draw_icon(180, 0.7).save(out / 'apple-touch-icon.png')


if __name__ == '__main__':
    main(sys.argv[1])
