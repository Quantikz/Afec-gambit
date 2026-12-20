#!/usr/bin/env node
/* Afec Gambit engine service: native Stockfish behind a small HTTP JSON API. No dependencies.
   POST /engine/analyse  {fen, movetime and/or depth (or nodes), multipv, elo, searchmoves, newgame, style}  ->  best move, score, pv, lines
   GET  /engine/health   ->  status of the engine pool
   Safe by design: strict input validation, per-client rate limit, bounded queue, low CPU priority,
   and a watchdog that kills and restarts a stuck engine and retries the job once. */
'use strict';
const http=require('http'),{spawn}=require('child_process'),path=require('path'),fs=require('fs');
const {Chess}=require('../chess.js');
const CFG={port:+process.env.PORT||3040,host:'127.0.0.1',
  bin:process.env.SF_BIN||(['stockfish19','stockfish18','stockfish17'].map(n=>'/opt/afec-gambit/bin/'+n).find(p=>fs.existsSync(p))||'/opt/afec-gambit/bin/stockfish17'),
  pool:+process.env.POOL||2,hashMb:+process.env.HASH_MB||32,
  cpus:process.env.CPUS||'2,3',nice:process.env.NICE||'15',          // low priority, pinned to two cores
  maxMovetime:3000,maxDepth:22,maxNodes:3e6,maxMultipv:12,defaultMovetime:700,
  maxQueue:24,queueWaitMs:8000,rateBurst:12,ratePerSec:2.5,maxInflightPerIp:3,
  origins:(process.env.ORIGINS||'https://gambit.playtraderscity.com,https://quantikz.github.io,http://localhost:8000,http://127.0.0.1:8000').split(',')};
const log=(...a)=>console.log(new Date().toISOString(),...a);
const FEN_RE=/^[pnbrqkPNBRQK1-8\/]+ [wb] (-|[KQkq]{1,4}) (-|[a-h][36]) \d{1,3} \d{1,4}$/;
const STYLES=new Set(['aggressive','conservative','balanced']);
const PVAL={p:1,n:3,b:3,r:5,q:9,k:0};
const CENTER_SQ=new Set(['d4','e4','d5','e5','c4','f4','c5','f5','d3','e3','d6','e6','c3','f3','c6','f6']);
const sqXY=s=>[s.charCodeAt(0)-97,+s[1]-1];
const scoreCp=s=>!s?0:s.type==='mate'?(s.value>0?10000-s.value:-10000-s.value):s.value;
function pickStyledMove(fen,lines,style){
  if(!style||style==='balanced'||!Array.isArray(lines)||lines.length<2)return null;
  const top=scoreCp(lines[0].score);
  if(top<=-9000)return lines[0];
  const base=new Chess(fen),turn=base.turn(),opp=turn==='w'?'b':'w';
  let ek=null,ok=null;
  base.board().forEach((row,ri)=>row.forEach((p,fi)=>{
    if(p&&p.type==='k'){const xy=[fi,7-ri];if(p.color===opp)ek=xy;else ok=xy}}));
  const margin=style==='aggressive'?110:80;
  let bestLine=lines[0],bestRank=-1e9;
  for(const l of lines){
    const u=l.pv&&l.pv[0];if(!u)continue;
    const sc=scoreCp(l.score),drop=top-sc;
    if(top>=9000){if(sc<9000)continue}
    else if(drop>margin)continue;
    const ch=new Chess(fen);
    const m=ch.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
    if(!m)continue;
    const fxy=sqXY(m.from),txy=sqXY(m.to);
    const enemyHalf=turn==='w'?txy[1]>=4:txy[1]<=3;
    let bonus=0;
    if(style==='aggressive'){
      if(ch.in_checkmate())bonus+=500;
      else if(ch.in_check())bonus+=75;
      if(m.captured)bonus+=35+(PVAL[m.captured]||1)*6;
      if(m.promotion)bonus+=60;
      if(ek){
        const d0=Math.max(Math.abs(fxy[0]-ek[0]),Math.abs(fxy[1]-ek[1]));
        const d1=Math.max(Math.abs(txy[0]-ek[0]),Math.abs(txy[1]-ek[1]));
        if(d1<d0)bonus+=Math.min(36,(d0-d1)*18);
      }
      if(m.piece==='p'){
        const bigPush=Math.abs(txy[1]-fxy[1])===2;
        if(enemyHalf){bonus+=26;if(ek&&Math.abs(txy[0]-ek[0])<=2)bonus+=18}
        else if(bigPush){bonus+=18;if(ek&&Math.abs(txy[0]-ek[0])<=2)bonus+=10}
      }else if(m.piece!=='k'&&enemyHalf){bonus+=28}
      if(m.flags.includes('k')||m.flags.includes('q'))bonus-=8;
    }else{
      if(m.flags.includes('k')||m.flags.includes('q'))bonus+=70;
      if(!m.captured&&!ch.in_check())bonus+=28;
      if(CENTER_SQ.has(m.to))bonus+=20;
      if((m.piece==='n'||m.piece==='b')&&(fxy[1]===0||fxy[1]===7))bonus+=22;
      if(m.piece==='p'&&!m.captured&&txy[0]>=2&&txy[0]<=4)bonus+=14;
      if(m.piece==='p'&&ok&&Math.abs(txy[0]-ok[0])<=1&&Math.abs(txy[1]-ok[1])<=2&&(txy[0]>=5||txy[0]<=2))bonus-=28;
      if(m.piece==='q'&&!m.captured&&enemyHalf)bonus-=22;
      if(m.captured)bonus-=10;
      if(ch.in_check())bonus-=12;
    }
    const rank=bonus-drop*(style==='aggressive'?0.65:0.75);
    if(rank>bestRank){bestRank=rank;bestLine=l}
  }
  return bestLine;
}
/* ---- engine process wrapper ---- */
class Eng{
  constructor(id){this.id=id;this.job=null;this.ready=false;this.dead=false;this.buf='';this.start()}
  start(){this.ready=false;this.dead=false;this.buf='';this.version='';
    const args=['-n',CFG.nice,'taskset','-c',CFG.cpus,CFG.bin];
    const p=spawn('nice',args,{stdio:['pipe','pipe','ignore']});this.p=p;this.killing=false;
    p.stdout.on('data',d=>{if(this.p===p)this.onData(d)});
    p.on('error',e=>{if(this.p===p){log('engine',this.id,'spawn error',e.message);this.onDead()}});
    p.on('exit',()=>{if(this.p===p&&!this.killing)this.onDead()});
    this.send('uci');this.send('setoption name Threads value 1');this.send('setoption name Hash value '+CFG.hashMb);this.send('isready');
    this.initTimer=setTimeout(()=>{if(!this.ready){log('engine',this.id,'init timeout');this.restart()}},10000)}
  send(c){try{this.p.stdin.write(c+'\n')}catch(e){}}
  kill(){this.killing=true;clearTimeout(this.initTimer);clearTimeout(this.wd);try{this.p.kill('SIGKILL')}catch(e){}}
  restart(){this.kill();const j=this.job;this.job=null;this.ready=false;setTimeout(()=>{this.start();pump()},j?0:500);if(j)retry(j,'engine restarted')}
  onDead(){if(this.dead)return;this.dead=true;log('engine',this.id,'died');const j=this.job;this.job=null;this.kill();setTimeout(()=>{this.start();pump()},1000);if(j)retry(j,'engine died')}
  onData(d){this.buf+=d;let i;while((i=this.buf.indexOf('\n'))>=0){const l=this.buf.slice(0,i).trim();this.buf=this.buf.slice(i+1);this.line(l)}}
  line(l){
    if(l.startsWith('id name '))this.version=l.slice(8);
    if(l==='readyok'){if(!this.ready){this.ready=true;clearTimeout(this.initTimer);pump()}else if(this.job&&this.job.stage==='sync'){this.job.stage='go';this.job.cmds.forEach(c=>this.send(c))}return}
    const j=this.job;if(!j||j.stage!=='go')return;
    if(l.startsWith('info')&&l.includes(' pv ')&&!/lowerbound|upperbound/.test(l)){const m=l.match(/depth (\d+).*? multipv (\d+) score (cp|mate) (-?\d+).*? nodes (\d+) nps (\d+).*? pv (.+)$/);
      if(m){const mp=+m[2];j.lines[mp]={multipv:mp,depth:+m[1],score:{type:m[3],value:+m[4]},nodes:+m[5],nps:+m[6],pv:m[7].split(' ').slice(0,16)}}}
    else if(l.startsWith('bestmove')){clearTimeout(this.wd);const p=l.split(' ');const lines=Object.values(j.lines).sort((a,b)=>a.multipv-b.multipv);this.job=null;
      let bestmove=p[1]==='(none)'?null:p[1],chosen=lines[0]||null,stylePick=false;
      if(j.opts.style&&j.opts.style!=='balanced'&&lines.length>=2){
        const st=pickStyledMove(j.opts.fen,lines,j.opts.style);
        if(st&&st.pv&&st.pv[0]){chosen=st;stylePick=st.pv[0]!==bestmove;bestmove=st.pv[0]}
      }
      j.done({ok:true,bestmove,ponder:p[3]||null,depth:chosen?chosen.depth:0,score:chosen?chosen.score:null,nodes:lines[0]?lines[0].nodes:0,nps:lines[0]?lines[0].nps:0,pv:chosen?chosen.pv:[],lines,style:j.opts.style||'balanced',stylePick,ms:Date.now()-j.t0,engine:this.version});pump()}}
  run(j){this.job=j;j.stage='sync';j.lines={};j.t0=Date.now();const o=j.opts,c=[];
    if(o.newgame)c.push('ucinewgame');
    c.push('setoption name MultiPV value '+o.multipv);
    if(o.elo){c.push('setoption name UCI_LimitStrength value true','setoption name UCI_Elo value '+o.elo)}else c.push('setoption name UCI_LimitStrength value false');
    c.push('position fen '+o.fen,'go '+(o.depth?'depth '+o.depth+' ':'')+(o.movetime?'movetime '+o.movetime:o.depth?'':'nodes '+o.nodes)+(o.search?' searchmoves '+o.search.join(' '):''));
    j.cmds=c;this.send('isready');
    const limit=(o.movetime||(o.depth?9000:6000))+3000;                                        // watchdog
    this.wd=setTimeout(()=>{log('engine',this.id,'watchdog fired');this.restart()},limit)}}
const engines=[];const queue=[];
const idle=()=>engines.find(e=>e.ready&&!e.job&&!e.dead);
function pump(){while(queue.length){const e=idle();if(!e)return;const j=queue.shift();if(j.cancelled)continue;clearTimeout(j.qt);e.run(j)}}
function retry(j,why){if(j.tries>=1){j.done({ok:false,status:504,error:'engine timeout'});return}j.tries++;log('retrying job:',why);queue.unshift(j);pump()}
function submit(opts,ip){return new Promise(res=>{
  if(queue.length>=CFG.maxQueue){res({ok:false,status:503,error:'busy, try again shortly'});return}
  const j={opts,ip,tries:0,done:r=>{clearTimeout(j.qt);res(r)}};
  j.qt=setTimeout(()=>{j.cancelled=true;const i=queue.indexOf(j);if(i>=0)queue.splice(i,1);res({ok:false,status:503,error:'busy, try again shortly'})},CFG.queueWaitMs);
  queue.push(j);pump()})}
/* ---- validation ---- */
function validate(b){
  if(!b||typeof b!=='object'||Array.isArray(b))return 'body must be a JSON object';
  if(typeof b.fen!=='string'||b.fen.length>100||!FEN_RE.test(b.fen))return 'invalid fen';
  const ch=new Chess();if(!ch.load(b.fen)||!ch.validate_fen(b.fen).valid)return 'invalid fen';
  if(ch.moves().length===0)return 'position has no legal moves';
  const o={fen:b.fen};const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
  for(const k of ['movetime','depth','nodes','multipv','elo'])if(b[k]!==undefined&&typeof b[k]!=='number')return k+' must be a number';
  /* movetime and depth may be combined: the search stops at whichever limit comes first */
  if(b.movetime!==undefined){if(!int(b.movetime,10,CFG.maxMovetime))return 'movetime must be 10 to '+CFG.maxMovetime;o.movetime=b.movetime}
  if(b.depth!==undefined){if(!int(b.depth,1,CFG.maxDepth))return 'depth must be 1 to '+CFG.maxDepth;o.depth=b.depth}
  if(!o.movetime&&!o.depth){if(b.nodes!==undefined){if(!int(b.nodes,1,CFG.maxNodes))return 'nodes must be 1 to '+CFG.maxNodes;o.nodes=b.nodes}else o.movetime=CFG.defaultMovetime}
  o.multipv=b.multipv===undefined?1:b.multipv;if(!int(o.multipv,1,CFG.maxMultipv))return 'multipv must be 1 to '+CFG.maxMultipv;
  if(b.elo!==undefined){if(!int(b.elo,1320,3190))return 'elo must be 1320 to 3190';o.elo=b.elo}
  if(b.style!==undefined){if(typeof b.style!=='string'||!STYLES.has(b.style))return 'style must be aggressive, conservative, or balanced';o.style=b.style}
  if(b.searchmoves!==undefined){const sm=b.searchmoves;if(!Array.isArray(sm)||sm.length<1||sm.length>4)return 'searchmoves must be 1 to 4 moves';
    const legal=new Set(ch.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')));
    for(const u of sm)if(typeof u!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)||!legal.has(u))return 'searchmoves contains an illegal move';
    o.search=[...new Set(sm)];o.multipv=Math.min(o.multipv,o.search.length)}
  if((o.style==='aggressive'||o.style==='conservative')&&!o.search){o.multipv=Math.max(o.multipv,4)}
  o.newgame=b.newgame===true;return o}
/* ---- rate limit (token bucket per client) ---- */
const buckets=new Map(),inflight=new Map();
function allow(ip){const now=Date.now();let b=buckets.get(ip);if(!b){b={t:CFG.rateBurst,u:now};buckets.set(ip,b)}
  b.t=Math.min(CFG.rateBurst,b.t+(now-b.u)/1000*CFG.ratePerSec);b.u=now;if(b.t<1)return false;b.t-=1;return true}
setInterval(()=>{const now=Date.now();for(const[k,b]of buckets)if(now-b.u>60000)buckets.delete(k)},30000).unref();
/* ---- http ---- */
const clientIp=r=>{const x=r.headers['x-forwarded-for'];return (r.socket.remoteAddress==='127.0.0.1'&&x?x.split(',')[0].trim():r.socket.remoteAddress)||'?'};
function send(res,code,obj,extra){const s=JSON.stringify(obj);res.writeHead(code,Object.assign({'content-type':'application/json; charset=utf-8','cache-control':'no-store','content-length':Buffer.byteLength(s)},extra||{}));res.end(s)}
const srv=http.createServer((req,res)=>{
  const origin=req.headers.origin,cors={};if(origin&&CFG.origins.includes(origin)){cors['access-control-allow-origin']=origin;cors.vary='Origin'}
  cors['access-control-allow-methods']='POST, GET, OPTIONS';cors['access-control-allow-headers']='content-type';cors['access-control-max-age']='86400';
  const url=(req.url||'').split('?')[0];
  if(req.method==='OPTIONS'){res.writeHead(204,cors);res.end();return}
  if(origin&&!CFG.origins.includes(origin)){send(res,403,{ok:false,error:'origin not allowed'});return}
  if(req.method==='GET'&&url==='/engine/health'){const up=engines.filter(e=>e.ready&&!e.dead).length;
    send(res,up?200:503,{ok:!!up,engine:engines[0]&&engines[0].version||'starting',pool:{size:CFG.pool,ready:up,busy:engines.filter(e=>e.job).length,queued:queue.length},limits:{maxMovetime:CFG.maxMovetime,maxDepth:CFG.maxDepth,maxMultipv:CFG.maxMultipv},uptime:Math.round(process.uptime())},cors);return}
  if(req.method==='POST'&&url==='/engine/analyse'){
    const ip=clientIp(req);
    if(!allow(ip)){send(res,429,{ok:false,error:'too many requests'},Object.assign({'retry-after':'2'},cors));return}
    if((inflight.get(ip)||0)>=CFG.maxInflightPerIp){send(res,429,{ok:false,error:'too many requests in flight'},Object.assign({'retry-after':'1'},cors));return}
    let body='',bad=false;req.on('data',d=>{body+=d;if(body.length>2048&&!bad){bad=true;send(res,413,{ok:false,error:'body too large'},cors);req.destroy()}});
    req.on('end',async()=>{if(bad)return;let b;try{b=JSON.parse(body)}catch(e){send(res,400,{ok:false,error:'invalid json'},cors);return}
      const o=validate(b);if(typeof o==='string'){send(res,400,{ok:false,error:o},cors);return}
      inflight.set(ip,(inflight.get(ip)||0)+1);
      try{const r=await submit(o,ip);send(res,r.ok?200:(r.status||500),r,cors)}finally{inflight.set(ip,Math.max(0,(inflight.get(ip)||1)-1))}});return}
  send(res,404,{ok:false,error:'not found'},cors)});
srv.requestTimeout=15000;srv.headersTimeout=8000;srv.keepAliveTimeout=5000;
if(require.main===module){
  if(!fs.existsSync(CFG.bin)){console.error('engine binary missing:',CFG.bin);process.exit(1)}
  for(let i=0;i<CFG.pool;i++)engines.push(new Eng(i));
  srv.listen(CFG.port,CFG.host,()=>log('afec-gambit-engine listening on',CFG.host+':'+CFG.port,'pool',CFG.pool,'cpus',CFG.cpus,'nice',CFG.nice));
  const bye=()=>{engines.forEach(e=>e.kill());process.exit(0)};process.on('SIGINT',bye);process.on('SIGTERM',bye);
}
module.exports={validate,pickStyledMove};
