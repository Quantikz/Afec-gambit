#!/usr/bin/env node
/* Afec Gambit multiplayer service: live rooms over WebSocket (ws), server-authoritative chess (chess.js).
   Public:   GET  /mp/health            POST /mp/api/create {side,tc,name}      GET /mp/api/room/<id>
             WS   /mp/ws                client: hello/move/resign/draw_offer/draw_accept/draw_decline/rematch/abort
   Internal (header x-gambit-secret, used by Traders City on the same VPS):
             POST /mp/api/internal/create  {white?,black?,tc,rated}   -> {room, keys}
             POST /mp/api/internal/seat    {room,uid,name,rating}      -> {seat,key}   (fills the open seat)
             POST /mp/api/internal/key     {room,uid}                  -> {seat,key}
   Finished rated games are reported to Traders City (TC_REPORT_URL) from the authoritative room state, with a
   persisted retry queue, so players cannot spoof a result.  Rooms + queue survive restarts (MP_DATA json file).
   Gambit rankings (casual rooms, Glicko-2 on a 500 Elo scale, persisted in RANK_DATA) + Stockfish game analysis:
             POST /mp/api/analyze {pgn|moves,job}   GET /mp/api/analyze/<job> -> {done 0..1}   GET /mp/api/chesscom/<user>/(stats|games/archives|games/YYYY/MM)   POST /mp/api/me {auth}   POST /mp/api/account/<op> (see accounts.js)   GET|POST /mp/api/leaderboard   (auth = {init: Telegram initData, pid, handle}) */
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {WebSocketServer}=require('ws');
const {Chess}=require('../chess.js');
const rank=require('./rankings.js'),an=require('./analyze.js'),cc=require('./chesscom.js'),acct=require('./accounts.js');
const CFG={port:+process.env.MP_PORT||3043,host:'127.0.0.1',secret:process.env.GAMBIT_SECRET||'',
  tcUrl:process.env.TC_REPORT_URL||'http://127.0.0.1:3010/api/gambit/report',
  dataFile:process.env.MP_DATA||'/opt/afec-gambit/mp-data/state.json',
  origins:(process.env.MP_ORIGINS||'https://gambit.playtraderscity.com,https://playtraderscity.com,https://www.playtraderscity.com,http://localhost:8000,http://127.0.0.1:8000').split(','),
  maxRooms:5000,analyzePerHour:150,importPerHour:300,meLimitPerHour:600,waitTtl:24*3600e3,overTtl:6*3600e3,abandonMs:+process.env.MP_ABANDON_MS||120e3,createPerHour:40};
/* bump when accounts.js, analyze.js, classify.js, chesscom.js or openings.json change: the deploy script restarts this service only when this file changes */
const REVIEW=10;
const log=(...a)=>console.log(new Date().toISOString(),...a);
const TCS={'none':null,'5+0':{base:300,inc:0},'10+5':{base:600,inc:5},'3+2':{base:180,inc:2}};
const rooms=new Map(),queue=[];let dirty=false;
const rid=()=>{for(;;){const s=crypto.randomBytes(6).toString('base64url').replace(/[^a-z0-9]/gi,'').toLowerCase().slice(0,8);if(s.length===8&&!rooms.has(s))return s}};
const key=()=>crypto.randomBytes(18).toString('base64url');
const clean=(n,d)=>{n=String(n==null?'':n).replace(/[^\p{L}\p{N} _.\-]/gu,'').trim().slice(0,20);return n||d};
const eqSecret=(a,b)=>{a=Buffer.from(String(a||''));b=Buffer.from(String(b||''));return a.length===b.length&&a.length>0&&crypto.timingSafeEqual(a,b)};
function seatObj(p,guest){return {idn:null,uid:p&&p.uid||null,name:clean(p&&p.name,guest||'Player'),rating:p&&Number.isFinite(+p.rating)?Math.round(+p.rating):null,key:key(),socks:new Set(),seen:false,discAt:0,present:true}}
function newRoom(o){const tc=TCS[o.tc]?{...TCS[o.tc],label:o.tc}:null;
  const r={id:rid(),created:Date.now(),act:Date.now(),rated:!!o.rated,ranked:o.ranked!==false,tc,seats:{w:null,b:null},status:'waiting',result:null,reason:null,gameNo:1,moves:[],
    clocks:{w:tc?tc.base*1e3:0,b:tc?tc.base*1e3:0},turnStart:null,drawOffer:null,rematch:{w:false,b:false},ratingResult:null,rank:null,chess:new Chess(),timer:null,spec:new Set()};
  rooms.set(r.id,r);dirty=true;return r}
const openSeat=r=>!r.seats.w?'w':!r.seats.b?'b':null;
const plies=r=>r.moves.length;
function remaining(r,c,now){let v=r.clocks[c];if(r.tc&&r.status==='active'&&r.turnStart&&r.chess.turn()===c)v-=now-r.turnStart;return Math.max(0,v)}
function pv(s){return s?{name:s.name,rating:s.idn?rank.ratingOf(s.idn.id):s.rating,uid:undefined,online:s.socks.size>0,tc:!!s.uid,rk:!!s.idn,tg:!!(s.idn&&s.idn.kind==='tg')}:null}
const rankable=r=>!r.rated&&r.ranked!==false&&!!(r.seats.w&&r.seats.b&&r.seats.w.idn&&r.seats.b.idn&&r.seats.w.idn.id!==r.seats.b.idn.id);
function pgnOf(r){const q=v=>String(v).replace(/[\\"\r\n]/g,"'"),res=r.result||'*',d=new Date(r.created).toISOString().slice(0,10).replace(/-/g,'.');
  const H=[['Event','Afec Gambit casual game'],['Site','gambit.playtraderscity.com'],['Date',d],['Round','-'],['White',r.seats.w?r.seats.w.name:'?'],['Black',r.seats.b?r.seats.b.name:'?'],['Result',res]];
  if(r.reason)H.push(['Termination',r.reason]);if(r.tc)H.push(['TimeControl',r.tc.base+'+'+r.tc.inc]);
  let mt='';r.moves.forEach((m,i)=>{mt+=(i%2===0?(i/2+1)+'. ':'')+m.san+' '});
  return H.map(x=>'['+x[0]+' "'+q(x[1])+'"]').join('\n')+'\n\n'+(mt+res).trim()}
function view(r,seat){const now=Date.now();const last=r.moves.length?r.moves[r.moves.length-1]:null;
  return {t:'state',room:r.id,you:seat,rated:r.rated,status:r.status,result:r.result,reason:r.reason,gameNo:r.gameNo,fen:r.chess.fen(),turn:r.chess.turn(),
    moves:r.moves.map(m=>m.san),ucis:r.moves.map(m=>m.uci),last:last?{from:last.uci.slice(0,2),to:last.uci.slice(2,4)}:null,check:r.chess.in_check(),
    players:{w:pv(r.seats.w),b:pv(r.seats.b)},open:openSeat(r),tc:r.tc?{base:r.tc.base,inc:r.tc.inc,label:r.tc.label}:null,
    clocks:r.tc?{w:remaining(r,'w',now),b:remaining(r,'b',now),running:r.status==='active'&&r.turnStart&&plies(r)>=2?r.chess.turn():null}:null,
    serverNow:now,drawOffer:r.drawOffer,rematch:r.rematch,ratingResult:r.ratingResult,rk:rankable(r),ranked:!r.rated&&r.ranked!==false,rank:r.rank||null,pgn:r.status==='over'?pgnOf(r):undefined}}
function push(r){r.act=Date.now();dirty=true;const send=(ws,seat)=>{if(ws.readyState===1)try{ws.send(JSON.stringify(view(r,seat)))}catch(e){}};
  for(const c of['w','b']){const s=r.seats[c];if(s)for(const ws of s.socks)send(ws,c)}for(const ws of r.spec)send(ws,'s')}
function tell(ws,o){if(ws.readyState===1)try{ws.send(JSON.stringify(o))}catch(e){}}
function startIfReady(r){if(r.status==='waiting'&&r.seats.w&&r.seats.b&&r.seats.w.seen&&r.seats.b.seen){r.status='active';r.turnStart=null}}
function armFlag(r){clearTimeout(r.timer);r.timer=null;if(!r.tc||r.status!=='active'||!r.turnStart||plies(r)<2)return;
  const c=r.chess.turn(),ms=remaining(r,c,Date.now());r.timer=setTimeout(()=>flagCheck(r,c),ms+60);r.timer.unref&&r.timer.unref()}
function lonePiece(r,c){const b=r.chess.board().flat().filter(x=>x&&x.color===c);const n=b.filter(x=>x.type!=='k');return n.length===0||(n.length===1&&(n[0].type==='b'||n[0].type==='n'))}
function flagCheck(r,c){if(r.status!=='active'||!r.turnStart||r.chess.turn()!==c||remaining(r,c,Date.now())>0)return;
  r.clocks[c]=0;r.turnStart=null;const opp=c==='w'?'b':'w';
  if(lonePiece(r,opp))finish(r,'1/2-1/2','timeout vs insufficient material');else finish(r,c==='w'?'0-1':'1-0','timeout')}
function finish(r,result,reason){if(r.status==='over')return;clearTimeout(r.timer);
  if(r.turnStart&&r.tc){const c=r.chess.turn();r.clocks[c]=remaining(r,c,Date.now())}
  r.status='over';r.result=result;r.reason=reason;r.turnStart=null;r.drawOffer=null;r.rematch={w:false,b:false};
  const decisive=result==='1-0'||result==='0-1'||result==='1/2-1/2';
  if(r.rated&&decisive&&r.seats.w&&r.seats.b&&r.seats.w.uid&&r.seats.b.uid){
    enqueue({id:r.id+':'+r.gameNo,room:r.id,game:r.gameNo,whiteUid:r.seats.w.uid,blackUid:r.seats.b.uid,result,reason,plies:plies(r),
      moves:r.moves.map(m=>m.uci),pgn:r.chess.pgn(),tc:r.tc&&r.tc.label||'none',at:Date.now(),tries:0,next:0})}
  if(!r.rated&&r.ranked!==false&&r.moves.length>=2&&(result==='1-0'||result==='0-1'||result==='1/2-1/2')&&rankable(r)){
    try{const x=rank.applyGame({w:r.seats.w.idn,b:r.seats.b.idn,result,room:r.id,reason,plies:plies(r),pgn:pgnOf(r)});if(x&&x.w)r.rank={w:{rating:x.w.rating,delta:x.w.delta},b:{rating:x.b.rating,delta:x.b.delta}};else r.rank={skipped:true}}catch(e){log('rank failed',e.message)}}
  log('game over',r.id,'#'+r.gameNo,result,reason,'plies',plies(r),r.rated?'rated':'casual');push(r)}
function applyMove(r,c,m){const now=Date.now();
  if(r.status!=='active')return 'game not active';if(r.chess.turn()!==c)return 'not your turn';
  if(r.tc&&r.turnStart){const rem=remaining(r,c,now);if(rem<=0){flagCheck(r,c);return 'time is up'}r.clocks[c]=rem+r.tc.inc*1000}
  if(!m||typeof m.from!=='string'||typeof m.to!=='string'||!/^[a-h][1-8]$/.test(m.from)||!/^[a-h][1-8]$/.test(m.to))return 'bad move';
  const promo=typeof m.promotion==='string'&&/^[qrbn]$/.test(m.promotion)?m.promotion:undefined;
  const mv=r.chess.move({from:m.from,to:m.to,promotion:promo});if(!mv)return 'illegal move';
  r.moves.push({uci:m.from+m.to+(mv.promotion||''),san:mv.san});r.drawOffer=null;
  r.turnStart=r.tc&&plies(r)>=2?now:null;
  if(r.chess.in_checkmate()){finish(r,c==='w'?'1-0':'0-1','checkmate');return null}
  if(r.chess.in_stalemate()){finish(r,'1/2-1/2','stalemate');return null}
  if(r.chess.insufficient_material()){finish(r,'1/2-1/2','insufficient material');return null}
  if(r.chess.in_threefold_repetition()){finish(r,'1/2-1/2','threefold repetition');return null}
  if(r.chess.in_draw()){finish(r,'1/2-1/2','50-move rule');return null}
  armFlag(r);push(r);return null}
function rematchGo(r){const w=r.seats.w;r.seats.w=r.seats.b;r.seats.b=w;for(const c of['w','b'])if(r.seats[c])for(const sk of r.seats[c].socks)if(sk.setSeat)sk.setSeat(c);r.chess=new Chess();r.moves=[];r.gameNo++;r.status='active';r.result=null;r.reason=null;
  r.clocks={w:r.tc?r.tc.base*1e3:0,b:r.tc?r.tc.base*1e3:0};r.turnStart=null;r.drawOffer=null;r.rematch={w:false,b:false};r.ratingResult=null;r.rank=null;push(r)}
/* ---- result reporting to Traders City ---- */
function enqueue(p){queue.push(p);dirty=true;setTimeout(flushQueue,50)}
let flushing=false;
async function flushQueue(){if(flushing||!queue.length)return;flushing=true;
  try{for(const p of [...queue]){if(p.next>Date.now())continue;
    let ok=false,res=null,drop=false;
    try{const ac=new AbortController();const to=setTimeout(()=>ac.abort(),10000);
      const r=await fetch(CFG.tcUrl,{method:'POST',headers:{'content-type':'application/json','x-gambit-secret':CFG.secret},body:JSON.stringify(p),signal:ac.signal});clearTimeout(to);
      res=await r.json().catch(()=>null);ok=r.ok&&res&&res.ok;if(!ok&&r.status>=400&&r.status<500&&r.status!==429&&r.status!==408){p.tries++;if(p.tries>=5)drop=true}}
    catch(e){log('report error',p.id,e.message)}
    if(ok||drop){queue.splice(queue.indexOf(p),1);dirty=true;
      log('report',p.id,ok?'delivered':'DROPPED',ok?JSON.stringify(res.match||{}):JSON.stringify(res));
      const r=rooms.get(p.room);if(ok&&r&&r.gameNo===p.game){r.ratingResult=res.match||null;push(r)}}
    else{p.tries++;p.next=Date.now()+Math.min(60e3,2e3*p.tries);dirty=true}
    if(Date.now()-p.at>7*864e5){const i=queue.indexOf(p);if(i>=0)queue.splice(i,1)}}}
  finally{flushing=false}}
setInterval(flushQueue,10000).unref();
/* ---- persistence ---- */
function save(){if(!dirty)return;dirty=false;try{
  const out={rooms:[...rooms.values()].map(r=>({id:r.id,created:r.created,act:r.act,rated:r.rated,ranked:r.ranked,tc:r.tc,status:r.status,result:r.result,reason:r.reason,gameNo:r.gameNo,moves:r.moves,clocks:r.clocks,
    turnStart:r.turnStart,rematch:r.rematch,drawOffer:r.drawOffer,ratingResult:r.ratingResult,rank:r.rank,
    seats:Object.fromEntries(['w','b'].map(c=>[c,r.seats[c]&&{idn:r.seats[c].idn,uid:r.seats[c].uid,name:r.seats[c].name,rating:r.seats[c].rating,key:r.seats[c].key,seen:r.seats[c].seen}]))})),queue};
  fs.mkdirSync(path.dirname(CFG.dataFile),{recursive:true});const t=CFG.dataFile+'.tmp';fs.writeFileSync(t,JSON.stringify(out),{mode:0o600});fs.renameSync(t,CFG.dataFile)}catch(e){log('save failed',e.message);dirty=true}}
function load(){try{const d=JSON.parse(fs.readFileSync(CFG.dataFile,'utf8'));
  for(const x of d.rooms||[]){const r={...x,chess:new Chess(),timer:null,spec:new Set(),seats:{w:null,b:null}};
    for(const c of['w','b'])if(x.seats[c])r.seats[c]={...x.seats[c],socks:new Set(),discAt:x.seen||x.seats[c].seen?Date.now():0,present:true};
    for(const m of r.moves)r.chess.move({from:m.uci.slice(0,2),to:m.uci.slice(2,4),promotion:m.uci[4]});
    rooms.set(r.id,r);if(r.status==='active')armFlag(r)}
  for(const p of d.queue||[])queue.push(p);log('restored',rooms.size,'rooms,',queue.length,'queued reports')}catch(e){if(e.code!=='ENOENT')log('load failed',e.message)}}
setInterval(save,4000).unref();
/* ---- housekeeping ---- */
setInterval(()=>{const now=Date.now();for(const r of rooms.values()){
  if(r.status==='active')for(const c of['w','b']){const s=r.seats[c];if(s&&s.seen&&!s.socks.size&&s.discAt&&now-s.discAt>CFG.abandonMs){
    if(plies(r)>=2)finish(r,c==='w'?'0-1':'1-0','abandoned');else finish(r,'*','aborted');break}}
  if(r.status==='active')flagCheck(r,r.chess.turn());
  const idle=now-r.act;if((r.status==='over'&&idle>CFG.overTtl&&!queue.some(q=>q.room===r.id))||(r.status==='waiting'&&idle>CFG.waitTtl)){clearTimeout(r.timer);rooms.delete(r.id);dirty=true}}},5000).unref();
/* ---- http ---- */
const hits=new Map();setInterval(()=>hits.clear(),3600e3).unref();
const clientIp=q=>{const x=q.headers['x-forwarded-for'];return (q.socket.remoteAddress==='127.0.0.1'&&x?x.split(',')[0].trim():q.socket.remoteAddress)||'?'};
function json(res,code,o,extra){const s=JSON.stringify(o);res.writeHead(code,Object.assign({'content-type':'application/json; charset=utf-8','cache-control':'no-store','content-length':Buffer.byteLength(s)},extra||{}));res.end(s)}
function body(req,lim){lim=lim||8192;return new Promise((ok,no)=>{let b='';req.on('data',d=>{b+=d;if(b.length>lim){no(new Error('too large'));req.destroy()}});req.on('end',()=>{try{ok(b?JSON.parse(b):{})}catch(e){no(new Error('invalid json'))}});req.on('error',no)})}
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin,cors={};if(origin&&CFG.origins.includes(origin)){cors['access-control-allow-origin']=origin;cors.vary='Origin'}
  cors['access-control-allow-methods']='GET, POST, OPTIONS';cors['access-control-allow-headers']='content-type';
  const url=(req.url||'').split('?')[0];
  if(req.method==='OPTIONS'){res.writeHead(204,cors);res.end();return}
  try{
    if(req.method==='GET'&&url==='/mp/health')return json(res,200,{ok:true,rooms:rooms.size,active:[...rooms.values()].filter(r=>r.status==='active').length,queued:queue.length,analysis:an.stats(),review:REVIEW,accounts:acct.count(),tg:rank.tgConfigured(),uptime:Math.round(process.uptime())},cors);
    let m;
    if(req.method==='GET'&&(m=/^\/mp\/api\/room\/([a-z0-9]{8})$/.exec(url))){const r=rooms.get(m[1]);if(!r)return json(res,404,{ok:false,error:'room not found'},cors);
      return json(res,200,{ok:true,room:r.id,status:r.status,rated:r.rated,open:openSeat(r),tc:r.tc&&r.tc.label||'none',players:{w:pv(r.seats.w),b:pv(r.seats.b)},result:r.result,gameNo:r.gameNo},cors)}
    if(req.method==='GET'&&(m=/^\/mp\/api\/analyze\/([a-z0-9]{8,24})$/.exec(url)))return json(res,200,{ok:true,done:an.progress(m[1])},cors);
    if(req.method==='POST'&&url==='/mp/api/analyze'){
      if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});
      const ip=clientIp(req),k='az:'+ip,n=(hits.get(k)||0)+1;hits.set(k,n);if(n>CFG.analyzePerHour)return json(res,429,{ok:false,error:'Too many analyses this hour, try later'},cors);
      const b=await body(req,48000);
      try{const out=await an.analyze({pgn:b.pgn,moves:b.moves,fen:b.fen,job:b.job});return json(res,200,out,cors)}
      catch(e){return json(res,e.code==='bad'?400:e.code==='busy'?503:500,{ok:false,error:String(e.message||e).slice(0,160)},cors)}}
    if(req.method==='GET'&&url.startsWith('/mp/api/chesscom/')){
      if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});
      const k='cc:'+clientIp(req),n=(hits.get(k)||0)+1;hits.set(k,n);if(n>CFG.importPerHour)return json(res,429,{ok:false,error:'Too many imports this hour, try later'},cors);
      try{return json(res,200,Object.assign({ok:true},await cc.handle(url.slice(17))),cors)}
      catch(e){return json(res,e.http||500,{ok:false,error:String(e.message||e).slice(0,160)},cors)}}
    if(req.method==='POST'&&url==='/mp/api/me'){
      if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});
      const ip=clientIp(req),k='me:'+ip,n=(hits.get(k)||0)+1;hits.set(k,n);if(n>CFG.meLimitPerHour)return json(res,429,{ok:false,error:'slow down'},cors);
      const b=await body(req,6000),idn=rank.identify(b.auth);if(idn)rank.setHandle(idn);
      return json(res,200,{ok:true,tgConfigured:rank.tgConfigured(),tgInvalid:!!(b.auth&&b.auth.init&&(!idn||idn.kind!=='tg')),identity:idn?{kind:idn.kind,name:rank.rec(idn.id)&&rank.rec(idn.id).name||idn.name,username:idn.username,verified:idn.verified}:null,card:rank.card(idn),history:rank.history(idn)},cors)}
    if(url==='/mp/api/leaderboard'&&(req.method==='GET'||req.method==='POST')){
      const ip=clientIp(req),k='lb:'+ip,n=(hits.get(k)||0)+1;hits.set(k,n);if(n>CFG.meLimitPerHour)return json(res,429,{ok:false,error:'slow down'},cors);
      let idn=null,limit=50;if(req.method==='POST'){if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});const b=await body(req,6000);idn=rank.identify(b.auth);limit=+b.limit||50}
      else{const q=new URL(req.url,'http://x').searchParams;limit=+q.get('limit')||50}
      return json(res,200,Object.assign({ok:true},rank.leaderboard(limit,idn&&idn.id),{me:idn?rank.card(idn):null}),cors)}
    if(req.method==='POST'&&url.startsWith('/mp/api/account/')){
      if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});
      try{return json(res,200,Object.assign({ok:true},await acct.handle(url.slice(16),req,clientIp(req))),cors)}
      catch(e){if(!e.http)log('account error',e.message);const h=e.http===413?Object.assign({connection:'close'},cors):cors;return json(res,e.http||500,{ok:false,code:e.code&&e.http?e.code:undefined,error:e.http?e.message:'Something went wrong on our side. Try again.'},h)}}
    if(req.method==='POST'&&url==='/mp/api/create'){
      if(origin&&!CFG.origins.includes(origin))return json(res,403,{ok:false,error:'origin not allowed'});
      const ip=clientIp(req),n=(hits.get(ip)||0)+1;hits.set(ip,n);if(n>CFG.createPerHour)return json(res,429,{ok:false,error:'too many rooms, try later'},cors);
      if(rooms.size>=CFG.maxRooms)return json(res,503,{ok:false,error:'server full'},cors);
      const b=await body(req);let side=b.side==='w'||b.side==='b'?b.side:(crypto.randomInt(2)?'w':'b');const tc=Object.prototype.hasOwnProperty.call(TCS,b.tc)?b.tc:'none';
      const r=newRoom({tc,rated:false,ranked:b.ranked!==false&&b.ranked!==0&&b.ranked!=='0'});const s=seatObj({name:b.name},'Guest');s.seen=false;r.seats[side]=s;
      return json(res,200,{ok:true,room:r.id,seat:side,key:s.key,tc,link:'https://gambit.playtraderscity.com/?room='+r.id},cors)}
    if(url.startsWith('/mp/api/internal/')){
      if(!eqSecret(req.headers['x-gambit-secret'],CFG.secret))return json(res,401,{ok:false,error:'unauthorized'});
      const b=req.method==='POST'?await body(req):{};
      if(url==='/mp/api/internal/create'){if(rooms.size>=CFG.maxRooms)return json(res,503,{ok:false,error:'server full'});
        const tc=Object.prototype.hasOwnProperty.call(TCS,b.tc)?b.tc:'none';const r=newRoom({tc,rated:b.rated!==false});const keys={};
        for(const c of['w','b'])if(b[c==='w'?'white':'black']){const p=b[c==='w'?'white':'black'];if(!p.uid)return json(res,400,{ok:false,error:'uid required'});r.seats[c]=seatObj(p,'Player');keys[c]=r.seats[c].key}
        if(!r.seats.w&&!r.seats.b){rooms.delete(r.id);return json(res,400,{ok:false,error:'need a seat'})}
        if(r.seats.w&&r.seats.b&&r.seats.w.uid===r.seats.b.uid){rooms.delete(r.id);return json(res,400,{ok:false,error:'same player'})}
        return json(res,200,{ok:true,room:r.id,keys,open:openSeat(r)})}
      const r=rooms.get(String(b.room||''));if(!r)return json(res,404,{ok:false,error:'room not found'});
      if(url==='/mp/api/internal/seat'){const c=['w','b'].find(x=>r.seats[x]&&r.seats[x].uid&&r.seats[x].uid===b.uid);
        if(c)return json(res,200,{ok:true,seat:c,key:r.seats[c].key,already:true});
        const o=openSeat(r);if(!o||r.status!=='waiting')return json(res,409,{ok:false,error:'room is full'});if(!b.uid)return json(res,400,{ok:false,error:'uid required'});
        r.seats[o]=seatObj({uid:b.uid,name:b.name,rating:b.rating},'Player');dirty=true;push(r);return json(res,200,{ok:true,seat:o,key:r.seats[o].key})}
      if(url==='/mp/api/internal/key'){const c=['w','b'].find(x=>r.seats[x]&&r.seats[x].uid&&r.seats[x].uid===b.uid);
        if(!c)return json(res,404,{ok:false,error:'not in room'});return json(res,200,{ok:true,seat:c,key:r.seats[c].key,status:r.status})}}
    json(res,404,{ok:false,error:'not found'},cors)}
  catch(e){json(res,400,{ok:false,error:String(e.message||e).slice(0,80)},cors)}});
/* ---- websocket ---- */
const wss=new WebSocketServer({noServer:true,maxPayload:8192});
server.on('upgrade',(req,sock,head)=>{const o=req.headers.origin;if((req.url||'').split('?')[0]!=='/mp/ws'||(o&&!CFG.origins.includes(o))){sock.write('HTTP/1.1 403 Forbidden\r\n\r\n');sock.destroy();return}
  wss.handleUpgrade(req,sock,head,ws=>wss.emit('connection',ws,req))});
wss.on('connection',ws=>{ws.alive=true;ws.on('pong',()=>{ws.alive=true});let room=null,seat=null,tok=30,tu=Date.now();ws.setSeat=c=>{seat=c};
  const detach=()=>{if(!room)return;if(seat==='s')room.spec.delete(ws);else{const s=room.seats[seat];if(s&&s.socks.delete(ws)&&!s.socks.size){s.discAt=Date.now();push(room)}}};
  ws.on('close',()=>{detach()});ws.on('error',()=>{});
  ws.on('message',raw=>{const now=Date.now();tok=Math.min(30,tok+(now-tu)/1000*15);tu=now;if(--tok<0){ws.close(1008,'rate');return}
    let m;try{m=JSON.parse(raw.toString())}catch(e){return tell(ws,{t:'err',error:'bad json'})}if(!m||typeof m.t!=='string')return;
    if(m.t==='ping')return tell(ws,{t:'pong',now:Date.now()});
    if(m.t==='hello'){if(room)return;const r=rooms.get(String(m.room||''));if(!r)return tell(ws,{t:'err',error:'Room not found. The link may have expired.',fatal:true});
      let c=['w','b'].find(x=>r.seats[x]&&m.sk&&eqSecret(r.seats[x].key,m.sk));
      if(!c){const o=openSeat(r);if(o&&!r.rated&&r.status==='waiting'){r.seats[o]=seatObj({name:m.name},'Guest');c=o;tell(ws,{t:'seat',seat:o,key:r.seats[o].key})}}
      room=r;seat=c||'s';
      if(seat==='s'){r.spec.add(ws);if(r.spec.size>50){r.spec.delete(ws);return ws.close(1008,'full')}}
      else{const s=r.seats[seat];for(const old of s.socks)if(old!==ws){tell(old,{t:'err',error:'Opened in another tab',fatal:true});old.close()}s.socks.clear();s.socks.add(ws);s.seen=true;s.discAt=0;if(m.name&&!s.uid)s.name=clean(m.name,s.name);
        if(!s.uid&&!r.rated){const idn=rank.identify(m.auth);if(idn){s.idn=idn;s.name=idn.name}}startIfReady(r)}
      return push(r)}
    if(!room)return;const r=room;
    if(seat==='s')return tell(ws,{t:'err',error:'Spectators cannot do that'});
    const s=r.seats[seat],opp=seat==='w'?'b':'w';
    if(m.t==='move'){const e=applyMove(r,seat,m);if(e){tell(ws,{t:'err',error:e});push(r)}return}
    if(m.t==='resign'){if(r.status==='active')finish(r,seat==='w'?'0-1':'1-0','resignation');return}
    if(m.t==='abort'){if(r.status==='active'&&plies(r)<2)finish(r,'*','aborted');else if(r.status==='waiting'){r.status='over';r.result='*';r.reason='cancelled';push(r)}return}
    if(m.t==='draw_offer'){if(r.status==='active'&&plies(r)>=2&&!r.drawOffer){r.drawOffer=seat;push(r)}return}
    if(m.t==='draw_accept'){if(r.status==='active'&&r.drawOffer===opp)finish(r,'1/2-1/2','agreement');return}
    if(m.t==='draw_decline'){if(r.drawOffer===opp){r.drawOffer=null;push(r)}return}
    if(m.t==='rematch'){if(r.status!=='over'||!r.seats.w||!r.seats.b)return;r.rematch[seat]=true;if(r.rematch.w&&r.rematch.b)rematchGo(r);else push(r);return}
    if(m.t==='name'&&!s.uid){s.name=clean(m.name,s.name);push(r)}});
  setTimeout(()=>{if(!room&&ws.readyState===1)ws.close(1008,'hello required')},10000).unref()});
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue}ws.alive=false;try{ws.ping()}catch(e){}}},25000).unref();
if(require.main===module){
  if(!CFG.secret)log('WARNING: GAMBIT_SECRET not set, internal API is disabled');
  load();server.listen(CFG.port,CFG.host,()=>log('afec-gambit-mp on',CFG.host+':'+CFG.port));
  const bye=()=>{dirty=true;save();acct.flush();process.exit(0)};process.on('SIGTERM',bye);process.on('SIGINT',bye)}
module.exports={server,rooms,CFG,queue,flushQueue,rank};
