'use strict';
/* node server/review-test.js : move labels, sacrifice detection and the Chess.com importer (no engine, no network). */
const assert=require('assert'),http=require('http'),{Chess}=require('../chess.js');const ok=n=>console.log('PASS',n);
const K=require('./classify.js');
const base={isBest:false,mates:false,inBook:false,legal:30,before:60,after:60,alt:55,oppDrop:0,recapture:false,freeCapture:false,sac:()=>null},c=o=>K.classify({...base,...o});
for(const [d,want] of [[1,'excellent'],[3,'good'],[7,'inaccuracy'],[15,'mistake'],[30,'blunder']])assert.strictEqual(c({after:60-d}),want);ok('cut-offs 2/5/10/20');
assert.strictEqual(c({isBest:true}),'best');assert.strictEqual(c({inBook:true,after:40}),'book');assert.strictEqual(c({legal:1}),'forced');
assert.strictEqual(c({isBest:true,mates:true,before:100,alt:50,sac:()=>({v:9})}),'best');ok('best, book, only move, checkmate');
assert.strictEqual(c({isBest:true,before:80,after:80,alt:50}),'great');assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,recapture:true}),'best');assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,freeCapture:true}),'best');ok('great: only move that keeps the result, not a plain recapture');
assert.strictEqual(c({isBest:true,before:80,after:80,sac:()=>({v:3})}),'brilliant');assert.strictEqual(c({isBest:true,before:99,after:99,alt:98,sac:()=>({v:3})}),'best');assert.strictEqual(c({isBest:true,before:30,after:30,alt:20,sac:()=>({v:3})}),'best');ok('brilliant: sound sacrifice, not when already winning or losing');
assert.strictEqual(c({before:85,after:50,oppDrop:25}),'miss');assert.strictEqual(c({before:85,after:10,oppDrop:25}),'blunder');ok('miss vs blunder');
const S3=()=>({v:3}),L3=()=>({v:3,left:true});assert.strictEqual(c({after:58.5,alt:60,sac:S3}),'excellent');assert.strictEqual(c({after:59.5,alt:60,sac:S3}),'brilliant');assert.strictEqual(c({isBest:true,before:80,after:80,alt:78,checked:70,sac:S3}),'best');
assert.strictEqual(c({isBest:true,before:70,after:70,alt:68,sac:L3}),'best');assert.strictEqual(c({isBest:true,before:70,after:70,alt:60,sac:L3}),'brilliant');assert.strictEqual(c({isBest:true,before:95,after:95,alt:91,sac:S3}),'best');ok('brilliant: must be as good as the best, survive the second look, and be more than ignoring a threat');
assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,check:true,legal:2}),'best');assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,repeated:true}),'best');ok('great: not a forced king move or a repeated check');
const sac=(fen,m)=>{const g=new Chess(fen),v=g.move(m);assert(v,m);return K.sacrifice(g.fen(),g.moves({verbose:true}),v.captured)};
assert(sac('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16','Qb8+')>=8);ok('queen sacrifice (Opera game)');
assert.strictEqual(sac('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2','exd5'),0);
assert.strictEqual(sac('r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4','Bxc6'),0);ok('even trades are not sacrifices');
assert(sac('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 3','Bxf7+')>=3);ok('piece for a pawn is a sacrifice');
const off=(fen,m)=>{const g=new Chess(fen),v=g.move(m);assert(v,m);return K.offered(fen,v,g.fen(),g.moves({verbose:true}))};
assert.strictEqual(off('3r2k1/1P3ppp/8/8/8/8/5PPP/6K1 w - - 0 1','b8=Q'),null);ok('a new queen that is taken at once cost only a pawn');
assert.strictEqual(off('6k1/5ppp/8/8/1p6/N7/PP6/1K6 w - - 0 1','Ka1')&&off('6k1/5ppp/8/8/1p6/N7/PP6/1K6 w - - 0 1','Ka1').left,true);ok('a piece left under attack is noticed');
assert.strictEqual(off('7k/8/8/8/8/1pp5/pk6/N6K b - - 0 1'.replace(' b ',' w '),'Kg1'),null);ok('a piece that was lost anyway is not an offer');
{const o=off('rnbqkb1r/ppp1pppp/8/3p4/3PnP2/5K2/PPP1P1PP/RNBQ1BNR b kq - 3 4','Bg4+');assert(o&&o.v>=3&&!o.left);ok('Bg4+ gives a bishop to fork king and queen')}
{const f='rnbqkb1r/ppp1pppp/8/3p4/3PnP2/5K2/PPP1P1PP/RNBQ1BNR b kq - 3 4',g=new Chess(f);g.move('Bg4+');const p=K.payoff(g.fen(),'g4',['f3g4','e4f2','g4f3','f2d1','b1c3','d1c3','b2c3'],null,null);assert.deepStrictEqual([p.gave,p.take,p.next,p.win[0],p.mate],['b','Kxg4','Nf2+','q',null]);assert(p.net>=6);
assert.strictEqual(K.payoff(g.fen(),'g4',['f3g4','e4f2'],null,-3).mate,3);ok('a sacrifice explained: gives a bishop, wins the queen')}
assert.strictEqual(K.motif({mateBefore:true}),'missmate');assert.strictEqual(K.motif({mateAgainst:true}),'mate');
assert.strictEqual(K.motif({bestFen:'4k3/8/8/8/8/8/8/4K3 w - - 0 1',best:'e1e2',replyFen:'4k3/8/8/3r4/8/8/8/3QK3 b - - 0 1',reply:'d5d1'}),'hang');
assert.strictEqual(K.motif({bestFen:'4k3/8/8/8/8/8/8/4K3 w - - 0 1',best:'e1e2',replyFen:'4k3/8/8/8/1n6/8/8/R3K3 b - - 0 1',reply:'b4c2'}),'fork');
assert.strictEqual(K.motif({bestFen:'4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1',best:'d1d5',replyFen:'4k3/8/8/3q4/8/8/8/3RK3 b - - 0 1',reply:'e8e7'}),'free');ok('mistake types: mate, hanging, fork, free material');
assert.strictEqual(K.strict(100),100);for(let a=0;a<100;a++)assert(K.strict(a)<=K.strict(a+1)&&K.strict(a)<=a&&K.strict(a)>=0);assert(K.strict(88)>73&&K.strict(88)<78&&K.strict(97)>93);ok('accuracy: 100 stays 100, order kept, close to Chess.com');
assert.strictEqual(K.gameRating(80,5,300),null);assert(K.gameRating(85,30,800)>K.gameRating(60,30,800));
for(const r of [200,500,800,1200,1600,2000,2500,3000])assert(Math.abs(K.gameRating(K.usual(r),35,r)-r)<=25,'usual game '+r);
assert(K.gameRating(85,30,800)-800<=450&&K.gameRating(85,30,800)>1000);assert(K.gameRating(85,10,800)<K.gameRating(85,40,800));assert(K.gameRating(99,40)<=1600&&K.gameRating(65,30)<950);
ok('played like: a usual game gives your own rating, short games move it less, no rating means a careful guess');
/* match points: the rule Chess.com uses too (Glicko): little for beating a weaker player, more for a stronger one */
{process.env.RANK_DATA=require('path').join(require('os').tmpdir(),'gambit-rt-'+process.pid+'.json');const R=require('./rankings.js'),me={r:1000,rd:60,vol:.06},d=(o,s,rd)=>Math.round(R.glicko(me,{r:o,rd:rd||60,vol:.06},s).r-1000);
const up=[400,700,900,1000,1100,1300,1600].map(o=>d(o,1)),dn=[400,700,900,1000,1100,1300,1600].map(o=>d(o,0));for(let i=1;i<7;i++){assert(up[i]>=up[i-1]);assert(dn[i]>=dn[i-1])}
assert(up[1]<=3&&up[5]>=3*up[1]&&dn[1]<=-15&&dn[5]>=-4);assert(d(800,.5)<0&&d(1200,.5)>0);assert(d(1000,1,300)<d(1000,1));
ok('match points: beating a weaker player gives little, a stronger one a lot; losing is the mirror image')}
(async()=>{let hits=0,max=0,cur=0;const s=http.createServer((q,r)=>{hits++;cur++;max=Math.max(max,cur);setTimeout(()=>{cur--;r.setHeader('content-type','application/json');
    if(/ghost/.test(q.url)){r.statusCode=404;return r.end('{}')}
    r.end(JSON.stringify(/archives/.test(q.url)?{archives:['https://api.chess.com/pub/player/x/games/2024/01']}:{games:[{url:'u',pgn:'[Event "x"]\n\n1. e4 {[%clk 0:09:59]} 1... e5 {[%clk 0:09:58]} 1-0',rules:'chess',white:{username:'a',extra:1},black:{username:'b'},tcn:'zz'}]}))},20)});
  await new Promise(r=>s.listen(0,'127.0.0.1',r));process.env.CC_BASE='http://127.0.0.1:'+s.address().port+'/';const cc=require('./chesscom.js');
  const R=await Promise.all([cc.handle('Abc/games/2024/01'),cc.handle('abc/games/2024/01'),cc.handle('abc/games/archives'),cc.handle('abc/stats')]);
  assert.strictEqual(hits,3);assert.strictEqual(max,1);ok('importer: serial and cached');
  assert(/1\. e4 e5 1-0/.test(R[0].games[0].pgn),R[0].games[0].pgn);assert(!R[0].games[0].tcn);assert.deepStrictEqual(R[0].games[0].clk,[599,598]);ok('importer: clock comments removed');
  await assert.rejects(cc.handle('ghost/games/archives'),e=>e.http===404);
  for(const p of ['../x/stats','abc/../../y','abc/games/2024/13','a b/stats','abc','abc/clubs'])await assert.rejects(cc.handle(p),e=>e.http===400);assert.strictEqual(hits,4);ok('importer: only known URL shapes go out');
  s.close();console.log('ALL PASS')})().catch(e=>{console.error('FAIL',e);process.exit(1)});
