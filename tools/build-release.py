"""Build the CurseForge archive from the public addon's runtime assets."""

from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
ADDON = ROOT / "addon" / "WOWBook"
FILES = (
    "WOWBook.toc", "Library.lua", "Demo.lua", "Player.lua", "Interface.lua",
    "Icons/WOWBook.tga", "Icons/book.tga", "Icons/back.tga", "Icons/play.tga",
    "Icons/pause.tga", "Icons/stop.tga", "Icons/forward.tga", "Icons/settings.tga", "Icons/close.tga",
    "Demos/CREDITS.md",
    *(f"Demos/{i:032d}/{name}" for i in (1, 2)
      for name in ("cover.tga", *(f"Audio/{part:06d}.ogg" for part in range(6)))),
)


def main():
    args = ArgumentParser(description=__doc__)
    args.add_argument("--output-dir", type=Path, default=ROOT / "dist")
    options = args.parse_args()
    toc = (ADDON / "WOWBook.toc").read_text(encoding="utf-8")
    version = re.search(r"^## Version: ([0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.]+)?)$", toc, re.M)
    if version is None:
        raise SystemExit("Invalid ## Version in WOWBook.toc")

    archive = BytesIO()
    with ZipFile(archive, "w") as zip_file:
        for name in (*FILES, "LICENSE"):
            source = ROOT / "LICENSE" if name == "LICENSE" else ADDON / name
            entry = ZipInfo("WOWBook/" + name)
            entry.compress_type = ZIP_DEFLATED
            zip_file.writestr(entry, source.read_bytes())
    options.output_dir.mkdir(parents=True, exist_ok=True)
    destination = options.output_dir / f"WOWBook-{version[1]}.zip"
    destination.write_bytes(archive.getvalue())
    print(destination.resolve())


if __name__ == "__main__":
    main()
