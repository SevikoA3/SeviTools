import json
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

reference_dir = Path(
    os.environ.get("GTCRN_REFERENCE_DIR", "tests/fixtures/ai/gtcrn")
)


def read_reference(name):
    command = [
        "ffmpeg",
        "-v",
        "error",
        "-f",
        "f32le",
        "-ar",
        "48000",
        "-ac",
        "1",
        "-i",
        str(reference_dir / f"{name}.f32"),
        "-ar",
        "16000",
        "-f",
        "f32le",
        "-",
    ]
    samples = subprocess.check_output(command)
    return np.frombuffer(samples, dtype="<f4")


with wave.open(sys.argv[1], "rb") as output_file:
    rate = output_file.getframerate()
    channels = output_file.getnchannels()
    output = (
        np.frombuffer(
            output_file.readframes(output_file.getnframes()), dtype="<i2"
        ).astype(np.float32)
        / 32768
    )

start_sample = round(float(sys.argv[2]) * 16000) if len(sys.argv) > 2 else 0
end_sample = round(float(sys.argv[3]) * 16000) if len(sys.argv) > 3 else None
clean = read_reference("clean")[start_sample:end_sample]
noisy = read_reference("noisy")[start_sample:end_sample]
assert len(output) == len(clean), (len(output), len(clean))
sample_count = len(output)


def signal_to_distortion_ratio(samples):
    scaled_reference = np.dot(clean, samples) / np.dot(clean, clean) * clean
    error = samples - scaled_reference
    return float(
        10
        * np.log10(
            np.dot(scaled_reference, scaled_reference) / np.dot(error, error)
        )
    )


quiet_sample_count = min(12000, 16000 - start_sample)
noisy_score = signal_to_distortion_ratio(noisy)
enhanced_score = signal_to_distortion_ratio(output)
alignment = max(
    range(-512, 513),
    key=lambda offset: np.dot(
        clean[512:-512], output[512 + offset : sample_count - 512 + offset]
    ),
)
result = {
    "rate": rate,
    "channels": channels,
    "frames": len(output),
    "noisySISDR": noisy_score,
    "enhancedSISDR": enhanced_score,
    "improvementDb": enhanced_score - noisy_score,
    "quietInputRMS": float(np.sqrt(np.mean(noisy[:quiet_sample_count] ** 2))),
    "quietOutputRMS": float(np.sqrt(np.mean(output[:quiet_sample_count] ** 2))),
    "shiftSamples": int(alignment),
}

assert np.isfinite(output).all()
assert result["improvementDb"] > 4
assert result["quietOutputRMS"] < result["quietInputRMS"] * 0.2
assert abs(result["shiftSamples"]) <= 1

Path("validation/gtcrn-output.json").write_text(
    json.dumps(result, indent=2) + "\n"
)
print(json.dumps(result))
