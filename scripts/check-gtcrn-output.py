import os,sys,subprocess,json,wave
from pathlib import Path
import numpy as np
p=Path(os.environ.get('GTCRN_REFERENCE_DIR', 'tests/fixtures/ai/gtcrn'))
def reference(name):
 return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-f','f32le','-ar','48000','-ac','1','-i',str(p/(name+'.f32')),'-ar','16000','-f','f32le','-']),dtype='<f4')
with wave.open(sys.argv[1],'rb') as f:
 rate=f.getframerate();channels=f.getnchannels();out=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float32)/32768
start=round(float(sys.argv[2])*16000) if len(sys.argv)>2 else 0
end=round(float(sys.argv[3])*16000) if len(sys.argv)>3 else None
clean=reference('clean')[start:end];noisy=reference('noisy')[start:end];assert len(out)==len(clean),(len(out),len(clean));n=len(out)
def sisdr(z):
 s=np.dot(clean,z)/np.dot(clean,clean)*clean
 return float(10*np.log10(np.dot(s,s)/np.dot(z-s,z-s)))
quiet=min(12000,16000-start)
result={'rate':rate,'channels':channels,'frames':len(out),'noisySISDR':sisdr(noisy),'enhancedSISDR':sisdr(out),'improvementDb':sisdr(out)-sisdr(noisy),'quietInputRMS':float(np.sqrt(np.mean(noisy[:quiet]**2))),'quietOutputRMS':float(np.sqrt(np.mean(out[:quiet]**2))),'shiftSamples':int(max(range(-512,513),key=lambda k:np.dot(clean[512:-512],out[512+k:n-512+k])))}
assert np.isfinite(out).all();assert result['improvementDb']>4;assert result['quietOutputRMS']<result['quietInputRMS']*.2;assert abs(result['shiftSamples'])<=1
Path('validation/gtcrn-output.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
