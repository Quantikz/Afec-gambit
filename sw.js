/* Gambit service worker: the app works offline after the first visit.
   Same-origin files: stale-while-revalidate. Library files from CDNs (voice runtime, fonts): cache first.
   Bump V when you ship a new build so old files are dropped. The big voice model is cached by the page itself (Cache API 'gambit-voice-v1'). */
const V='gambit-v5',CDN=['cdnjs.cloudflare.com','cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
const SHELL=['./','index.html','chess.js','stockfish-19-lite-single.js','stockfish-19-lite-single.wasm','tts-worker.js','vendor/ort.wasm.min.js','vendor/piper-phonemize.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!=='gambit-voice-v1').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.pathname.indexOf('/engine/')>=0)return;
  if(u.origin===location.origin){
    e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(r,{ignoreSearch:true});
      const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}).catch(()=>null);
      if(hit){net.catch(()=>{});return hit}
      return (await net)||(r.mode==='navigate'?c.match('index.html'):Response.error())}))
  }else if(CDN.includes(u.hostname)){
    e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(r);if(hit)return hit;
      try{const res=await fetch(r);if(res.ok||res.type==='opaque')c.put(r,res.clone());return res}catch(err){return Response.error()}}))}});
