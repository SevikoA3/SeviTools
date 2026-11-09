import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const root=path.resolve('validation/models/gtcrn'),stem='sherpa-onnx-wasm-main-speech-enhancement',network=[];
execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i',"flite=text='Local speech processing should keep the voice clear and reduce the background noise. This is an independent speech quality fixture.':voice=slt",'-ar','48000','-ac','2',path.join(root,'clean.wav')]);
execFileSync('python3',['-c',`import wave,numpy as np
from pathlib import Path
p=Path(${JSON.stringify(root)})
with wave.open(str(p/'clean.wav'),'rb') as f:r=f.getframerate();x=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').reshape(-1,2).astype(np.float32)/32768
x=np.pad(x,((r,2*r),(0,0)));n=np.random.default_rng(92).normal(0,.025,x.shape[0]).astype(np.float32);y=np.clip(x+n[:,None],-1,1);(p/'noisy.f32').write_bytes(y.mean(axis=1).astype('<f4').tobytes());(p/'clean.f32').write_bytes(x.mean(axis=1).astype('<f4').tobytes())
with wave.open(str(p/'noisy.wav'),'wb') as f:f.setnchannels(2);f.setsampwidth(2);f.setframerate(r);f.writeframes((y*32767).astype('<i2').tobytes())
`]);
const runtime=await readFile(path.join(root,stem+'.js'),'utf8'),adapter=await readFile(path.join(root,'sherpa-onnx-speech-enhancement.js'),'utf8');
const worker=`onmessage=async({data})=>{try{const begin=performance.now();let ready,fail;const initialized=new Promise((r,j)=>{ready=r;fail=j});self.fetch=()=>{throw Error('Unexpected inference network')};var Module={wasmBinary:data.wasm,getPreloadedPackage:()=>data.model,onRuntimeInitialized:()=>ready(),onAbort:e=>fail(Error(e))};\n${runtime}\n${adapter}\nawait initialized;const loaded=performance.now();const denoiser=createOfflineSpeechDenoiser(Module);const runs=[];let enhancedAudio;for(let i=0;i<2;i++){const t=performance.now();enhancedAudio=denoiser.run(data.samples,48000);runs.push({ms:performance.now()-t,sampleRate:enhancedAudio.sampleRate,length:enhancedAudio.samples.length});}denoiser.free();postMessage({loadMs:loaded-begin,runs,samples:enhancedAudio.samples},[enhancedAudio.samples.buffer]);}catch(e){postMessage({error:String(e),stack:e.stack});}};`;
const server=createServer((req,res)=>{network.push(req.url);if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>GTCRN local probe</title>');}else if(req.url==='/worker.js'){res.setHeader('Content-Type','text/javascript');res.end(worker);}else{const files={'/wasm':stem+'.wasm','/model':stem+'.data','/samples':'noisy.f32'};if(!files[req.url]){res.writeHead(404);res.end();return;}createReadStream(path.join(root,files[req.url])).pipe(res);}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
try{const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/`);const result=await page.evaluate(async()=>{const [wasm,model,samples]=await Promise.all(['/wasm','/model','/samples'].map(async u=>await(await fetch(u)).arrayBuffer()));return await new Promise((resolve,reject)=>{const w=new Worker('/worker.js'),timer=setTimeout(()=>{w.terminate();reject(Error('GTCRN probe timed out'));},30000);w.onmessage=e=>{clearTimeout(timer);const d=e.data;if(d.samples)d.samples=Array.from(d.samples);w.terminate();resolve(d);};w.onerror=e=>{clearTimeout(timer);w.terminate();reject(Error(e.message));};w.postMessage({wasm,model,samples:new Float32Array(samples)},[wasm,model,samples]);});});
if(result.samples){await writeFile(path.join(root,'enhanced.f32'),Buffer.from(new Float32Array(result.samples).buffer));delete result.samples;}
const report={...result,network,scope:'Real pinned Sherpa/GTCRN, stereo speech downmixed to mono at 48k then runtime resampled to 16k; isolated probe, not app acceptance.'};await writeFile(path.resolve('validation/gtcrn-probe.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(result.error)process.exitCode=1;
}finally{await browser.close();server.closeAllConnections();server.close();}
