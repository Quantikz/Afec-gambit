/* Afec Gambit rankings: Glicko-2 on a 500 Elo scale (start 500, RD 350, volatility 0.06, floor 100), persisted with atomic writes.
   Identity: Telegram Mini App initData (HMAC-verified with the Gambit bot token) -> "tg:<telegram id>", else a client-held random
   player id -> "web:<sha256(pid)[:16]>" (the raw id is never stored).  Telegram numeric ids are stored but never sent in public lists. */
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const FILE=process.env.RANK_DATA||'/opt/afec-gambit/data/rankings.json';
const START={r:500,rd:350,vol:0.06},FLOOR=100,TAU=0.5,SC=173.7178,RD_MAX=350,RD_MIN=45,PERIOD=7*864e5,HIST=20;
let TOKEN=process.env.TG_BOT_TOKEN||'';
if(!TOKEN){try{for(const l of fs.readFileSync(process.env.BOT_ENV||'/opt/afec-gambit/bot.env','utf8').split('\n')){const i=l.indexOf('=');if(i>0&&l.slice(0,i).trim()==='TG_BOT_TOKEN')TOKEN=l.slice(i+1).trim().replace(/^['"]|['"]$/g,'')}}catch(e){}}
const tgConfigured=()=>!!TOKEN;
const setToken=t=>{TOKEN=t};   /* tests only */
/* ---- Telegram initData ---- */
function verifyInit(init,maxAgeS){
  if(!TOKEN||typeof init!=='string'||!init||init.length>3500)return null;
  let p;try{p=new URLSearchParams(init)}catch(e){return null}
  const hash=p.get('hash');if(!hash||!/^[0-9a-f]{64}$/i.test(hash))return null;p.delete('hash');
  const dcs=[...p.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([k,v])=>k+'='+v).join('\n');
  const secret=crypto.createHmac('sha256','WebAppData').update(TOKEN).digest();
  const h=crypto.createHmac('sha256',secret).update(dcs).digest();const given=Buffer.from(hash,'hex');
  if(given.length!==h.length||!crypto.timingSafeEqual(h,given))return null;
  const age=Date.now()/1000-(+p.get('auth_date')||0);if(!(age<(maxAgeS||7*86400)&&age>-300))return null;
  let u;try{u=JSON.parse(p.get('user')||'')}catch(e){return null}
  if(!u||!Number.isSafeInteger(u.id)||u.id<=0)return null;
  return {id:u.id,username:typeof u.username==='string'?u.username.replace(/[^A-Za-z0-9_]/g,'').slice(0,32):'',first:String(u.first_name||'').slice(0,40),last:String(u.last_name||'').slice(0,40)}}
const dispName=s=>String(s==null?'':s).replace(/[^\p{L}\p{N} _.\-@]/gu,'').trim().slice(0,24);
/* auth {init, pid, handle} -> {id, kind, name, username, tgId, verified} | null */
function identify(auth){
  if(!auth||typeof auth!=='object')return null;
  if(auth.init){const u=verifyInit(auth.init);if(u){const name=dispName(u.username?'@'+u.username:(u.first+(u.last?' '+u.last:'')))||('Player '+String(u.id).slice(-4));
      return {id:'tg:'+u.id,kind:'tg',name,username:u.username,tgId:u.id,verified:true}}}
  if(typeof auth.pid==='string'&&/^[A-Za-z0-9_-]{16,64}$/.test(auth.pid)){
    const id='web:'+crypto.createHash('sha256').update(auth.pid).digest('hex').slice(0,16);
    return {id,kind:'web',name:dispName(String(auth.handle||'').replace(/@/g,''))||'Player '+id.slice(-4).toUpperCase(),username:'',tgId:null,verified:false}}
  return null}
/* ---- Glicko-2 ---- */
const g=p=>1/Math.sqrt(1+3*p*p/(Math.PI*Math.PI)),E=(m,mj,pj)=>1/(1+Math.exp(-g(pj)*(m-mj)));
function glicko(me,opp,score){
  const mu=(me.r-START.r)/SC,phi=me.rd/SC,muj=(opp.r-START.r)/SC,phij=opp.rd/SC,sig=me.vol;
  const gj=g(phij),Ej=E(mu,muj,phij),v=1/(gj*gj*Ej*(1-Ej)),delta=v*gj*(score-Ej),a=Math.log(sig*sig);
  const f=x=>{const ex=Math.exp(x);return ex*(delta*delta-phi*phi-v-ex)/(2*Math.pow(phi*phi+v+ex,2))-(x-a)/(TAU*TAU)};
  let A=a,B;if(delta*delta>phi*phi+v)B=Math.log(delta*delta-phi*phi-v);else{let k=1;while(f(a-k*TAU)<0&&k<100)k++;B=a-k*TAU}
  let fA=f(A),fB=f(B),n=0;while(Math.abs(B-A)>1e-6&&n++<100){const C=A+(A-B)*fA/(fB-fA),fC=f(C);if(fC*fB<=0){A=B;fA=fB}else fA/=2;B=C;fB=fC}
  const sig2=Math.exp(A/2),phis=Math.sqrt(phi*phi+sig2*sig2),phi2=1/Math.sqrt(1/(phis*phis)+1/v),mu2=mu+phi2*phi2*gj*(score-Ej);
  return {r:Math.max(FLOOR,START.r+SC*mu2),rd:Math.min(RD_MAX,Math.max(RD_MIN,SC*phi2)),vol:sig2}}
/* ---- store ---- */
let db={players:{}},dirty=false,timer=null;
function load(){try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));if(d&&d.players)db=d}catch(e){if(e.code!=='ENOENT')console.log(new Date().toISOString(),'rankings load failed',e.message)}}
function save(){if(!dirty)return;dirty=false;try{fs.mkdirSync(path.dirname(FILE),{recursive:true});const t=FILE+'.'+process.pid+'.tmp';fs.writeFileSync(t,JSON.stringify(db),{mode:0o600});fs.renameSync(t,FILE)}catch(e){dirty=true;console.log(new Date().toISOString(),'rankings save failed',e.message)}}
function touch(){dirty=true;if(!timer){timer=setTimeout(()=>{timer=null;save()},400);timer.unref&&timer.unref()}}
const rec=id=>db.players[id];
function ensure(idn){let p=db.players[idn.id];
  if(!p){p=db.players[idn.id]={id:idn.id,kind:idn.kind,name:idn.name,username:idn.username||'',tgId:idn.tgId||null,r:START.r,rd:START.rd,vol:START.vol,w:0,l:0,d:0,games:0,peak:START.r,created:Date.now(),last:0,hist:[]}}
  if(idn.name&&(idn.kind==='tg'||idn.name!==p.name)){p.name=idn.name}if(idn.kind==='tg'){p.username=idn.username||'';p.tgId=idn.tgId}return p}
function current(p){const periods=p.last?Math.floor((Date.now()-p.last)/PERIOD):0;
  if(periods<=0)return {r:p.r,rd:p.rd,vol:p.vol};const phi=p.rd/SC;return {r:p.r,rd:Math.min(RD_MAX,SC*Math.sqrt(phi*phi+p.vol*p.vol*periods)),vol:p.vol}}
const shown=p=>Math.round(p?p.r:START.r);
const ratingOf=id=>shown(db.players[id]);
/* record a finished game; wId/bId are player ids; result '1-0'|'0-1'|'1/2-1/2' */
function applyGame(o){
  const W=rec(o.w.id)||ensure(o.w),B=rec(o.b.id)||ensure(o.b);if(W===B)return null;
  const now=Date.now(),recent=(p,q)=>p.hist.filter(h=>h.opp===q.id&&now-h.at<864e5).length;
  if(recent(W,B)>=8)return {skipped:'repeat'};
  ensure(o.w);ensure(o.b);
  const sw=o.result==='1-0'?1:o.result==='0-1'?0:0.5,cw=current(W),cb=current(B);
  const nw=glicko(cw,cb,sw),nb=glicko(cb,cw,1-sw),ow=shown(W),ob=shown(B);
  const upd=(p,n,s,col,opp,oppN,pgn)=>{const before=shown(p);p.r=n.r;p.rd=n.rd;p.vol=n.vol;p.games++;if(s===1)p.w++;else if(s===0)p.l++;else p.d++;p.peak=Math.max(p.peak,p.r);p.last=now;
    const delta=shown(p)-before;p.hist.unshift({room:o.room,at:now,color:col,opp:opp.id,oppName:opp.name,oppRating:oppN,res:s===1?'W':s===0?'L':'D',delta,rating:shown(p),reason:o.reason,plies:o.plies,pgn:String(pgn||'').slice(0,6000)});
    if(p.hist.length>HIST)p.hist.length=HIST;return delta};
  const dw=upd(W,nw,sw,'w',B,ob,o.pgn),db_=upd(B,nb,1-sw,'b',W,ow,o.pgn);touch();
  return {w:{id:W.id,rating:shown(W),delta:dw},b:{id:B.id,rating:shown(B),delta:db_}}}
const pub=(p,rank)=>({rank,name:p.name,username:p.username||'',tg:p.kind==='tg',rating:shown(p),w:p.w,l:p.l,d:p.d,games:p.games});
function sorted(){return Object.values(db.players).filter(p=>p.games>0).sort((a,b)=>b.r-a.r||b.games-a.games||a.created-b.created)}
function rankOf(id){const s=sorted(),i=s.findIndex(p=>p.id===id);return i<0?null:i+1}
function leaderboard(limit,meId){const s=sorted(),n=Math.max(1,Math.min(100,limit||50));
  return {total:s.length,players:s.slice(0,n).map((p,i)=>Object.assign(pub(p,i+1),meId&&p.id===meId?{you:true}:{}))}}
function card(idn){const p=idn&&rec(idn.id);const s=sorted();
  if(!p||!p.games)return {rating:START.r,rd:START.rd,rank:null,w:0,l:0,d:0,games:0,peak:START.r,provisional:true,name:idn?idn.name:'',total:s.length};
  return {rating:shown(p),rd:Math.round(p.rd),rank:rankOf(p.id),w:p.w,l:p.l,d:p.d,games:p.games,peak:Math.round(p.peak),provisional:p.rd>110,name:p.name,username:p.username||'',total:s.length}}
function history(idn){const p=idn&&rec(idn.id);return p?p.hist.map(h=>({room:h.room,at:h.at,color:h.color,opp:h.oppName,oppRating:h.oppRating,res:h.res,delta:h.delta,rating:h.rating,reason:h.reason,plies:h.plies,pgn:h.pgn})):[]}
function setHandle(idn){const p=idn&&idn.kind==='web'&&rec(idn.id);if(p&&idn.name&&p.name!==idn.name){p.name=idn.name;touch()}}
function remove(id){if(db.players[id]){delete db.players[id];touch();return true}return false}
load();
module.exports={ratingOf,verifyInit,identify,applyGame,leaderboard,card,history,rankOf,setHandle,ensure,rec,remove,save,load,tgConfigured,setToken,glicko,START,FLOOR,FILE,dispName,flush:()=>{clearTimeout(timer);timer=null;save()}};
