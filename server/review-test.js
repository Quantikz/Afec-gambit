'use strict';
/* node server/review-test.js : move labels, sacrifice detection and the Chess.com importer (no engine, no network). */
const assert=require('assert'),http=require('http'),{Chess}=require('../chess.js');const ok=n=>console.log('PASS',n);
const K=require('./classify.js');
const base={isBest:false,mates:false,inBook:false,legal:30,before:60,after:60,alt:55,oppDrop:0,recapture:false,freeCapture:false,sac:()=>0},c=o=>K.classify({...base,...o});
for(const [d,want] of [[1,'excellent'],[3,'good'],[7,'inaccuracy'],[15,'mistake'],[30,'blunder']])assert.strictEqual(c({after:60-d}),want);ok('cut-offs 2/5/10/20');
assert.strictEqual(c({isBest:true}),'best');assert.strictEqual(c({inBook:true,after:40}),'book');assert.strictEqual(c({legal:1}),'forced');
assert.strictEqual(c({isBest:true,mates:true,before:100,alt:50,sac:()=>9}),'best');ok('best, book, only move, checkmate');
assert.strictEqual(c({isBest:true,before:80,after:80,alt:50}),'great');assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,recapture:true}),'best');assert.strictEqual(c({isBest:true,before:80,after:80,alt:50,freeCapture:true}),'best');ok('great: only move that keeps the result, not a plain recapture');
assert.strictEqual(c({isBest:true,before:80,after:80,sac:()=>3}),'brilliant');assert.strictEqual(c({isBest:true,before:99,after:99,alt:98,sac:()=>3}),'best');assert.strictEqual(c({isBest:true,before:30,after:30,alt:20,sac:()=>3}),'best');ok('brilliant: sound sacrifice, not when already winning or losing');
assert.strictEqual(c({before:85,after:50,oppDrop:25}),'miss');assert.strictEqual(c({before:85,after:10,oppDrop:25}),'blunder');ok('miss vs blunder');
const sac=(fen,m)=>{const g=new Chess(fen),v=g.move(m);assert(v,m);return K.sacrifice(g.fen(),g.moves({verbose:true}),v.captured)};
assert(sac('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16','Qb8+')>=8);ok('queen sacrifice (Opera game)');
assert.strictEqual(sac('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2','exd5'),0);
assert.strictEqual(sac('r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4','Bxc6'),0);ok('even trades are not sacrifices');
assert(sac('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 3','Bxf7+')>=3);ok('piece for a pawn is a sacrifice');
(async()=>{let hits=0,max=0,cur=0;const s=http.createServer((q,r)=>{hits++;cur++;max=Math.max(max,cur);setTimeout(()=>{cur--;r.setHeader('content-type','application/json');
    if(/ghost/.test(q.url)){r.statusCode=404;return r.end('{}')}
    r.end(JSON.stringify(/archives/.test(q.url)?{archives:['https://api.chess.com/pub/player/x/games/2024/01']}:{games:[{url:'u',pgn:'[Event "x"]\n\n1. e4 {[%clk 0:09:59]} 1... e5 {[%clk 0:09:58]} 1-0',rules:'chess',white:{username:'a',extra:1},black:{username:'b'},tcn:'zz'}]}))},20)});
  await new Promise(r=>s.listen(0,'127.0.0.1',r));process.env.CC_BASE='http://127.0.0.1:'+s.address().port+'/';const cc=require('./chesscom.js');
  const R=await Promise.all([cc.handle('Abc/games/2024/01'),cc.handle('abc/games/2024/01'),cc.handle('abc/games/archives'),cc.handle('abc/stats')]);
  assert.strictEqual(hits,3);assert.strictEqual(max,1);ok('importer: serial and cached');
  assert(/1\. e4 e5 1-0/.test(R[0].games[0].pgn),R[0].games[0].pgn);assert(!R[0].games[0].tcn);ok('importer: clock comments removed');
  await assert.rejects(cc.handle('ghost/games/archives'),e=>e.http===404);
  for(const p of ['../x/stats','abc/../../y','abc/games/2024/13','a b/stats','abc','abc/clubs'])await assert.rejects(cc.handle(p),e=>e.http===400);assert.strictEqual(hits,4);ok('importer: only known URL shapes go out');
  s.close();console.log('ALL PASS')})().catch(e=>{console.error('FAIL',e);process.exit(1)});
