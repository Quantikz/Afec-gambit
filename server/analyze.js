/* Afec Gambit full-game analysis with native Stockfish 19 (one short-lived UCI process per job, bounded queue).
   analyze({pgn|moves,fen,depth}) -> {ok, ...}  |  throws Error with .code ('bad'|'busy'|'engine')  */
'use strict';
const {spawn}=require('child_process'),crypto=require('crypto');
// prefer Stockfish 19, fall back to 18, then 17.1, if a newer binary is missing
const fsx=require('fs');const SFB='/opt/afec-gambit/bin/';
const pickBin=()=>['stockfish19','stockfish18','stockfish17'].map(n=>SFB+n).find(p=>fsx.existsSync(p))||SFB+'stockfish17';
const {Chess}=require('../chess.js');
const K=require('./classify.js'),OPEN=(()=>{try{const o=require('./openings.json');return {b:new Set(o.b),n:o.n}}catch(e){return {b:new Set(),n:{}}}})();
const CFG={bin:process.env.SF_BIN||pickBin(),nice:process.env.AN_NICE||'15',conc:+process.env.AN_CONC||2,maxQueue:+process.env.AN_QUEUE||6,
  hash:+process.env.AN_HASH||32,depth:+process.env.AN_DEPTH||18,par:+process.env.AN_PAR||(require('os').cpus().length>=4?2:1),posMs:+process.env.AN_POS_MS||1500,budgetMs:+process.env.AN_BUDGET_MS||80000,jobMs:+process.env.AN_JOB_MS||115000,secondMs:+process.env.AN_SECOND_MS||22000,maxPlies:300};
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const bad=m=>{const e=new Error(m);e.code='bad';return e};
/* ---- input: PGN text or a list of SAN/UCI moves -> {fen0, plies:[{san,uci,fenAfter,color}], headers} ---- */
function parseGame(inp){
  const out={fen0:START,plies:[],headers:{}};let fen0=START;
  if(typeof inp.pgn==='string'&&inp.pgn.trim()){
    const txt=inp.pgn.slice(0,40000);const c=new Chess();
    /* only the first game of a multi-game paste */
    const first=txt.split(/\n\s*\n(?=\[Event )/)[0];
    if(!c.load_pgn(first,{sloppy:true}))throw bad('Could not read that PGN. Check the moves and try again.');
    const h=c.header();out.headers=h||{};if(h&&h.FEN&&h.SetUp==='1')fen0=h.FEN;
    const hist=c.history({verbose:true});const r=new Chess(fen0);
    for(const m of hist){const mv=r.move({from:m.from,to:m.to,promotion:m.promotion});if(!mv)throw bad('PGN has an illegal move');out.plies.push({san:mv.san,uci:mv.from+mv.to+(mv.promotion||''),color:mv.color,fenAfter:r.fen()})}
    out.fen0=fen0;return out}
  if(Array.isArray(inp.moves)){
    if(typeof inp.fen==='string'&&inp.fen.length<120){const t=new Chess();if(!t.load(inp.fen))throw bad('Bad start position');fen0=inp.fen}
    const r=new Chess(fen0);
    for(const raw of inp.moves.slice(0,CFG.maxPlies+1)){const s=String(raw).trim();if(!s)continue;let mv=null;
      if(/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(s))mv=r.move({from:s.slice(0,2).toLowerCase(),to:s.slice(2,4).toLowerCase(),promotion:s[4]?s[4].toLowerCase():undefined});
      if(!mv)mv=r.move(s,{sloppy:true});
      if(!mv)throw bad('Illegal move in list: '+s.slice(0,12));
      out.plies.push({san:mv.san,uci:mv.from+mv.to+(mv.promotion||''),color:mv.color,fenAfter:r.fen()})}
    out.fen0=fen0;return out}
  throw bad('Send a PGN or a list of moves')}
/* ---- UCI wrapper ---- */
class SF{constructor(){this.buf='';this.waiters=[];this.dead=false;
    const args=['-n',CFG.nice,CFG.bin];this.p=spawn('nice',args,{stdio:['pipe','pipe','ignore']});
    this.p.stdout.on('data',d=>{this.buf+=d;let i;while((i=this.buf.indexOf('\n'))>=0){const l=this.buf.slice(0,i).trim();this.buf=this.buf.slice(i+1);this.line(l)}});
    this.p.on('error',()=>{this.dead=true;this.flush(new Error('engine failed to start'))});this.p.on('close',()=>{this.dead=true;this.flush(new Error('engine stopped'))});
    this.cur=null}
  flush(err){const w=this.waiters.splice(0);for(const x of w)x.rej(err)}
  line(l){for(const w of [...this.waiters]){if(w.test(l)){this.waiters.splice(this.waiters.indexOf(w),1);w.res(l)}}if(this.cur&&l.startsWith('info ')&&/ score /.test(l)&&!/ (lowerbound|upperbound) /.test(l)){const m=/ multipv (\d+)/.exec(l);this.cur.info[m?+m[1]:1]=l}}
  send(s){if(!this.dead)this.p.stdin.write(s+'\n')}
  until(test,ms){return new Promise((res,rej)=>{const w={test,res,rej};this.waiters.push(w);setTimeout(()=>{const i=this.waiters.indexOf(w);if(i>=0){this.waiters.splice(i,1);rej(new Error('engine timeout'))}},ms)})}
  async init(){this.send('uci');await this.until(l=>l==='uciok',8000);this.send('setoption name Threads value 1');this.send('setoption name Hash value '+CFG.hash);this.send('setoption name MultiPV value 2');this.send('isready');await this.until(l=>l==='readyok',8000)}
  /* the moves that led here go along, so the engine knows about repeated positions */
  async search(fen,depth,ms,path,only){this.cur={info:{}};this.send('position fen '+(path?path.fen0+(path.moves.length?' moves '+path.moves.join(' '):''):fen));this.send('go depth '+depth+' movetime '+ms+(only?' searchmoves '+only.join(' '):''));
    const bm=await this.until(l=>l.startsWith('bestmove'),ms+8000);const info=this.cur.info;this.cur=null;
    const best=bm.split(/\s+/)[1],rd=l=>{if(!l)return null;const m=/ score (cp|mate) (-?\d+)/.exec(l),pv=(/ pv (.+)$/.exec(l)||[,''])[1].split(/\s+/).filter(Boolean);return m?{cp:m[1]==='cp'?+m[2]:null,mate:m[1]==='mate'?+m[2]:null,pv}:null};
    const L=[rd(info[1]),rd(info[2])],top=L[0]||{cp:null,mate:null,pv:[]};
    return {best:best&&best!=='(none)'?best:null,cp:top.cp,mate:top.mate,pv:top.pv,second:L[1]}}
  close(){try{this.send('quit')}catch(e){}try{this.p.kill('SIGKILL')}catch(e){}}}
/* ---- scoring ---- */
const CAP=1000;
const wpOf=e=>{if(e.mate!=null)return e.mate>0?100:e.mate<0?0:50;const cp=Math.max(-CAP,Math.min(CAP,e.cp));return 50+50*(2/(1+Math.exp(-0.00368208*cp))-1)};
const cpOf=e=>e.mate!=null?(e.mate>0?CAP:-CAP):Math.max(-CAP,Math.min(CAP,e.cp));
const moveAcc=d=>Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*d)-3.1669));
/* a long game is shared by two engines, each taking one half, when no other game is being checked */
async function run(game,depth,tick){
  const E=Array.from({length:game.plies.length>=20&&running<2?CFG.par:1},()=>new SF()),sf=E[0];const killer=setTimeout(()=>E.forEach(s=>s.close()),CFG.jobMs);
  try{await Promise.all(E.map(s=>s.init()));const fens=[game.fen0,...game.plies.map(p=>p.fenAfter)],ms=Math.max(120,Math.min(CFG.posMs,Math.floor(CFG.budgetMs*E.length/fens.length))),ev=[],bests=[],alts=[],pvs=[];
    const look=async(sf,i,depth,ms)=>{const c=new Chess(fens[i]),turn=c.turn();let e,best=null,alt=null,pv=[];
      if(c.in_checkmate())e={cp:turn==='w'?-CAP:CAP,mate:null,term:'mate'};
      else if(c.game_over())e={cp:0,mate:null,term:'draw'};
      else{const r=await sf.search(fens[i],depth,ms,{fen0:game.fen0,moves:game.plies.slice(0,i).map(p=>p.uci)});best=r.best;pv=r.pv&&r.pv[0]===best?r.pv:[best];const sg=turn==='w'?1:-1;if(r.second)alt={u:r.second.pv[0],...(r.second.mate!=null?{cp:null,mate:r.second.mate*sg}:{cp:(r.second.cp||0)*sg,mate:null})};
        e=r.mate!=null?{cp:null,mate:r.mate*sg}:{cp:(r.cp||0)*sg,mate:null}}
      ev[i]=e;bests[i]=best;alts[i]=alt;pvs[i]=pv};
    const part=Math.ceil(fens.length/E.length);let done=0;await Promise.all(E.map(async(s,k)=>{for(let i=k*part;i<Math.min(fens.length,(k+1)*part);i++){await look(s,i,depth,ms);tick(++done/fens.length)}}));
    /* second look: every move that may earn a brilliant or a great is searched again, deeper, together with the position after it */
    const R={ev,bests,alts,pvs,fens},stop=Date.now()+CFG.secondMs,seen=new Set();
    const again=[];for(const i of stars(game,R))for(const k of [i,i+1])if(!seen.has(k)){seen.add(k);again.push(k)}
    await Promise.all(E.map(async s=>{while(again.length&&Date.now()<stop)await look(s,again.shift(),depth+4,2500)}));
    /* what each brilliant buys: let the other side take the piece in the best way and follow the line */
    R.gifts={};for(const m of build(game,R,0).moves)if(m.cls==='brilliant'&&m.at&&Date.now()<stop+6000){const i=m.ply-1,c=new Chess(fens[i+1]),T=c.moves({verbose:true}).filter(x=>x.to===m.at&&x.captured).map(x=>x.from+x.to+(x.promotion||''));
      if(!T.length)continue;const r=await sf.search(fens[i+1],Math.max(16,depth),1500,{fen0:game.fen0,moves:game.plies.slice(0,i+1).map(p=>p.uci)},T);const v=new Chess(fens[i]).move({from:game.plies[i].uci.slice(0,2),to:game.plies[i].uci.slice(2,4),promotion:game.plies[i].uci[4]});
      R.gifts[i]=K.payoff(fens[i+1],m.at,r.pv,v&&v.captured,r.mate)}
    return R}
  finally{clearTimeout(killer);E.forEach(s=>s.close())}}
const sansOf=(fen,pv,n)=>{const c=new Chess(fen),o=[];for(const u of pv.slice(0,n)){const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;o.push(m.san)}return o};
const r1=x=>Math.round(x*10)/10;
/* opening until the book ends or move 10, endgame once 6 or fewer pieces (not counting kings and pawns) are left */
function phaseOf(fen,ply,bookEnd){const n=(fen.split(' ')[0].match(/[nbrq]/gi)||[]).length;return n<=6?'end':ply<Math.max(20,bookEnd)?'open':'mid'}
/* plies worth a second look: labelled brilliant or great now, or a piece was offered and the move is close to the best */
function stars(game,r){const out=build(game,r,0).moves;return out.filter(m=>m.cls==='great'||m.cls==='brilliant'||(m.offer&&m.drop<10)).sort((a,b)=>(b.offer||0)-(a.offer||0)).slice(0,10).map(m=>m.ply-1)}
function build(game,r,depth){
  const mk=()=>({t:{},acc:[],loss:[],ph:{open:[],mid:[],end:[]},n:Object.fromEntries(K.CLASSES.map(c=>[c,0]))}),sides={w:mk(),b:mk()};
  const moves=[],puzzles=[];let book=game.fen0.split(' ')[0]===START.split(' ')[0],bookEnd=0,opening=null,oppDrop=0,prev=null;
  if(book)for(const p of game.plies){const k=K.posKey(p.fenAfter);if(!OPEN.b.has(k))break;bookEnd++;if(OPEN.n[k])opening=OPEN.n[k]}
  game.plies.forEach((p,i)=>{const col=p.color,sign=col==='w'?1:-1,before=r.ev[i],after=r.ev[i+1],fen=r.fens[i],mine=e=>sign>0?wpOf(e):100-wpOf(e);
    const mates=after.term==='mate',ma=mates?100:mine(after),isBest=!!r.bests[i]&&r.bests[i]===p.uci,mb=isBest?Math.max(mine(before),0):mine(before);
    const pos=new Chess(fen),legal=pos.moves().length,mv=pos.move({from:p.uci.slice(0,2),to:p.uci.slice(2,4),promotion:p.uci[4]});
    /* best move other than the one played */
    const alt=isBest?(r.alts[i]?mine(r.alts[i]):null):mb,altForPuz=r.alts[i]?mine(r.alts[i]):null;
    const recapture=!!(mv.captured&&prev&&prev.captured&&prev.to===mv.to);
    const freeCapture=!!mv.captured&&!K.attackers(K.parse(p.fenAfter),K.sq(mv.to),col==='w'?'b':'w').length||K.winsBy(fen,p.uci)>=2;
    let off;const offer=()=>off===undefined?(off=K.offered(fen,mv,p.fenAfter,pos.moves({verbose:true}))):off;
    const cls=K.classify({inBook:i<bookEnd,legal,isBest,mates,before:mb,after:isBest?mb:ma,alt,oppDrop,recapture,freeCapture,check:/\+$/.test(i?game.plies[i-1].san:''),checked:after.term?null:mine(after),sac:offer,repeated:game.plies.slice(0,i).some(q=>K.posKey(q.fenAfter)===K.posKey(p.fenAfter))});
    const drop=isBest||mates?0:Math.max(0,mb-ma),s=sides[col],ac=moveAcc(drop);
    s.acc.push(ac);s.ph[phaseOf(fen,i,bookEnd)].push(ac);s.n[cls]++;s.loss.push(isBest||mates?0:Math.max(0,(cpOf(before)-cpOf(after))*sign));
    const line=isBest?[]:sansOf(fen,r.pvs[i],5),bestUci=r.bests[i];
    moves.push({ply:i+1,color:col,san:p.san,uci:p.uci,cls,drop:r1(drop),best:bestUci&&!isBest&&cls!=='brilliant'?{uci:bestUci,san:line[0]||null,line}:null,eval:ev2(after),evalBefore:ev2(before),...(!depth&&i>=bookEnd&&legal>1&&!mates&&drop<10&&(isBest?mb:ma)>=40&&offer()?{offer:off.v,at:off.at}:{}),...(depth&&cls==='brilliant'&&r.gifts&&r.gifts[i]?{gift:r.gifts[i]}:{})});
    /* puzzle: a position where one move stood out, either missed or found by this player */
    const bad=cls==='mistake'||cls==='blunder'||cls==='miss',star=cls==='brilliant'||cls==='great';
    if(bestUci&&legal>1&&((bad&&mb>=35&&altForPuz!=null&&(mb-altForPuz>=5||drop>=20))||star))
      puzzles.push({ply:i+1,color:col,k:star?'star':cls==='miss'?'miss':'mistake',cls,f:fen,u:star?p.uci:bestUci,s:star?p.san:line[0],p:p.san,d:Math.round(drop),mate:before.mate!=null&&before.mate*sign>0?Math.abs(before.mate):0});
    if(bad){const mt=K.motif({mateBefore:before.mate!=null&&before.mate*sign>0,mateAgainst:after.mate!=null&&after.mate*sign<0,bestFen:fen,best:bestUci,replyFen:p.fenAfter,reply:r.bests[i+1]});
      moves[i].t=mt;s.t[mt]=(s.t[mt]||0)+1;if(r.bests[i+1])moves[i].reply={uci:r.bests[i+1],san:sansOf(p.fenAfter,[r.bests[i+1]],1)[0]||null};
      const z=puzzles[puzzles.length-1];if(z&&z.ply===i+1)z.t=mt}
    oppDrop=i<bookEnd?0:drop;prev=mv});
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  const elo=k=>+(game.headers&&game.headers[k])||0;
  const side=(s,own)=>{const a=s.acc;if(!a.length)return {accuracy:null,acpl:null,counts:s.n,moves:0,phases:{},motifs:{},rating:null};
    const ph={};for(const k of['open','mid','end'])if(s.ph[k].length)ph[k]=Math.round(K.strict(avg(s.ph[k])));
    const acpl=Math.round(s.loss.reduce((x,y)=>x+Math.min(y,1000),0)/s.loss.length);
    return {accuracy:r1(K.strict(avg(a))),acpl,counts:s.n,moves:a.length,phases:ph,motifs:s.t,rating:K.gameRating(K.strict(avg(a)),a.length-s.n.book-s.n.forced,own),rated:own>0}};
  const W=side(sides.w,elo('WhiteElo')),B=side(sides.b,elo('BlackElo')),sum=k=>W.counts[k]+B.counts[k];
  const isBad=m=>['blunder','mistake','miss'].includes(m.cls);
  const turning=moves.filter(m=>m.cls==='brilliant'||m.cls==='great').slice(0,8).concat(moves.filter(isBad).sort((a,b)=>b.drop-a.drop).slice(0,6)).sort((a,b)=>a.ply-b.ply)
    .map(m=>({ply:m.ply,color:m.color,san:m.san,cls:m.cls,drop:m.drop,best:m.best&&m.best.san||null,eval:m.eval}));
  return {ok:true,v:5,engine:'Stockfish 19',depth,plies:moves.length,startFen:game.fen0,result:game.headers&&game.headers.Result||null,opening,
    white:W,black:B,summary:{blunders:sum('blunder'),mistakes:sum('mistake'),inaccuracies:sum('inaccuracy')},
    turning,moves,puzzles,series:r.ev.map(e=>cpOf(e)),evalStart:ev2(r.ev[0])}}
function ev2(e){return e.mate!=null?{mate:e.mate}:{cp:e.cp,...(e.term?{term:e.term}:{})}}
/* ---- queue + cache ---- */
let running=0;const waitq=[],cache=new Map(),jobs=new Map();
/* how far a running check is, 0..1, for the progress bar; null when unknown */
const progress=id=>jobs.has(id)?jobs.get(id):null;
function slot(){return new Promise((res,rej)=>{if(running<CFG.conc){running++;return res()}if(waitq.length>=CFG.maxQueue){const e=new Error('The analysis server is busy. Try again in a minute.');e.code='busy';return rej(e)}waitq.push(res)})}
function release(){const n=waitq.shift();if(n)n();else running--}
async function analyze(inp){
  const game=parseGame(inp||{});if(!game.plies.length)throw bad('That game has no moves');if(game.plies.length>CFG.maxPlies)throw bad('Game too long (max '+CFG.maxPlies+' moves)');
  /* one depth for everyone: the deep one */
  const depth=CFG.depth,job=typeof inp.job==='string'&&/^[a-z0-9]{8,24}$/.test(inp.job)&&jobs.size<500?inp.job:null;
  const k=crypto.createHash('sha1').update(game.fen0+'|'+game.plies.map(p=>p.uci).join(' ')+'|'+depth).digest('hex');
  const hit=cache.get(k);if(hit){cache.delete(k);cache.set(k,hit);return {...hit,cached:true,headers:game.headers}}
  if(job)jobs.set(job,0);let r;
  try{await slot()}catch(e){jobs.delete(job);throw e}
  try{r=await run(game,depth,f=>{if(job)jobs.set(job,Math.round(f*100)/100)})}catch(e){const er=new Error('Stockfish could not finish: '+(e&&e.message||e));er.code='engine';throw er}finally{release();jobs.delete(job)}
  const out=build(game,r,depth);out.sans=game.plies.map(p=>p.san);cache.set(k,out);if(cache.size>200)cache.delete(cache.keys().next().value);
  return {...out,headers:game.headers}}
module.exports={analyze,progress,parseGame,CFG,stats:()=>({running,queued:waitq.length,cached:cache.size})};
