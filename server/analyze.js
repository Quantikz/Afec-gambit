/* Afec Gambit full-game analysis with native Stockfish 19 (one short-lived UCI process per job, bounded queue).
   analyze({pgn|moves,fen,depth}) -> {ok, ...}  |  throws Error with .code ('bad'|'busy'|'engine')  */
'use strict';
const {spawn}=require('child_process'),crypto=require('crypto');
// prefer Stockfish 19, fall back to 18, then 17.1, if a newer binary is missing
const fsx=require('fs');const SFB='/opt/afec-gambit/bin/';
const pickBin=()=>['stockfish19','stockfish18','stockfish17'].map(n=>SFB+n).find(p=>fsx.existsSync(p))||SFB+'stockfish17';
const {Chess}=require('../chess.js');
const CFG={bin:process.env.SF_BIN||pickBin(),nice:process.env.AN_NICE||'15',conc:+process.env.AN_CONC||2,maxQueue:+process.env.AN_QUEUE||6,
  hash:+process.env.AN_HASH||32,defDepth:+process.env.AN_DEPTH||12,posMs:+process.env.AN_POS_MS||1500,jobMs:+process.env.AN_JOB_MS||110000,maxPlies:300};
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
  line(l){for(const w of [...this.waiters]){if(w.test(l)){this.waiters.splice(this.waiters.indexOf(w),1);w.res(l)}}if(this.cur&&l.startsWith('info ')&&/ score /.test(l)&&!/ (lowerbound|upperbound) /.test(l))this.cur.info=l}
  send(s){if(!this.dead)this.p.stdin.write(s+'\n')}
  until(test,ms){return new Promise((res,rej)=>{const w={test,res,rej};this.waiters.push(w);setTimeout(()=>{const i=this.waiters.indexOf(w);if(i>=0){this.waiters.splice(i,1);rej(new Error('engine timeout'))}},ms)})}
  async init(){this.send('uci');await this.until(l=>l==='uciok',8000);this.send('setoption name Threads value 1');this.send('setoption name Hash value '+CFG.hash);this.send('setoption name UCI_AnalyseMode value true');this.send('isready');await this.until(l=>l==='readyok',8000)}
  async search(fen,depth){this.cur={info:null};this.send('position fen '+fen);this.send('go depth '+depth+' movetime '+CFG.posMs);
    const bm=await this.until(l=>l.startsWith('bestmove'),CFG.posMs+8000);const info=this.cur.info;this.cur=null;
    const best=bm.split(/\s+/)[1];let cp=null,mate=null;
    if(info){const m=/ score (cp|mate) (-?\d+)/.exec(info);if(m){if(m[1]==='cp')cp=+m[2];else mate=+m[2]}}
    return {best:best&&best!=='(none)'?best:null,cp,mate}}
  close(){try{this.send('quit')}catch(e){}try{this.p.kill('SIGKILL')}catch(e){}}}
/* ---- scoring ---- */
const CAP=1000;
const wpOf=e=>{if(e.mate!=null)return e.mate>0?100:e.mate<0?0:50;const cp=Math.max(-CAP,Math.min(CAP,e.cp));return 50+50*(2/(1+Math.exp(-0.00368208*cp))-1)};
const cpOf=e=>e.mate!=null?(e.mate>0?CAP:-CAP):Math.max(-CAP,Math.min(CAP,e.cp));
const moveAcc=d=>Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*d)-3.1669));
function classify(drop,isBest){if(isBest)return 'best';if(drop<5)return 'good';if(drop<10)return 'inaccuracy';if(drop<20)return 'mistake';return 'blunder'}
async function run(game,depth){
  const sf=new SF();const killer=setTimeout(()=>sf.close(),CFG.jobMs);
  try{await sf.init();const fens=[game.fen0,...game.plies.map(p=>p.fenAfter)],ev=[],bests=[];
    for(let i=0;i<fens.length;i++){const c=new Chess(fens[i]),turn=c.turn();let e,best=null;
      if(c.in_checkmate())e={cp:turn==='w'?-CAP:CAP,mate:null,term:'mate'};
      else if(c.game_over())e={cp:0,mate:null,term:'draw'};
      else{const r=await sf.search(fens[i],depth);best=r.best;const sg=turn==='w'?1:-1;
        e=r.mate!=null?{cp:null,mate:r.mate*sg}:{cp:(r.cp||0)*sg,mate:null}}
      ev.push(e);bests.push(best)}
    return {ev,bests,fens}}
  finally{clearTimeout(killer);sf.close()}}
function build(game,r,depth){
  const sides={w:{acc:[],loss:[],n:{best:0,good:0,inaccuracy:0,mistake:0,blunder:0}},b:{acc:[],loss:[],n:{best:0,good:0,inaccuracy:0,mistake:0,blunder:0}}};
  const moves=[];
  game.plies.forEach((p,i)=>{const col=p.color,sign=col==='w'?1:-1,before=r.ev[i],after=r.ev[i+1];
    const wb=wpOf(before),wa=wpOf(after),mb=sign>0?wb:100-wb,ma=sign>0?wa:100-wa;
    const isBest=r.bests[i]&&r.bests[i]===p.uci;const drop=isBest?0:Math.max(0,mb-ma);const cls=classify(drop,isBest);
    let bestSan=null;if(r.bests[i]){try{const c=new Chess(i===0?game.fen0:game.plies[i-1].fenAfter);const b=r.bests[i];const mv=c.move({from:b.slice(0,2),to:b.slice(2,4),promotion:b[4]});bestSan=mv&&mv.san}catch(e){}}
    const s=sides[col];s.acc.push(moveAcc(drop));s.n[cls]++;s.loss.push(isBest?0:Math.max(0,(cpOf(before)-cpOf(after))*sign));
    moves.push({ply:i+1,color:col,san:p.san,uci:p.uci,cls,drop:Math.round(drop*10)/10,best:r.bests[i]&&!isBest?{uci:r.bests[i],san:bestSan}:null,
      eval:ev2(after),evalBefore:ev2(before)})});
  const side=s=>{const a=s.acc;if(!a.length)return {accuracy:null,acpl:null,counts:s.n,moves:0};
    const ar=a.reduce((x,y)=>x+y,0)/a.length,hm=a.length/a.reduce((x,y)=>x+1/Math.max(a_(y),1),0);
    return {accuracy:Math.round(((ar+hm)/2)*10)/10,acpl:Math.round(s.loss.reduce((x,y)=>x+Math.min(y,1000),0)/s.loss.length),counts:s.n,moves:a.length}};
  const W=side(sides.w),B=side(sides.b);
  const turning=moves.filter(m=>m.cls==='blunder'||m.cls==='mistake').sort((a,b)=>b.drop-a.drop).slice(0,5).sort((a,b)=>a.ply-b.ply)
    .map(m=>({ply:m.ply,color:m.color,san:m.san,cls:m.cls,drop:m.drop,best:m.best&&m.best.san||null,eval:m.eval}));
  return {ok:true,engine:'Stockfish 19',depth,plies:moves.length,startFen:game.fen0,result:game.headers&&game.headers.Result||null,
    white:W,black:B,summary:{blunders:W.counts.blunder+B.counts.blunder,mistakes:W.counts.mistake+B.counts.mistake,inaccuracies:W.counts.inaccuracy+B.counts.inaccuracy},
    turning,moves,series:r.ev.map(e=>cpOf(e)),evalStart:ev2(r.ev[0])}}
const a_=x=>x;
function ev2(e){return e.mate!=null?{mate:e.mate}:{cp:e.cp,...(e.term?{term:e.term}:{})}}
/* ---- queue + cache ---- */
let running=0;const waitq=[],cache=new Map();
function slot(){return new Promise((res,rej)=>{if(running<CFG.conc){running++;return res()}if(waitq.length>=CFG.maxQueue){const e=new Error('The analysis server is busy. Try again in a minute.');e.code='busy';return rej(e)}waitq.push(res)})}
function release(){const n=waitq.shift();if(n)n();else running--}
async function analyze(inp){
  const game=parseGame(inp||{});if(!game.plies.length)throw bad('That game has no moves');if(game.plies.length>CFG.maxPlies)throw bad('Game too long (max '+CFG.maxPlies+' moves)');
  const depth=Math.max(8,Math.min(14,Math.round(+(inp&&inp.depth)||CFG.defDepth)));
  const k=crypto.createHash('sha1').update(game.fen0+'|'+game.plies.map(p=>p.uci).join(' ')+'|'+depth).digest('hex');
  const hit=cache.get(k);if(hit){cache.delete(k);cache.set(k,hit);return {...hit,cached:true,headers:game.headers}}
  await slot();let r;
  try{r=await run(game,depth)}catch(e){const er=new Error('Stockfish could not finish: '+(e&&e.message||e));er.code='engine';throw er}finally{release()}
  const out=build(game,r,depth);out.sans=game.plies.map(p=>p.san);cache.set(k,out);if(cache.size>60)cache.delete(cache.keys().next().value);
  return {...out,headers:game.headers}}
module.exports={analyze,parseGame,CFG,stats:()=>({running,queued:waitq.length,cached:cache.size})};
