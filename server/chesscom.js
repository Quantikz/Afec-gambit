/* Chess.com public game archives (https://api.chess.com/pub), read-only, for browsers that cannot reach it directly.
   One request at a time (Chess.com asks for serial access), small cache, only fixed URL shapes: never an open proxy. */
'use strict';
const BASE=process.env.CC_BASE||'https://api.chess.com/pub/player/',UA='AfecGambit/1.2 (+https://gambit.playtraderscity.com)';
const USER=/^[a-z0-9_-]{2,25}$/;
const cache=new Map();let chain=Promise.resolve(),waiting=0;
const err=(code,m)=>{const e=new Error(m);e.http=code;return e};
function put(k,v,ttl){cache.delete(k);cache.set(k,{v,until:Date.now()+ttl});while(cache.size>120)cache.delete(cache.keys().next().value)}
async function raw(path){
  for(let t=0;;t++){let r;try{r=await fetch(BASE+path,{headers:{'user-agent':UA,accept:'application/json'},signal:AbortSignal.timeout(20000)})}catch(e){throw err(502,'Chess.com did not answer. Try again.')}
    if(r.status===429&&t<2){await new Promise(z=>setTimeout(z,2000*(t+1)));continue}
    if(r.status===404||r.status===410)throw err(404,'No Chess.com player with that username.');
    if(!r.ok)throw err(502,'Chess.com refused the request ('+r.status+').');
    return r.json()}}
function get(path,ttl,map){const h=cache.get(path);if(h&&h.until>Date.now())return Promise.resolve(h.v);
  if(waiting>=20)return Promise.reject(err(503,'Too many imports right now. Try again in a minute.'));waiting++;
  const p=chain.then(async()=>{const h2=cache.get(path);if(h2&&h2.until>Date.now())return h2.v;const v=map(await raw(path));put(path,v,ttl);return v}).finally(()=>{waiting--});
  chain=p.catch(()=>{});return p}
/* keep only what the app uses; clock comments make up most of an archive */
const clocks=p=>(p.match(/%clk [\d:.]+/g)||[]).slice(0,400).map(x=>{const q=x.slice(5).split(':').map(Number);return Math.round((q[0]*3600+q[1]*60+q[2])*10)/10});
function slim(j){return {games:(j.games||[]).map(g=>({url:g.url,clk:clocks(String(g.pgn||'')),pgn:String(g.pgn||'').replace(/\{[^}]*\}/g,'').replace(/\d+\.\.\.\s*/g,'').replace(/[ \t]+/g,' '),time_control:g.time_control,time_class:g.time_class,rules:g.rules,rated:g.rated,end_time:g.end_time,accuracies:g.accuracies,
  white:{username:g.white&&g.white.username,rating:g.white&&g.white.rating,result:g.white&&g.white.result},black:{username:g.black&&g.black.username,rating:g.black&&g.black.rating,result:g.black&&g.black.result}}))}}
/* path after /mp/api/chesscom/ : <user>/stats | <user>/games/archives | <user>/games/YYYY/MM */
async function handle(p){const m=/^([a-z0-9_-]+)\/(stats|games\/archives|games\/(20\d\d)\/(0[1-9]|1[0-2]))$/.exec(p.toLowerCase());
  if(!m||!USER.test(m[1]))throw err(400,'That is not a Chess.com username.');
  if(m[2]==='stats')return get(m[1]+'/stats',600e3,j=>j);
  if(!m[3])return get(m[1]+'/games/archives',300e3,j=>({archives:j.archives||[]}));
  const now=new Date(),past=+m[3]*12+ +m[4]<now.getUTCFullYear()*12+now.getUTCMonth()+1;
  return get(m[1]+'/'+m[2],past?6*3600e3:300e3,slim)}
module.exports={handle,slim};
