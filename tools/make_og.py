"""Render the 1200x630 social preview card from assets/js/data.js."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "assets/js/data.js"
OUT = ROOT / "assets/img/og.png"
ICON = ROOT / "assets/img/elytra.png"

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_BODY = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

W, H = 1200, 630


def load_counts():
    raw = DATA.read_text()
    payload = json.loads(raw[raw.index("{"):raw.rindex(";")])
    return len(payload["overall"]), len(payload["maps"]), len(payload["custom"])


def glow(size, center, radius, colour, alpha):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(
        [center[0] - radius, center[1] - radius, center[0] + radius, center[1] + radius],
        fill=colour + (alpha,),
    )
    return layer.filter(ImageFilter.GaussianBlur(radius // 2))


def main():
    players, maps, custom = load_counts()

    card = Image.new("RGB", (W, H), (6, 7, 11))
    card = Image.alpha_composite(card.convert("RGBA"), glow((W, H), (140, 40), 460, (208, 4, 208), 90))
    card = Image.alpha_composite(card, glow((W, H), (1080, 600), 520, (74, 134, 232), 80))
    card = Image.alpha_composite(card, glow((W, H), (640, 330), 380, (0, 255, 198), 14))

    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([56, 56, W - 56, H - 56], radius=34, outline=(74, 134, 232, 70), width=2)

    # icon tile
    tile = Image.new("RGBA", (168, 168), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle([0, 0, 167, 167], radius=42, fill=(16, 19, 29, 255),
                                           outline=(208, 4, 208, 130), width=3)
    icon = Image.open(ICON).convert("RGBA").resize((136, 136), Image.NEAREST)
    tile.alpha_composite(icon, (16, 16))
    card.alpha_composite(tile, (112, 132))

    x = 332
    draw.text((x, 150), "MINECRAFT · LEGACY CONSOLE GLIDE", font=ImageFont.truetype(FONT_BODY, 26),
              fill=(140, 152, 178))
    draw.text((x, 196), "Official", font=ImageFont.truetype(FONT_BOLD, 84), fill=(238, 242, 250))
    draw.text((x, 286), "Glide", font=ImageFont.truetype(FONT_BOLD, 84), fill=(208, 4, 208))
    draw.text((x + 258, 286), "Rankings", font=ImageFont.truetype(FONT_BOLD, 84), fill=(74, 134, 232))
    draw.text((x, 404), f"{players} players · {maps} official maps · {custom} community maps",
              font=ImageFont.truetype(FONT_BODY, 30), fill=(178, 190, 214))
    draw.text((x, 452), "World records, rank tiers and set dates for every map.",
              font=ImageFont.truetype(FONT_BODY, 26), fill=(120, 132, 158))
    draw.text((x, 508), "polarna0.github.io/Glide-Rankings", font=ImageFont.truetype(FONT_BOLD, 24),
              fill=(0, 255, 198))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    card.convert("RGB").save(OUT, optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB) — {players} players, {maps} maps")


if __name__ == "__main__":
    main()
