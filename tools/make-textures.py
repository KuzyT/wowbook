from pathlib import Path
from struct import pack

ADDON = Path(__file__).resolve().parents[1] / "addon" / "WOWBook"


def tga(path, size, pixel):
    path.parent.mkdir(parents=True, exist_ok=True)
    header = pack("<BBBHHBHHHHBB", 0, 0, 2, 0, 0, 0, 0, 0, size, size, 32, 8)
    body = bytearray()
    for y in range(size):
        for x in range(size):
            r, g, b, a = pixel(x, y)
            body.extend((b, g, r, a))
    path.write_bytes(header + body)


def play(x, y):
    return 9 <= x <= 24 and abs(y - 15.5) <= (24 - x) * 0.62


def forward(x, y):
    return (x <= 15 and play(x + 5, y)) or (x >= 16 and play(x - 8, y))


def book(x, y):
    page = min(x, 31 - x)
    if not 5 <= page <= 15:
        return False
    bottom = 9 - (page - 5) // 4
    top = bottom + 15
    return bottom <= y <= top and (page <= 6 or page == 15 or min(y - bottom, top - y) <= 1)


icons = {
    "book": book,
    "play": play,
    "pause": lambda x, y: 8 <= y <= 23 and (9 <= x <= 13 or 18 <= x <= 22),
    "stop": lambda x, y: 9 <= x <= 22 and 9 <= y <= 22,
    "back": lambda x, y: forward(31 - x, y),
    "forward": forward,
    "close": lambda x, y: 7 <= x <= 24 and 7 <= y <= 24 and min(abs(x - y), abs(x + y - 31)) <= 1,
    "settings": lambda x, y: (
        26 <= (x - 15.5)**2 + (y - 15.5)**2 <= 81
        or (abs(x - 15.5) < 2 and 8 < abs(y - 15.5) < 12)
        or (abs(y - 15.5) < 2 and 8 < abs(x - 15.5) < 12)
    ),
}
for name, shape in icons.items():
    tga(ADDON / "Icons" / (name + ".tga"), 32, lambda x, y: (235, 215, 172, 255 if shape(x, y) else 0))


def lantern(x, y):
    if 44 <= x <= 83 and 48 <= y <= 87 and abs(x - 63) <= (y - 42) * 0.52:
        return (236, 183, 89, 255)
    if 59 <= x <= 67 and 23 <= y <= 55:
        return (88, 89, 64, 255)
    return (32 + y // 7, 42 + y // 7, 55 + y // 5, 255)


def river(x, y):
    center = 64 + ((y * 3 + 64) % 96 - 48) // 2
    if abs(x - center) < 8 or (12 < x < 115 and abs(x - 60) + abs(y - 62) in (26, 27)):
        return (78, 139, 158, 255)
    return (180 + y // 4, 153 + y // 5, 105 + y // 6, 255)


for n, cover in enumerate((lantern, river), start=1):
    tga(ADDON / "Demos" / f"{n:032d}" / "cover.tga", 128, cover)
