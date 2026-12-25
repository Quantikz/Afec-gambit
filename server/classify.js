/* Move labels for game review. Pure functions, no engine and no I/O, so they can be tested on their own.
   The cut-offs are the ones Chess.com publishes for its expected-points table (win chance lost by a move):
     best 0, excellent up to 2%, good up to 5%, inaccuracy up to 10%, mistake up to 20%, blunder above that.
   Brilliant, great and miss follow its written rules. The exact formulas are not public, so labels can differ from theirs. */
'use strict';
const crypto=require('crypto');
const CLASSES=['brilliant','great','best','excellent','good','book','forced','inaccuracy','mistake','miss','blunder'];
const VAL={p:1,n:3,b:3,r:5,q:9,k:100};
/* placement + side to move: transpositions still count as book */
const posKey=fen=>crypto.createHash('sha1').update(fen.split(' ').slice(0,2).join(' ')).digest('base64').slice(0,8);
const band=w=>w>=70?2:w<=30?0:1;            // winning, balanced, losing

/* ---- static exchange on a plain 64-square board ---- */
function parse(fen){const b=new Array(64).fill(null);let i=0;for(const ch of fen.split(' ')[0]){if(ch==='/')continue;if(/\d/.test(ch))i+=+ch;else{b[i++]={t:ch.toLowerCase(),c:ch===ch.toLowerCase()?'b':'w'}}}return b}
const sq=s=>(8-+s[1])*8+s.charCodeAt(0)-97;
const DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]],ORTH=[[1,0],[-1,0],[0,1],[0,-1]],KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
function attackers(b,t,col){const r=t>>3,f=t&7,o=[],at=(rr,ff)=>rr>=0&&rr<8&&ff>=0&&ff<8?rr*8+ff:-1;
  const pr=col==='w'?1:-1;for(const d of[-1,1]){const i=at(r+pr,f+d);if(i>=0&&b[i]&&b[i].c===col&&b[i].t==='p')o.push(i)}
  for(const[a,c]of KN){const i=at(r+a,f+c);if(i>=0&&b[i]&&b[i].c===col&&b[i].t==='n')o.push(i)}
  for(const[set,types]of[[DIAG,'bq'],[ORTH,'rq']])for(const[a,c]of set)for(let k=1;k<8;k++){const i=at(r+a*k,f+c*k);if(i<0)break;if(!b[i])continue;
    if(b[i].c===col&&(types.includes(b[i].t)||(k===1&&b[i].t==='k')))o.push(i);break}
  return o}
/* best material the side `col` can win by starting captures on square t (0 if none is worth it) */
function see(b,t,col){const v=b[t];if(!v)return 0;const A=attackers(b,t,col).sort((x,y)=>VAL[b[x].t]-VAL[b[y].t]);if(!A.length)return 0;
  const opp=col==='w'?'b':'w',from=A[0];if(b[from].t==='k'&&attackers(b,t,opp).length)return 0;return Math.max(0,captureGain(b,from,t,col))}
function captureGain(b,from,t,col){const opp=col==='w'?'b':'w',v=b[t],c=b.slice();c[t]=c[from];c[from]=null;return VAL[v.t]-see(c,t,opp)}
/* material a move really gives up: the opponent's best capture of a piece, minus what the move took and what can be won straight back */
function sacrifice(fenAfter,oppMoves,capturedByMove){const b=parse(fenAfter),me=fenAfter.split(' ')[1]==='w'?'b':'w';let best=0;
  const got=capturedByMove?VAL[capturedByMove]:0,piece=v=>v>=3?v:0;     // a piece given for pawns still counts as a sacrifice
  for(const m of oppMoves){if(!m.captured||m.captured==='p')continue;const to=sq(m.to),c=b.slice();c[to]=c[sq(m.from)];c[sq(m.from)]=null;
    let back=0;for(let i=0;i<64;i++)if(c[i]&&c[i].c!==me&&c[i].t!=='k')back=Math.max(back,see(c,i,me));
    const v=VAL[m.captured];if(v-got-back>=1)best=Math.max(best,v-piece(got)-piece(back))}
  return best}

/* x: {isBest, mates, inBook, legal, before, after, alt, oppDrop, recapture, freeCapture, sac()}
   before/after/alt are win chances (0..100) for the player who moved; alt is the best OTHER move, null if unknown */
function classify(x){
  if(x.inBook)return 'book';
  if(x.legal===1)return 'forced';
  const drop=x.isBest||x.mates?0:Math.max(0,x.before-x.after);
  if((x.isBest||drop<2)&&!x.mates&&x.after>=50&&x.alt!=null&&x.alt<95&&x.sac()>=2)return 'brilliant';
  if(x.isBest&&!x.mates&&!x.recapture&&!x.freeCapture&&x.alt!=null&&x.before-x.alt>=10&&band(x.before)>band(x.alt))return 'great';
  if(x.isBest||x.mates)return 'best';
  if(drop>=10&&x.oppDrop>=10&&x.before>=70&&x.after<70&&x.after>=35)return 'miss';
  if(drop<2)return 'excellent';if(drop<5)return 'good';if(drop<10)return 'inaccuracy';if(drop<20)return 'mistake';return 'blunder'}
/* why a move was bad, in the coach's words. x: {mateBefore, mateAgainst, bestFen, best, replyFen, reply} (fens before the move / after it, UCI moves) */
function winsBy(fen,u){const b=parse(fen),f=sq(u.slice(0,2)),t=sq(u.slice(2,4));return b[t]&&b[f]?captureGain(b,f,t,b[f].c):0}
function forks(fen,u){const b=parse(fen),f=sq(u.slice(0,2)),t=sq(u.slice(2,4)),p=b[f];if(!p)return false;b[t]=p;b[f]=null;const opp=p.c==='w'?'b':'w';let n=0;
  for(let i=0;i<64;i++)if(b[i]&&b[i].c===opp&&attackers(b,i,p.c).includes(t)&&(b[i].t==='k'||VAL[b[i].t]>VAL[p.t]||(VAL[b[i].t]>=3&&!attackers(b,i,opp).length)))n++;return n>=2}
function motif(x){
  if(x.mateBefore)return 'missmate';if(x.mateAgainst)return 'mate';
  if(x.reply&&winsBy(x.replyFen,x.reply)>=2)return 'hang';
  if(x.reply&&forks(x.replyFen,x.reply))return 'fork';
  if(x.best&&winsBy(x.bestFen,x.best)>=2)return 'free';
  return 'plan'}
/* Our raw accuracy reads kinder than Chess.com's. This curve was fitted to reviewed games that carry both numbers;
   100 stays 100 and order never changes. It is a calibration, not their formula. */
/* fitted between about 67 and 89 raw; below 67 there is nothing to fit, so it eases off in a straight line to 0 instead of punishing messy games twice */
const KNEE=33,AT=2.47*Math.pow(KNEE,0.866);
const strict=a=>{if(a==null)return null;const l=Math.max(0,Math.min(100,100-a));return 100-(l<=KNEE?Math.min(2*l,2.47*Math.pow(l,0.866)):AT+(l-KNEE)*(100-AT)/(100-KNEE))};
/* rough playing level for one game: half from the average centipawn loss, half anchored on the players' own ratings */
function gameRating(acpl,moves,own,opp){if(acpl==null||moves<12)return null;const c=Math.max(100,Math.min(2900,3100*Math.exp(-0.014*acpl))),r=[own,opp].filter(v=>v>0);
  const v=r.length?(c+r.reduce((a,b)=>a+b,0)/r.length)/2:c;return Math.round(v/50)*50}
module.exports={motif,forks,winsBy,strict,gameRating,classify,sacrifice,see,parse,sq,attackers,posKey,band,CLASSES,VAL};
