// Appended inside the verified runtime's message handler, not a standalone module.
await initialized;
if(!Number.isFinite(data.rate)||data.rate<8000||data.rate>192000||!data.samples.length||data.samples.length/data.rate>180)throw Error('Speech audio must be 0–180 seconds at 8–192 kHz.');
for(const value of data.samples)if(!Number.isFinite(value))throw Error('Speech PCM data is invalid.');
const denoiser=createOfflineSpeechDenoiser(Module);
let enhancedAudio;
try{enhancedAudio=denoiser.run(data.samples,data.rate);}finally{denoiser.free();}
if(enhancedAudio.sampleRate!==16000)throw Error('GTCRN returned an unexpected sample rate.');
const frames=Math.round(data.samples.length/data.rate*16000);
if(Math.abs(enhancedAudio.samples.length-frames)>512)throw Error('GTCRN output duration is outside the allowed tolerance.');
if(!Number.isFinite(data.in)||!Number.isFinite(data.out)||data.in<0||data.out<=data.in||data.out>data.samples.length/data.rate+1/16000)throw Error('GTCRN trim range is invalid.');
function wav(from,to){
const count=to-from;
const bytes=new ArrayBuffer(44+count*2),view=new DataView(bytes),text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i));};
text(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,count*2,true);
for(let i=0;i<count;i++){const v=enhancedAudio.samples[from+i]??0;if(!Number.isFinite(v))throw Error('GTCRN returned invalid PCM data.');view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,v))*32767),true);}
return new Blob([bytes],{type:'audio/wav'});}
const from=Math.min(frames,Math.round(data.in*16000)),to=Math.min(frames,Math.round(data.out*16000));
postMessage({sourceWav:wav(0,frames),wav:wav(from,to),seconds:(to-from)/16000,totalMs:performance.now()-begin});
}catch(e){postMessage({error:e instanceof Error?e.message:String(e)});}};
