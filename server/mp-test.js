'use strict';
/* node server/mp-test.js : in-process end-to-end test of the multiplayer service (no external services needed). */
const http=require('http'),assert=require('assert'),os=require('os'),path=require('path');
process.env.GAMBIT_SECRET='test-secret-'+Date.now();process.env.MP_DATA=path.join(os.tmpdir(),'gmp-test-'+process.pid+'.json');
const WebSocket=require('ws');const reports=[];
const tc=http.createServer((q,s)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{reports.push({h:q.headers['x-gambit-secret'],b:JSON.parse(b)});s.setHeader('content-type','application/json');s.end(JSON.stringify({ok:true,match:{whiteDelta:162,blackDelta:-162}}))})});
const J=(port,p,o,h)=>new Promise((ok,no)=>{const d=o?JSON.stringify(o):null;const q=http.request({port,path:p,method:o?'POST':'GET',headers:Object.assign({'content-type':'application/json'},h||{})},r=>{let b='';r.on('data',x=>b+=x);r.on('end',()=>ok({s:r.statusCode,j:JSON.parse(b)}))});q.on('error',no);d&&q.write(d);q.end()});
class C{constructor(port,name){this.ws=new WebSocket('ws://127.0.0.1:'+port+'/mp/ws');this.st=null;this.seat=null;this.errs=[];this.w=[];
  this.ws.on('message',m=>{const o=JSON.parse(m);if(o.t==='state'){this.st=o;this.w=this.w.filter(f=>!f())}else if(o.t==='seat')this.seat=o;else if(o.t==='err')this.errs.push(o.error)});this.name=name}
  open(){return new Promise(r=>this.ws.on('open',r))}send(o){this.ws.send(JSON.stringify(o))}
  until(f,ms=3000){return new Promise((ok,no)=>{if(this.st&&f(this.st))return ok(this.st);const to=setTimeout(()=>no(new Error('timeout waiting; state='+JSON.stringify(this.st&&{s:this.st.status,r:this.st.result}))),ms);this.w.push(()=>{if(f(this.st)){clearTimeout(to);ok(this.st);return true}return false})})}}
(async()=>{
  const mp=require('./mp-server.js');await new Promise(r=>mp.server.listen(0,'127.0.0.1',r));const port=mp.server.address().port;
  await new Promise(r=>tc.listen(0,'127.0.0.1',r));mp.CFG.tcUrl='http://127.0.0.1:'+tc.address().port+'/report';mp.CFG.secret=process.env.GAMBIT_SECRET;
  const out=[];const ok=(n)=>{out.push('PASS '+n);console.log('PASS',n)};
  // a) create + invite link
  const cr=await J(port,'/mp/api/create',{side:'w',tc:'10+5',name:'Alice'});assert(cr.j.ok&&cr.j.room&&cr.j.key);assert(/^https:\/\/gambit\.playtraderscity\.com\/\?room=[a-z0-9]{8}$/.test(cr.j.link));ok('create room + invite link '+cr.j.link);
  const info=await J(port,'/mp/api/room/'+cr.j.room);assert.strictEqual(info.j.open,'b');ok('room info: open seat = b');
  // b) join via room id, fool's mate over WebSocket
  const A=new C(port),B=new C(port);await A.open();await B.open();
  A.send({t:'hello',room:cr.j.room,sk:cr.j.key});await A.until(s=>s.you==='w'&&s.status==='waiting');
  B.send({t:'hello',room:cr.j.room,name:'Bob'});await B.until(s=>s.you==='b'&&s.status==='active');ok('joiner took the open seat via invite link, game active');
  A.send({t:'move',from:'e2',to:'e5'});await new Promise(r=>setTimeout(r,150));assert(A.errs.includes('illegal move'));ok('illegal move rejected by chess.js');
  B.send({t:'move',from:'e7',to:'e5'});await new Promise(r=>setTimeout(r,150));assert(B.errs.includes('not your turn'));ok('out-of-turn move rejected');
  const mv=async(c,f,t)=>{c.send({t:'move',from:f,to:t});await new Promise(r=>setTimeout(r,80))};
  await mv(A,'f2','f3');await mv(B,'e7','e5');await mv(A,'g2','g4');await mv(B,'d8','h4');
  const fin=await A.until(s=>s.status==='over');assert.strictEqual(fin.result,'0-1');assert.strictEqual(fin.reason,'checkmate');assert.strictEqual(fin.moves.join(' '),'f3 e5 g4 Qh4#');ok("Fool's Mate f3 e5 g4 Qh4# -> checkmate, result 0-1 ("+fin.moves.join(' ')+")");
  assert.strictEqual(reports.length,0);ok('casual room is not reported to Traders City');
  // reconnect
  const A2=new C(port);await A2.open();A2.send({t:'hello',room:cr.j.room,sk:cr.j.key});const rs=await A2.until(s=>s.you==='w');assert.strictEqual(rs.moves.length,4);ok('reconnect with seat key restores state');
  // rematch swaps colours
  A2.send({t:'rematch'});B.send({t:'rematch'});await B.until(s=>s.status==='active'&&s.gameNo===2);assert.strictEqual(B.st.you,'w');ok('rematch starts game 2 with colours swapped');
  // c) rated internal room, resignation + report
  assert.strictEqual((await J(port,'/mp/api/internal/create',{white:{uid:'u1',name:'W'},black:{uid:'u2',name:'B'},tc:'none'})).s,401);ok('internal API rejects missing secret');
  const H={'x-gambit-secret':process.env.GAMBIT_SECRET};
  const ic=await J(port,'/mp/api/internal/create',{white:{uid:'u1',name:'Wanda',rating:500},black:{uid:'u2',name:'Bart',rating:500},tc:'none',rated:true},H);assert(ic.j.ok&&ic.j.keys.w&&ic.j.keys.b);
  const W=new C(port),K=new C(port);await W.open();await K.open();
  W.send({t:'hello',room:ic.j.room,sk:ic.j.keys.w});K.send({t:'hello',room:ic.j.room,sk:ic.j.keys.b});await K.until(s=>s.status==='active');
  const G=new C(port);await G.open();G.send({t:'hello',room:ic.j.room,name:'Eve'});await G.until(s=>s.you==='s');G.send({t:'resign'});await new Promise(r=>setTimeout(r,150));assert.strictEqual(W.st.status,'active');ok('stranger without seat key is only a spectator and cannot act');
  await mv(W,'f2','f3');await mv(K,'e7','e5');await mv(W,'g2','g4');await mv(K,'d8','h4');await W.until(s=>s.status==='over');
  await new Promise(r=>setTimeout(r,500));assert.strictEqual(reports.length,1);const rp=reports[0];assert.strictEqual(rp.h,process.env.GAMBIT_SECRET);assert.strictEqual(rp.b.result,'0-1');assert.strictEqual(rp.b.whiteUid,'u1');assert.strictEqual(rp.b.blackUid,'u2');assert.strictEqual(rp.b.reason,'checkmate');assert.strictEqual(rp.b.plies,4);
  ok('rated checkmate reported once to Traders City with authoritative moves '+rp.b.moves.join(','));
  const done=await W.until(s=>!!s.ratingResult);assert.strictEqual(done.ratingResult.blackDelta,-162);ok('rating result pushed to both players');
  // open-seat TC link room: guests cannot take it, internal seat can
  const lk=await J(port,'/mp/api/internal/create',{white:{uid:'u9',name:'Host'},tc:'none',rated:true},H);const E=new C(port);await E.open();E.send({t:'hello',room:lk.j.room,name:'Guest'});await E.until(s=>s.you==='s');ok('rated link room: anonymous guest cannot take the seat');
  const sd=await J(port,'/mp/api/internal/seat',{room:lk.j.room,uid:'u8',name:'Joiner',rating:500},H);assert(sd.j.ok&&sd.j.seat==='b');const sd2=await J(port,'/mp/api/internal/seat',{room:lk.j.room,uid:'u7',name:'Late'},H);assert.strictEqual(sd2.s,409);ok('internal seat assignment works and a third player is refused');
  console.log('ALL '+out.length+' CHECKS PASSED');process.exit(0)})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
