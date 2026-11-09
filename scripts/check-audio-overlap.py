"""Independent ffmpeg/NumPy overlap oracle. Does not import application mixer code."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
F = ROOT / 'tests/fixtures'
RATE = 48000

def pcm(file):
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',str(file),'-af','pan=mono|c0=c0','-f','f32le','-ar',str(RATE),'pipe:1'])
    return np.frombuffer(raw,dtype='<f4')

def envelope(count, fade_in, fade_out):
    t = np.arange(count,dtype=np.float64)/RATE
    return np.minimum(1, np.minimum(t/fade_in if fade_in else 1, (count/RATE-t)/fade_out if fade_out else 1))

voice = pcm(F/'voice.wav')
if '--video' not in sys.argv:
    raw = subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=18','-f','f32le','pipe:1'])
    tone = np.frombuffer(raw,dtype='<f4')
    expected = np.zeros(23*RATE)
    expected[5*RATE:23*RATE] = tone*.25*envelope(len(tone),1,2)
    muted_reference = expected.copy()
    trimmed = voice[RATE//2:11*RATE//2]
    expected[12*RATE:17*RATE] += trimmed*.5*envelope(len(trimmed),.5,.5)
    output, muted = pcm(F/'overlap.wav'), pcm(F/'overlap-muted.wav')
    assert len(output) == len(expected) == len(muted)
    error = float(np.max(np.abs(output-expected)))
    mute_error = float(np.max(np.abs(muted-muted_reference)))
    assert error <= 1/32768 and mute_error <= 1/32768
    result = {'wav': {'seconds':len(output)/RATE, 'max_sample_error':error, 'muted_max_sample_error':mute_error,
                      'overlap_seconds':[12,17], 'silence_peak':float(np.max(np.abs(output[:5*RATE])))}}
else:
    source, output = pcm(F/'video.mp4'), pcm(F/'overlap-video.webm')
    expected = np.zeros(23*RATE)
    expected[5*RATE:23*RATE] = source[:18*RATE]*.5
    expected[12*RATE:18*RATE] += voice*.25
    assert abs(len(output)-len(expected)) < RATE*.1
    count=min(len(output),len(expected))
    a=expected[7*RATE:11*RATE]; b=output[7*RATE:11*RATE]
    ratio=float(np.dot(a,b)/np.dot(a,a))
    rmse=float(np.sqrt(np.mean((output[:count]-expected[:count])**2)))
    overlap_rmse=float(np.sqrt(np.mean((output[12*RATE:18*RATE]-expected[12*RATE:18*RATE])**2)))
    # Opus is lossy, but duplication would produce an amplitude ratio near 2,
    # and a missing track creates an error much larger than these codec margins.
    assert .95 < ratio < 1.05 and rmse < .005 and overlap_rmse < .005, (ratio,rmse,overlap_rmse)
    result={'video':{'source_only_amplitude_ratio':ratio,'full_rmse':rmse,'overlap_rmse':overlap_rmse,'seconds':len(output)/RATE}}

name='audio-overlap-video.json' if '--video' in sys.argv else 'audio-overlap-wav.json'
(ROOT/'validation'/name).write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
