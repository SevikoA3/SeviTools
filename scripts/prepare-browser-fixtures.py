"""Create ignored synthetic browser-test inputs without replacing local files.

Requires ffmpeg. Small image/video/audio inputs and independent AI quality
references live in Git; generated outputs and large stress inputs do not.
"""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

for relative in [
    "tests/fixtures/large-mix.wav",
    "validation/resource-fixtures/long.wav",
]:
    target = ROOT / relative
    if target.exists():
        continue
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        "ffmpeg", "-n", "-v", "error", "-f", "lavfi", "-i",
        "sine=frequency=440:sample_rate=48000:duration=180",
        "-ac", "2", "-c:a", "pcm_s16le", str(target),
    ], check=True)
    print(f"Prepared {relative}")
