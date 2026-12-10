/* Gambit coach voice: Piper neural TTS running fully on the device.
   espeak-ng (WASM) turns text into phoneme ids, then a VITS voice model runs in onnxruntime-web (WASM).
   Piper is MIT licensed; the voice model (LJ Speech, public domain) is downloaded by the page and handed to this worker. */
const ORT_BASE='https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PH_BASE='https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
let sess=null,cfg=null,phon=null,lineCb=null,minGen=0,chain=Promise.resolve();
const IS_WORKER=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope;
async function phonemize(text){
  if(!phon){phon=await createPiperPhonemize({print:l=>{if(lineCb)lineCb(l)},printErr:()=>{},
    locateFile:u=>u.endsWith('.wasm')?(self.PH_WASM||PH_BASE+'.wasm'):u.endsWith('.data')?(self.PH_DATA||PH_BASE+'.data'):u})}
  const ids=[];lineCb=l=>{try{const j=JSON.parse(l);if(j.phoneme_ids)ids.push(...j.phoneme_ids)}catch(e){}};
  phon.callMain(['-l',cfg.espeak.voice,'--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data']);
  lineCb=null;return ids}
async function synth(text,rate){
  const ids=await phonemize(text);if(!ids.length)return null;
  const inf=cfg.inference,feeds={input:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),input_lengths:new ort.Tensor('int64',BigInt64Array.from([BigInt(ids.length)])),
    scales:new ort.Tensor('float32',Float32Array.from([inf.noise_scale,inf.length_scale/(rate||1),inf.noise_w]))};
  if(cfg.num_speakers>1)feeds.sid=new ort.Tensor('int64',BigInt64Array.from([0n]));
  const out=await sess.run(feeds);return out.output.data}
async function init(model,config){
  cfg=config;if(IS_WORKER){importScripts('vendor/ort.wasm.min.js','vendor/piper-phonemize.js')}
  ort.env.wasm.wasmPaths=self.ORT_BASE||ORT_BASE;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
  sess=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  await synth('Ready.',1)}
if(IS_WORKER){
  onmessage=e=>{const m=e.data;
    if(m.t==='init'){init(m.model,m.cfg).then(()=>postMessage({t:'ready'}),err=>postMessage({t:'fail',msg:String(err&&err.message||err)}))}
    else if(m.t==='cancel'){minGen=Math.max(minGen,m.gen)}
    else if(m.t==='say'){chain=chain.then(async()=>{if(m.gen<minGen)return;try{const pcm=await synth(m.text,m.rate);if(m.gen<minGen)return;postMessage({t:'pcm',gen:m.gen,last:m.last,pcm,sr:cfg.audio.sample_rate},pcm?[pcm.buffer]:[])}catch(err){postMessage({t:'fail',msg:String(err&&err.message||err),gen:m.gen})}})}}
}else{globalThis.__piper={init,synth,setCfg:c=>{cfg=c}}}
