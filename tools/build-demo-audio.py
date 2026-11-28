"""Regenerate the two original English demo books with eSpeak NG and FFmpeg."""

from argparse import ArgumentParser
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import wave


DEMOS = Path(__file__).resolve().parents[1] / "addon" / "WOWBook" / "Demos"
STORIES = (
    "Every night the lantern keeper climbed the hill and lit the last lamp. One evening she found a small "
    "envelope tucked beneath the glass. Inside was a photograph of a ship, and a note. I saw your light "
    "again last winter. I had meant to tell you, but I did not know your name. She kept the photograph on her desk.",
    "On the day the river came to town, Ada folded her map and put it in her coat. It showed streets, bridges, "
    "and places to buy fresh bread. It did not show the stream now running through the bakery. She borrowed "
    "a pencil and drew the new river in blue. By supper, a neighbour had added three places to cross.",
)


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--espeak", default="espeak-ng")
    parser.add_argument("--data-parent", type=Path)
    args = parser.parse_args()
    espeak = [args.espeak]
    if args.data_parent:
        espeak.append(f"--path={args.data_parent.resolve()}")
    with TemporaryDirectory(prefix="wowbook-demo-") as temp:
        raw = str(Path(temp) / "voice.wav")
        padded = str(Path(temp) / "padded.wav")
        for number, story in enumerate(STORIES, 1):
            directory = DEMOS / f"{number:032d}" / "Audio"
            directory.mkdir(parents=True, exist_ok=True)
            subprocess.run([*espeak, "-v", "en", "-s", "145", "-w", raw, story], check=True)
            with wave.open(raw, "rb") as voice:
                speed = max(1.0, voice.getnframes() / voice.getframerate() / 29.3)
            ffmpeg("-i", raw, "-af", f"atempo={speed:.6f},apad", "-t", "30", "-ac", "1", "-ar", "24000", padded)
            for index in range(6):
                ffmpeg("-ss", str(index * 5), "-i", padded, "-t", "5", "-c:a", "libvorbis", "-q:a", "4",
                       str(directory / f"{index:06d}.ogg"))


if __name__ == "__main__":
    main()
