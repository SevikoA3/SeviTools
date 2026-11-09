import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
const root=path.resolve('validation/models/birefnet'),network=[],progress=[];
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});const page=await browser.newPage();
const worker=`importScripts('/ort.wasm.min.js');
onmessage=async()=>{let session;try{
const begin=performance.now();ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=self.location.origin+'/';
const bytes=await(await fetch('/model.onnx')).arrayBuffer();postMessage({progress:'creating session'});
session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'basic',executionMode:'sequential'});const loaded=performance.now();postMessage({progress:'session ready',loadMs:loaded-begin});
const image=await createImageBitmap(await(await fetch('/fixture.png')).blob()),canvas=new OffscreenCanvas(512,512),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,512,512);image.close();const rgba=ctx.getImageData(0,0,512,512).data,chw=new Float32Array(3*512*512),mean=[.485,.456,.406],std=[.229,.224,.225];for(let i=0;i<512*512;i++)for(let c=0;c<3;c++)chw[c*512*512+i]=(rgba[4*i+c]/255-mean[c])/std[c];
const runs=[];let alpha;
for(let i=0;i<2;i++){const at=performance.now();const tensor=new ort.Tensor('float32',chw,[1,3,512,512]),out=await session.run({input_image:tensor});const result=out.output_image;if(!result)throw Error('Unexpected output names '+Object.keys(out));const values=result.data;alpha=Float32Array.from(values,v=>1/(1+Math.exp(-v)));runs.push({ms:performance.now()-at,dims:result.dims,samples:[alpha[110*512+200],alpha[330*512+240],alpha[10*512+10],alpha[200*512+500]]});tensor.dispose();for(const t of Object.values(out))t.dispose();postMessage({progress:'inference complete',run:runs.at(-1)});}
const output=ctx.getImageData(0,0,512,512);for(let i=0;i<alpha.length;i++)output.data[4*i+3]=Math.round(alpha[i]*255);ctx.putImageData(output,0,0);const png=await(await canvas.convertToBlob({type:'image/png'})).arrayBuffer();await session.release();session=undefined;postMessage({loadMs:loaded-begin,runs,png},[png]);
}catch(e){postMessage({error:String(e),stack:e.stack});}finally{await session?.release();}};`;
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');network.push({path:u.pathname,method:req.method});
 if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self';script-src 'self' 'wasm-unsafe-eval';worker-src 'self';connect-src 'self'"});return res.end('<!doctype html><title>Local ONNX probe</title>');}
 if(u.pathname==='/probe.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(worker);}
 const files={'/model.onnx':path.join(root,'birefnet_lite_512_fp16w.onnx'),'/fixture.png':path.resolve(process.env.BIREFNET_IMAGE||'validation/models/mirage/astronaut.png')};
 const file=files[u.pathname]|| (['ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'].includes(u.pathname.slice(1))?path.join(root,'runtime/package/dist',u.pathname.slice(1)):null);
 if(!file){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':u.pathname.endsWith('.js')||u.pathname.endsWith('.mjs')?'text/javascript':u.pathname.endsWith('.wasm')?'application/wasm':'application/octet-stream'});createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.exposeFunction('recordProgress',p=>{progress.push(p);console.log(JSON.stringify(p));});
 const result=await page.evaluate(()=>new Promise((resolve,reject)=>{const w=new Worker('/probe.js'),timer=setTimeout(()=>{w.terminate();resolve({error:'Probe exceeded 90 seconds'});},90000);w.onmessage=e=>{if(e.data.progress){void window.recordProgress(e.data);return;}clearTimeout(timer);if(e.data.png)e.data.png=Array.from(new Uint8Array(e.data.png));w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(timer);w.terminate();reject(Error(e.message));};w.postMessage({});}));
 const name=path.basename(process.env.BIREFNET_IMAGE||'astronaut.png','.png');if(result.png){await writeFile(path.join(root,`${name}-alpha.png`),Buffer.from(result.png));delete result.png;}
 const report={scope:'Isolated pinned 512 CPU WASM probe, not app integration, whole browser memory or quality certification.',...result,progress,network};await writeFile(path.resolve(`validation/birefnet-probe-${name}.json`),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(result.error)process.exitCode=1;
}finally{await browser.close();server.closeAllConnections();server.close();}
