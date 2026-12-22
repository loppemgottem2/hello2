# Makes the link picture, browser icon and Android icons from one wide in-game screenshot.
# python3 tools/icons.py <screenshot.png>   (1200x630 shape, needs Pillow)
import sys
from PIL import Image, ImageDraw
img = Image.open(sys.argv[1]).convert('RGB')
img.resize((1200, 630), Image.LANCZOS).save('thumb.jpg', quality=86)
k = img.width / 1200
def crop(half, n):  # square around the tank, ladder and stairs, lifted a little so it reads at icon size
    c = img.crop(tuple(int(v * k) for v in (560 - half, 305 - half, 560 + half, 305 + half))).resize((n, n), Image.LANCZOS)
    return c.point(lambda v: min(255, int(255 * (v / 255) ** .72 * 1.18)))
def cut(n, r):
    m = Image.new('L', (n * 4, n * 4)); ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), r * n * 4, fill=255)
    i = crop(178, n).convert('RGBA'); i.putalpha(m.resize((n, n), Image.LANCZOS)); return i
crop(178, 96).save('src/icon.png', optimize=True)
for d, s in dict(mdpi=1, hdpi=1.5, xhdpi=2, xxhdpi=3, xxxhdpi=4).items():
    D = f'android/app/src/main/res/mipmap-{d}/'
    cut(int(48 * s), .22).save(D + 'ic_launcher.png'); cut(int(48 * s), .5).save(D + 'ic_launcher_round.png')
    crop(267, int(108 * s)).save(D + 'ic_launcher_background.png')  # Android shows only the middle two thirds
