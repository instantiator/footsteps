"""Cuts the stand-in Crumbles caricature from its 006.03.00 sheet: head-top, head-bottom and torso (cloak and shoes).

The jaw was cut from the head by hand, so the two halves don't quite meet: put together, there is a thin gap between
them. Head-top is extended down to close it, dark in the mouth, and elsewhere the mean of the pixels above and below.

Usage: ~/.venvs/video-alpha/bin/python scripts/unicornica/cut-crumbles.py <illustrations-dir> <out-dir>
Writes <out-dir>/{head-top,head-bottom,torso}.webp and prints each part's box, scaled, as "role x y w h".
Needs Pillow and numpy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SHEET = "006.03.00 - crumbles-sheet.png"
ROLES = ("head-top", "head-bottom", "torso")
# Every creature's sheet is scaled to this width, so all share one pixel density.
SCALE = 1024 / 1728
# Sheet pixels kept round each part.
PAD = 4
# Alpha above this counts as part of the figure: fainter specks lie about the sheet.
SOLID = 25
# The mouth's columns on the sheet, read by eye from a zoomed crop of the lips; the gap there is filled with this.
MOUTH = range(874, 947)
MOUTH_COLOUR = (28, 12, 12)
# Rows of anti-aliased edge each side of the seam, and columns over which the mouth's ends fade.
EDGE = 3


def bands(opaque: np.ndarray) -> list[tuple[int, int]]:
    """The sheet's runs of rows holding any of the figure, top to bottom, as (first, last)."""
    rows = np.flatnonzero(opaque.any(axis=1))
    breaks = np.flatnonzero(np.diff(rows) > 1)
    return list(
        zip(rows[np.r_[0, breaks + 1]], rows[np.r_[breaks, len(rows) - 1]], strict=True)
    )


def close_seam(
    sheet: np.ndarray, top: tuple[int, int], jaw: tuple[int, int]
) -> tuple[int, int]:
    """Fills the gap under head-top, on the sheet.

    Returns how far up the jaw moves to meet head-top, and the fill's lowest row.
    """
    solid = sheet[..., 3] > SOLID
    head, chin_band = solid[top[0] : top[1] + 1], solid[jaw[0] : jaw[1] + 1]
    columns = np.flatnonzero(head.any(axis=0) & chin_band.any(axis=0))
    lip = {x: top[0] + np.flatnonzero(head[:, x])[-1] for x in columns}
    chin = {x: jaw[0] + np.flatnonzero(chin_band[:, x])[0] for x in columns}
    # The jaw rises until it nearly touches head-top in the column where they come closest, so it never overlaps it.
    rise = min(chin[x] - lip[x] for x in columns) - 1
    for x in columns:
        above, below = sheet[lip[x] - EDGE, x, :3], sheet[chin[x] + EDGE, x, :3]
        cheek = (above.astype(float) + below) / 2
        # The mouth's dark fades into the cheeks over its last few columns, so it has no hard corners.
        dark = (
            np.clip(min(x - MOUTH.start + 1, MOUTH.stop - x) / EDGE, 0, 1)
            if x in MOUTH
            else 0
        )
        colour = dark * np.array(MOUTH_COLOUR) + (1 - dark) * cheek
        # From inside head-top's anti-aliased edge, laid under it, to one row past the jaw's, which covers its rim.
        span = sheet[lip[x] - EDGE : chin[x] - rise + 2, x].astype(float)
        alpha = span[:, 3:] / 255
        span[:, :3] = span[:, :3] * alpha + colour * (1 - alpha)
        span[:, 3] = 255
        sheet[lip[x] - EDGE : chin[x] - rise + 2, x] = span.round().astype(np.uint8)
    return rise, max(chin.values()) - rise + 1


def main(src: Path, out: Path) -> None:
    sheet = np.array(Image.open(src / SHEET).convert("RGBA"))
    parts = bands(sheet[..., 3] > SOLID)
    if len(parts) != len(ROLES):
        sys.exit(f"{SHEET}: expected {len(ROLES)} parts, found {len(parts)}")
    # Head-top grows down into the gap, which held no part on the sheet.
    rise, lowest = close_seam(sheet, parts[0], parts[1])
    parts[0] = (parts[0][0], max(parts[0][1], lowest))
    out.mkdir(parents=True, exist_ok=True)
    for role, (first, last) in zip(ROLES, parts, strict=True):
        band = sheet[first : last + 1]
        cols = np.flatnonzero((band[..., 3] > SOLID).any(axis=0))
        x, y = cols[0] - PAD, first - PAD
        w, h = cols[-1] - cols[0] + 1 + 2 * PAD, last - first + 1 + 2 * PAD
        image = Image.fromarray(sheet[y : y + h, x : x + w])
        size = (round(w * SCALE), round(h * SCALE))
        image.resize(size, Image.Resampling.LANCZOS).save(
            out / f"{role}.webp", quality=85, method=6
        )
        # The jaw's box is where it sits once risen to meet head-top.
        y -= rise if role == "head-bottom" else 0
        print(role, *(round(v * SCALE) for v in (x, y)), *size)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]))
