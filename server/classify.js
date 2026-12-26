/* Move labels for game review. Pure functions, no engine and no I/O, so they can be tested on their own.
   The cut-offs are the ones Chess.com publishes for its expected-points table (win chance lost by a move):
     best 0, excellent up to 2%, good up to 5%, inaccuracy up to 10%, mistake up to 20%, blunder above that.
   Brilliant, great and miss follow its written rules. The exact formulas are not public, so labels can differ from theirs. */
'use strict';
const crypto=require('crypto'),{Chess}=require('../chess.js');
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
/* material a move really gives up: the opponent's best capture of a piece, minus what the move took and the best real capture back.
   Only legal captures count, so pins and checks are respected.  A pawn that just promoted is still only a pawn if it is taken. */
function sacrifice(fenAfter,oppMoves,mv,out){mv=mv||{};if(typeof mv==='string')mv={captured:mv};const me=fenAfter.split(' ')[1]==='w'?'b':'w';let best=0;
  const got=mv.captured?VAL[mv.captured]:0,piece=v=>v>=3?v:0;     // a piece given for pawns still counts as a sacrifice
  for(const m of oppMoves){if(!m.captured||m.captured==='p'||(mv.promotion&&m.to===mv.to))continue;const v=VAL[m.captured];if(v-piece(got)<=best)continue;
    const g=new Chess(fenAfter);if(!g.move({from:m.from,to:m.to,promotion:m.promotion}))continue;const b=parse(g.fen());let back=0;
    for(const c of g.moves({verbose:true}))if(c.captured)back=Math.max(back,captureGain(b,sq(c.from),sq(c.to),me));
    if(v-got-back>=1&&v-piece(got)-piece(back)>best){best=v-piece(got)-piece(back);if(out)out.sq=m.to}}
  return best}
/* the smallest loss among the other legal moves: if every move loses that much, nothing was offered, it was already gone */
function leastLoss(fen,played,stop){let least=99;const g=new Chess(fen);for(const m of g.moves({verbose:true})){if(m.from+m.to===played.slice(0,4))continue;g.move(m);const v=g.in_checkmate()?0:sacrifice(g.fen(),g.moves({verbose:true}),m);g.undo();if(v<least)least=v;if(least<=stop)break}return least}
/* was the piece on this square already there for the taking before the move? */
function wasHanging(fen,at){const f=fen.split(' ');f[1]=f[1]==='w'?'b':'w';f[3]='-';const g=new Chess();if(!g.load(f.join(' ')))return false;const M=g.moves({verbose:true}).filter(m=>m.to===at&&m.captured);return M.length>0&&sacrifice(f.join(' '),M,{})>=2}
/* what a player offered on purpose with this move: {v: material, left: the piece was already attacked and simply left there}, or null */
function offered(fen,mv,fenAfter,oppMoves){const o={},v=sacrifice(fenAfter,oppMoves,mv,o);if(v<2)return null;const least=leastLoss(fen,mv.from+mv.to,v-2);if(least!==99&&least>v-2)return null;return {v,at:o.sq,left:wasHanging(fen,o.sq===mv.to?mv.from:o.sq)}}
/* what a sacrifice buys. pv starts with the capture of the offered piece; mate is counted from there (negative: the taker is mated).
   -> {gave, take, next, win:[pieces, biggest first], pawns, net, mate} read off the engine's own line, nothing guessed */
function payoff(fenAfter,at,pv,got,mate){const g=new Chess(fenAfter),p=g.get(at);if(!p||!pv||!pv.length)return null;const san=[],St=[];let win=got?[got]:[],lost=[];
  for(const u of pv.slice(0,22)){const m=g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;san.push(m.san);if(m.captured)(m.color===p.color?win:lost).push(m.captured);if(m.promotion&&m.color===p.color)win.push(m.promotion==='q'?'q':m.promotion);
    const sum=L=>L.reduce((a,x)=>a+VAL[x],0);if(san.length%2===1||g.game_over())St.push({win:win.slice(),lost:lost.slice(),net:sum(win)-sum(lost)})}
  if(!san.length||!/x/.test(san[0]))return null;const o={gave:p.type,take:san[0],next:san[1]||null};if(mate!=null&&mate<0)return Object.assign(o,{mate:-mate,win:[],pawns:0,net:0});
  /* the first quiet moment from which the gain never drops away again (the reply after each of our moves is already counted) */
  const k=St.findIndex((s,i)=>i>0&&s.net>=1&&St.slice(i).every(t=>t.net>=1)),s=k<0?St[St.length-1]:St[k],W=s.win.slice(),L=s.lost.slice(1);
  for(const x of L){const i=W.findIndex(y=>y===x||(VAL[y]===3&&VAL[x]===3));if(i>=0)W.splice(i,1)}
  return Object.assign(o,{win:W.filter(x=>x!=='p').sort((a,b)=>VAL[b]-VAL[a]),pawns:W.filter(x=>x==='p').length,net:s.net,mate:null})}

/* x: {isBest, mates, inBook, legal, check, before, after, alt, checked, oppDrop, recapture, freeCapture, sac(), repeated}
   checked is the win chance after the move from the search of the next position: a second opinion on the move itself.
   before/after/alt are win chances (0..100) for the player who moved; alt is the best OTHER move, null if unknown */
const EASY=90;                              // about 6 pawns up: any sensible move wins
function classify(x){
  if(x.inBook)return 'book';
  if(x.legal===1)return 'forced';
  const drop=x.isBest||x.mates?0:Math.max(0,x.before-x.after);
  /* brilliant: a piece offered on purpose, the best move or as good as it, not already winning easily without it, and it really works */
  if((x.isBest||drop<1)&&!x.mates&&x.after>=50&&(x.checked==null||(x.checked>=50&&x.before-x.checked<4))&&x.alt!=null&&x.alt<EASY){const o=x.sac();
    /* ignoring an attack on a piece is only brilliant when nothing else comes close */
    if(o&&o.v>=2&&(!o.left||x.before-x.alt>=5))return 'brilliant'}
  if(x.isBest&&!x.mates&&!x.repeated&&!(x.check&&x.legal<=3)&&!x.recapture&&!x.freeCapture&&x.alt!=null&&x.before-x.alt>=10&&band(x.before)>band(x.alt))return 'great';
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
/* Accuracy: the plain average over the moves reads kinder than Chess.com's, so its distance from 100 is stretched.
   Fitted to 632 player scores in 316 Chess.com games of all levels that carry Chess.com's own number (off by 4 points on average).
   It is a calibration, not their formula. */
const STRETCH=2.05;
const strict=a=>a==null?null:Math.max(0,100-STRETCH*(100-a));
/* "Played like": what accuracy does a player of this rating normally reach (fitted to 1,192 scores of rated Chess.com players, 100 to 3200),
   and how far above or below that was this game? A short game says less, so it moves the number less.
   Averaged over many games it comes back to the player's own rating. Without a rating the start point is an ordinary club beginner. */
const USUAL=900,SPREAD=450,usual=r=>90.1-36.6*Math.exp(-r/1400);
function gameRating(acc,moves,own){if(acc==null||moves<8)return null;const r=own>0?own:USUAL,b=36.6/1400*Math.exp(-r/1400),noise=7+2590/moves,k=b*SPREAD*SPREAD/(b*b*SPREAD*SPREAD+noise);
  return Math.max(100,Math.min(3200,Math.round((r+k*(acc-usual(r)))/50)*50))}
module.exports={motif,forks,winsBy,strict,gameRating,usual,classify,sacrifice,leastLoss,wasHanging,offered,payoff,EASY,see,parse,sq,attackers,posKey,band,CLASSES,VAL};
