/* Afec Gambit: player identity, Rankings (leaderboard) and Stockfish game analysis (PGN / moves).  Plain JS, needs chess.js (Chess).
   GGA.auth()            {init, pid, handle}: Telegram initData (verified by the server), a private local player id, an editable handle
   GGA.openLeaderboard() top players + your rating card + your recent games
   GGA.openAnalyze(o)    o={pgn|moves,fen,title}: full Stockfish 17.1 game analysis; with no game it shows a paste box + recent games
   GGA.makePgn(o)        build a PGN;  GGA.recordLocal(pgn,title) remember a game for the "recent games" list;  GGA.copy(text,msg) */
(function(){'use strict';
var API='/mp/api',LS=function(k,v){try{if(v===undefined){var x=localStorage.getItem(k);return x}localStorage.setItem(k,v)}catch(e){return null}};
function rnd(n){var a=new Uint8Array(n),o='';try{crypto.getRandomValues(a)}catch(e){for(var i=0;i<n;i++)a[i]=Math.floor(Math.random()*256)}var cs='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';for(var j=0;j<n;j++)o+=cs[a[j]%62];return o}
function pid(){var p=LS('gb-pid');if(!p||!/^[A-Za-z0-9_-]{16,64}$/.test(p)){p=rnd(28);LS('gb-pid',p)}return p}
function tgInit(){try{var w=window.Telegram&&window.Telegram.WebApp;if(w&&w.initData)return w.initData;var h=new URLSearchParams((location.hash||'').slice(1)).get('tgWebAppData');return h||''}catch(e){return ''}}
function handle(){var h=LS('gb-handle');if(h)return h;try{if(typeof SET!=='undefined'&&SET.name&&SET.name!=='Afec')return SET.name}catch(e){}return ''}
function auth(){var a={pid:pid(),handle:handle()},i=tgInit();if(i)a.init=i;return a}
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
function post(path,body,ms){var ac=window.AbortController?new AbortController():null,t=ac&&setTimeout(function(){ac.abort()},ms||30000);
  return fetch(API+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:ac?ac.signal:undefined}).then(function(r){return r.json().catch(function(){return {ok:false,error:'Bad server answer'}})}).catch(function(e){return {ok:false,error:e&&e.name==='AbortError'?'The analysis took too long. Try a shorter game.':'Network error, check your connection'}}).then(function(j){clearTimeout(t);return j})}
function toast(t){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#23272c;color:#e6e8eb;padding:10px 16px;border-radius:20px;z-index:400;font-weight:600;max-width:90vw;text-align:center';document.body.appendChild(d);setTimeout(function(){d.remove()},2000)}
function copy(t,msg){var done=function(){toast(msg||'Copied')};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done).catch(fb)}else fb();
  function fb(){try{var a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();var ok=document.execCommand('copy');a.remove();if(ok)return done()}catch(e){}prompt('Copy this',t)}}
/* ---- PGN + local recent games ---- */
function makePgn(o){var q=function(v){return String(v==null?'':v).replace(/[\\"\r\n]/g,"'")},d=o.date||new Date().toISOString().slice(0,10).replace(/-/g,'.'),res=o.result||'*';
  var H=[['Event',o.event||'Afec Gambit game'],['Site','gambit.playtraderscity.com'],['Date',d],['White',o.white||'White'],['Black',o.black||'Black'],['Result',res]];
  if(o.fen&&o.fen.split(' ')[0]!=='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'){H.push(['SetUp','1'],['FEN',o.fen])}
  var mt='';(o.sans||[]).forEach(function(m,i){mt+=(i%2===0?(i/2+1)+'. ':'')+m+' '});
  return H.map(function(x){return '['+x[0]+' "'+q(x[1])+'"]'}).join('\n')+'\n\n'+(mt+res).trim()}
function recordLocal(pgn,title){try{var L=JSON.parse(LS('gb-pgns')||'[]');L=L.filter(function(x){return x.pgn!==pgn});L.unshift({pgn:pgn,t:title||'Game',d:new Date().toISOString().slice(0,10)});LS('gb-pgns',JSON.stringify(L.slice(0,10)))}catch(e){}}
function localGames(){try{return JSON.parse(LS('gb-pgns')||'[]')}catch(e){return []}}
/* ---- overlay shell ---- */
var css='#gga{position:fixed;inset:0;z-index:210;background:#0f1114;color:#e6e8eb;display:flex;flex-direction:column;overflow-y:auto;font:15px/1.4 Roboto,system-ui,sans-serif;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);padding-top:max(env(safe-area-inset-top,0px),var(--tg-safe-top,0px),var(--tg-js-top,0px),var(--tg-content-safe-top,0px))}#gga[hidden]{display:none}'
+'#gga .mh{display:flex;align-items:center;gap:8px;padding:8px 10px;min-height:56px}#gga .mh h1{flex:1;margin:0;font-size:18px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
+'#gga .b{border:0;border-radius:22px;min-height:44px;padding:0 16px;background:#66d9b8;color:#00382b;font-weight:700;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}#gga .b.ton{background:#2b3a35;color:#a6f2d9}#gga .b.out{background:transparent;border:1px solid #3a4048;color:#e6e8eb}#gga .b.sm{min-height:38px;padding:0 13px;font-size:14px}#gga .b[disabled]{opacity:.45}'
+'#gga .c{background:#1a1d21;border-radius:20px;padding:14px;margin:6px 12px;display:flex;flex-direction:column;gap:10px}#gga .c h2{margin:0;font-size:17px}#gga .mut{color:#a3aab3}#gga .sm{font-size:13px}#gga .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}'
+'#gga textarea,#gga input{background:#0f1114;border:1px solid #3a4048;border-radius:14px;color:#e6e8eb;padding:10px 12px;width:100%;box-sizing:border-box;font:13px/1.5 ui-monospace,Menlo,monospace}#gga input{font:15px Roboto,system-ui,sans-serif;min-height:44px}'
+'#gga .tabs{display:flex;gap:6px;padding:0 12px}#gga .tabs button{flex:1;min-height:40px;border-radius:20px;border:1px solid #3a4048;background:transparent;color:#e6e8eb;font-weight:600;cursor:pointer}#gga .tabs button.on{background:#66d9b8;border-color:#66d9b8;color:#00382b}'
+'#gga .big{font-size:40px;font-weight:800;line-height:1.1}#gga .lr{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #262a30}#gga .lr:last-child{border:0}#gga .lr.you{background:#1f4a3b;border-radius:12px;padding-left:8px;padding-right:8px}#gga .rk{width:30px;text-align:right;color:#a3aab3;font-weight:700}#gga .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}#gga .el{font-weight:800;font-variant-numeric:tabular-nums}'
+'#gga .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#gga .st{background:#23272c;border-radius:16px;padding:10px 12px}#gga .st b{display:block;font-size:26px;font-weight:800}'
+'#gga .bd{position:relative;width:min(100vw - 24px,56vh,460px);aspect-ratio:1;margin:0 auto;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);border-radius:10px;overflow:hidden}#gga .sq{position:relative;display:grid;place-items:center}#gga .sq.l{background:#c7d0da}#gga .sq.d{background:#6f8299}#gga .sq img{width:92%;height:92%;pointer-events:none}#gga .sq.lm::before{content:"";position:absolute;inset:0;background:rgba(255,214,10,.38)}#gga .sq.bm::before{content:"";position:absolute;inset:0;background:rgba(58,167,109,.6)}'
+'#gga .mvs{display:flex;flex-wrap:wrap;gap:2px 4px;font-size:14px}#gga .mvs b{color:#7d8590;font-weight:600;padding:4px 0 4px 6px}#gga .mvs button{border:0;background:transparent;color:#e6e8eb;font:600 14px Roboto,system-ui,sans-serif;padding:5px 7px;border-radius:8px;cursor:pointer}#gga .mvs button.cur{background:#3a5a8c}'
+'#gga .best{color:#66d9b8}#gga .good{color:#c3c9d0}#gga .inaccuracy{color:#ffd60a}#gga .mistake{color:#ff9f43}#gga .blunder{color:#ff6b6b}#gga .tag{display:inline-block;font-weight:800;font-size:12px;padding:1px 8px;border-radius:99px;color:#111}#gga .tag.best{background:#66d9b8}#gga .tag.good{background:#8a929c}#gga .tag.inaccuracy{background:#ffd60a}#gga .tag.mistake{background:#ff9f43}#gga .tag.blunder{background:#ff6b6b}'
+'#gga .spin{width:28px;height:28px;border-radius:50%;border:4px solid #2b3a35;border-top-color:#66d9b8;animation:ggs 1s linear infinite;margin:10px auto}@keyframes ggs{to{transform:rotate(360deg)}}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var root=document.createElement('div');root.id='gga';root.hidden=true;root.setAttribute('role','dialog');document.body.appendChild(root);
var $=function(s){return root.querySelector(s)};
var gen=0;
function closeAll(){gen++;root.hidden=true;root.innerHTML=''}
function goHome(){closeAll();if(window.GMP&&GMP.home){GMP.home();return}if(typeof window.gambitHome==='function')window.gambitHome();else location.href='/'}
function HDR(t){return '<div class="mh"><button class="b ton sm" id="gh" aria-label="Home">⌂ Home</button><button class="b out sm" id="gb" aria-label="Back">‹ Back</button><h1>'+esc(t)+'</h1></div>'}
function hdrWire(){$('#gh').onclick=goHome;$('#gb').onclick=closeAll}
/* ---- Rankings ---- */
var lbTab='top',meData=null;
function openLeaderboard(){var my=++gen;root.hidden=false;root.innerHTML=HDR('Rankings')+'<div class="c"><div class="spin"></div><div class="sm mut" style="text-align:center">Loading…</div></div>';hdrWire();
  Promise.all([post('/leaderboard',{auth:auth(),limit:50},15000),post('/me',{auth:auth()},15000)]).then(function(a){if(my===gen)drawLb(a[0],a[1])})}
function eloLine(c){return c.rank?'#'+c.rank+' of '+c.total:'Unranked: play a ranked game'}
function drawLb(L,M){
  if(!L.ok||!M.ok){root.innerHTML=HDR('Rankings')+'<div class="c"><div>'+esc(L.error||M.error||'Could not load rankings')+'</div><button class="b" id="rt">Retry</button></div>';hdrWire();$('#rt').onclick=openLeaderboard;return}
  meData=M;var c=M.card,id=M.identity,web=id&&id.kind==='web';
  var who=id?(id.kind==='tg'?'Telegram '+(id.username?'@'+esc(id.username):esc(id.name)):'Guest: '+esc(id.name)):'Not signed in';
  var card='<div class="c"><div class="row" style="justify-content:space-between"><div><div class="sm mut">'+who+'</div><div class="big">'+c.rating+'</div><div class="sm mut">Elo · '+eloLine(c)+(c.provisional&&c.games?' · provisional':'')+'</div></div><div class="sm" style="text-align:right">W '+c.w+' · L '+c.l+' · D '+c.d+'<br><span class="mut">Peak '+c.peak+'</span></div></div>'
   +(M.tgInvalid?'<div class="sm" style="color:#ffb4b4">Telegram sign-in could not be verified, so you are ranked as a guest.</div>':'')
   +(web?'<div class="sm mut">Your name on the leaderboard</div><div class="row"><input id="hn" maxlength="20" value="'+esc(id.name)+'" placeholder="Your name" style="flex:1"><button class="b ton sm" id="hs">Save</button></div>':'')+'</div>';
  var rows=L.players.length?L.players.map(function(p){return '<div class="lr'+(p.you?' you':'')+'"><span class="rk">'+p.rank+'</span><span class="nm">'+(p.tg?'✈ ':'')+esc(p.name)+'</span><span class="sm mut">'+p.w+'-'+p.l+'-'+p.d+'</span><span class="el">'+p.rating+'</span></div>'}).join(''):'<div class="sm mut">No ranked games yet. Create a ranked room and play a friend to get on the board.</div>';
  var hist=M.history||[];
  var hrows=hist.length?hist.map(function(h,i){return '<div class="lr"><span class="tag '+(h.res==='W'?'best':h.res==='L'?'blunder':'good')+'">'+h.res+'</span><span class="nm">vs '+esc(h.opp)+' <span class="sm mut">'+h.rating+'</span></span><span class="el" style="color:'+(h.delta>=0?'#66d9b8':'#ff9f9f')+'">'+(h.delta>=0?'+':'')+h.delta+'</span><button class="b ton sm" data-an="'+i+'">Analyze</button></div>'}).join(''):'<div class="sm mut">Your finished ranked games show here with the Elo change and PGN.</div>';
  root.innerHTML=HDR('Rankings')+card+'<div class="tabs"><button data-t="top" class="'+(lbTab==='top'?'on':'')+'">Top players</button><button data-t="my" class="'+(lbTab==='my'?'on':'')+'">My games</button></div>'
   +'<div class="c">'+(lbTab==='top'?'<h2>Top players</h2>'+rows:'<h2>My recent games</h2>'+hrows)+'</div><div class="c"><button class="b ton" id="ba">Analyze a game / PGN</button></div>';
  hdrWire();root.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){lbTab=b.dataset.t;drawLb(L,M)}});
  root.querySelectorAll('[data-an]').forEach(function(b){b.onclick=function(){var h=hist[+b.dataset.an];openAnalyze({pgn:h.pgn,title:'vs '+h.opp})}});
  $('#ba').onclick=function(){openAnalyze({})};
  var hs=$('#hs');if(hs)hs.onclick=function(){var v=($('#hn').value||'').replace(/[^\p{L}\p{N} _.\-]/gu,'').trim().slice(0,20);if(!v)return toast('Type a name first');LS('gb-handle',v);var g0=gen;mineV=null;post('/me',{auth:auth()},15000).then(function(m){toast(m.ok?'Name saved':'Could not save');if(g0===gen)openLeaderboard()})}}
/* ---- Analysis ---- */
var A=null,sel=0,fens=[],depthPick=12;
var GL={best:'',good:'',inaccuracy:'?!',mistake:'?',blunder:'??'};
var LBL={best:'Best',good:'Good',inaccuracy:'Inaccuracy',mistake:'Mistake',blunder:'Blunder'};
function evTxt(e){if(!e)return '';if(e.mate!=null)return '#'+Math.abs(e.mate)*(e.mate<0?-1:1);if(e.term==='mate')return 'mate';var v=e.cp/100;return (v>0?'+':'')+v.toFixed(1)}
function openAnalyze(o){o=o||{};++gen;root.hidden=false;A=null;
  if(o.pgn||o.moves){return run(o)}
  var loc=localGames(),h=(meData&&meData.history)||[];
  var recent=loc.map(function(x,i){return '<button class="b out sm" data-l="'+i+'" style="justify-content:flex-start;text-align:left">'+esc(x.t)+' · '+esc(x.d)+'</button>'}).join('');
  root.innerHTML=HDR('Analyze a game')+'<div class="c"><h2>Paste a PGN or a list of moves</h2><textarea id="ap" rows="7" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."></textarea>'
   +'<div class="row"><span class="sm mut">Depth</span><div class="row" id="dp">'+[[10,'Quick'],[12,'Standard'],[14,'Deep']].map(function(x){return '<button class="b sm '+(depthPick===x[0]?'':'out')+'" data-d="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div></div>'
   +'<button class="b" id="ar">Analyze with Stockfish 17.1</button><div class="sm" id="ae" style="color:#ffb4b4"></div></div>'
   +'<div class="c"><h2>Recent games</h2><div class="sm mut">Games you played against Stockfish on this phone'+(h.length?' and your recent ranked games':'')+'.</div>'+(recent||'<div class="sm mut">None yet. Finish a game and it appears here.</div>')
   +(h.length?h.map(function(x,i){return '<button class="b out sm" data-h="'+i+'" style="justify-content:flex-start;text-align:left">Ranked vs '+esc(x.opp)+' · '+x.res+' '+(x.delta>=0?'+':'')+x.delta+'</button>'}).join(''):'')+'</div>';
  hdrWire();
  root.querySelectorAll('[data-d]').forEach(function(b){b.onclick=function(){depthPick=+b.dataset.d;openAnalyze({})}});
  root.querySelectorAll('[data-l]').forEach(function(b){b.onclick=function(){run({pgn:loc[+b.dataset.l].pgn,title:loc[+b.dataset.l].t})}});
  root.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){run({pgn:h[+b.dataset.h].pgn,title:'vs '+h[+b.dataset.h].opp})}});
  $('#ar').onclick=function(){var t=($('#ap').value||'').trim();if(t.length<4){$('#ae').textContent='Paste a PGN or moves first.';return}
    if(/^\s*(\[|\d+\s*\.)/.test(t)||/[a-h][1-8]/.test(t)&&t.indexOf('.')>=0)run({pgn:t,title:'Pasted game'});else run({moves:t.replace(/\d+\.(\.\.)?/g,' ').split(/\s+/).filter(Boolean),title:'Pasted game'})}}
function run(o){var my=++gen;root.hidden=false;var title=o.title||'Game analysis';
  root.innerHTML=HDR(title)+'<div class="c"><div class="spin"></div><div style="text-align:center;font-weight:700">Stockfish 17.1 is analysing every move…</div><div class="sm mut" style="text-align:center">Usually 5 to 30 seconds depending on the game length.</div></div>';hdrWire();
  post('/analyze',{pgn:o.pgn,moves:o.moves,fen:o.fen,depth:depthPick},120000).then(function(j){
    if(my!==gen)return;if(!j.ok){root.innerHTML=HDR(title)+'<div class="c"><div style="color:#ffb4b4">'+esc(j.error||'Analysis failed')+'</div><button class="b" id="rb">Try again</button><button class="b out" id="nb">Analyze a different game</button></div>';hdrWire();$('#rb').onclick=function(){run(o)};$('#nb').onclick=function(){openAnalyze({})};return}
    A=j;A.title=title;A.pgn=o.pgn||null;sel=0;buildFens();drawA()})}
function buildFens(){var c=new Chess(A.startFen);fens=[c.fen()];A.moves.forEach(function(m){c.move({from:m.uci.slice(0,2),to:m.uci.slice(2,4),promotion:m.uci[4]});fens.push(c.fen())})}
function PS(id){try{if(typeof PC!=='undefined'&&PC&&PC[id])return PC[id]}catch(e){}return 'assets/pieces/'+id+'.svg'}
function board(i){var fen=fens[i],rows=fen.split(' ')[0].split('/'),pb=[];rows.forEach(function(r){for(var k=0;k<r.length;k++){var ch=r[k];if(/\d/.test(ch)){for(var n=0;n<+ch;n++)pb.push(null)}else pb.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase())}});
  var m=i>0?A.moves[i-1]:null,bm=m&&m.best?m.best.uci:null,h='';
  for(var r=0;r<8;r++)for(var f=0;f<8;f++){var idx=r*8+f,n='abcdefgh'[f]+(8-r),cls='sq '+((r+f)%2?'d':'l');
    if(m&&(m.uci.slice(0,2)===n||m.uci.slice(2,4)===n))cls+=' lm';if(bm&&(bm.slice(0,2)===n||bm.slice(2,4)===n))cls+=' bm';
    h+='<div class="'+cls+'">'+(pb[idx]?'<img alt="" src="'+PS(pb[idx])+'" draggable="false">':'')+'</div>'}return h}
function graph(){var s=A.series,n=s.length,W=356,H=96;if(n<2)return '';var pts=s.map(function(v,i){var y=H/2-Math.max(-500,Math.min(500,v))/500*(H/2-4);return (i*W/(n-1)).toFixed(1)+' '+y.toFixed(1)});
  var cx=(sel*W/(n-1)).toFixed(1);return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block"><rect width="'+W+'" height="'+H+'" rx="8" fill="#2a2f36"/><path d="M0 '+H+' L'+pts.join(' L')+' L'+W+' '+H+' Z" fill="#e6e8eb"/><line x1="0" y1="'+H/2+'" x2="'+W+'" y2="'+H/2+'" stroke="#7d8590" stroke-dasharray="3 3"/><line x1="'+cx+'" y1="0" x2="'+cx+'" y2="'+H+'" stroke="#66d9b8" stroke-width="2"/></svg>'}
function sideCard(nm,s){var c=s.counts;return '<div class="st"><div class="sm mut">'+esc(nm)+'</div><b>'+(s.accuracy==null?'–':s.accuracy+'%')+'</b><div class="sm mut">accuracy · ACPL '+(s.acpl==null?'–':s.acpl)+'</div><div class="sm" style="margin-top:4px"><span class="best">'+c.best+' best</span> · <span class="good">'+c.good+' good</span><br><span class="inaccuracy">'+c.inaccuracy+' inacc.</span> · <span class="mistake">'+c.mistake+' mistakes</span> · <span class="blunder">'+c.blunder+' blunders</span></div></div>'}
function drawA(){var hd=A.headers||{},wn=hd.White||'White',bn=hd.Black||'Black',m=sel>0?A.moves[sel-1]:null,nx=A.moves[sel];
  var mvs='';A.moves.forEach(function(x,i){if(x.color==='w')mvs+='<b>'+(Math.floor(i/2)+1)+'.</b>';else if(i===0)mvs+='<b>1…</b>';mvs+='<button data-p="'+(i+1)+'" class="'+x.cls+(sel===i+1?' cur':'')+'">'+esc(x.san)+GL[x.cls]+'</button>'});
  var info=m?'<div><b>'+(Math.floor((m.ply-1)/2)+1)+(m.color==='w'?'. ':'… ')+esc(m.san)+'</b> <span class="tag '+m.cls+'">'+LBL[m.cls]+'</span> <span class="sm mut">eval '+evTxt(m.eval)+(m.drop>=5?' · lost '+m.drop+'% win chance':'')+'</span></div>'+(m.best?'<div class="sm">Stockfish preferred <b class="best">'+esc(m.best.san||m.best.uci)+'</b> (green squares).</div>':'')
    :'<div class="sm mut">Start position. Use ◀ ▶ or tap a move.</div>';
  var tp=A.turning.length?A.turning.map(function(t){return '<button class="b out sm" data-p="'+t.ply+'" style="justify-content:flex-start;text-align:left;height:auto;padding:8px 12px"><span class="tag '+t.cls+'">'+LBL[t.cls]+'</span> '+(Math.floor((t.ply-1)/2)+1)+(t.color==='w'?'. ':'… ')+esc(t.san)+' <span class="sm mut">→ best '+esc(t.best||'?')+' (−'+t.drop+'%)</span></button>'}).join(''):'<div class="sm mut">No mistakes or blunders. Clean game.</div>';
  var pgn=A.pgn||('[White "'+wn+'"]\n[Black "'+bn+'"]\n\n'+A.sans.map(function(s,i){return (i%2?'':(i/2+1)+'. ')+s}).join(' '));
  root.innerHTML=HDR(A.title)+'<div class="c"><div class="g2">'+sideCard(wn,A.white)+sideCard(bn,A.black)+'</div><div class="sm mut">Stockfish 17.1 · depth '+A.depth+' · '+A.plies+' plies · '+A.summary.blunders+' blunders, '+A.summary.mistakes+' mistakes, '+A.summary.inaccuracies+' inaccuracies'+(A.cached?' · cached':'')+'</div></div>'
   +'<div class="c" style="padding:10px"><div class="row sm mut" style="justify-content:space-between"><span>Evaluation</span><span>White ahead above the line</span></div>'+graph()+'</div>'
   +'<div class="c" style="padding:10px"><div class="bd" id="ab">'+board(sel)+'</div><div class="row" style="justify-content:center"><button class="b ton sm" id="pf">⏮</button><button class="b ton sm" id="pp">◀</button><button class="b ton sm" id="pn">▶</button><button class="b ton sm" id="pl">⏭</button></div>'+info+'</div>'
   +'<div class="c"><h2>Key moments</h2>'+tp+'</div><div class="c"><h2>Moves</h2><div class="mvs" id="amv">'+mvs+'</div></div>'
   +'<div class="c"><h2>PGN</h2><textarea readonly rows="6" id="apg">'+esc(pgn)+'</textarea><div class="row"><button class="b ton" id="cp">Copy PGN</button><button class="b out" id="na">Analyze another game</button></div></div>';
  hdrWire();var go=function(i,top){var y=root.scrollTop;sel=Math.max(0,Math.min(A.moves.length,i));drawA();root.scrollTop=top?0:y;if(top){var t=$('#ab');if(t&&t.scrollIntoView)try{t.scrollIntoView({block:'center'})}catch(e){}}};
  root.querySelectorAll('[data-p]').forEach(function(b){b.onclick=function(){go(+b.dataset.p,true)}});
  $('#pf').onclick=function(){go(0)};$('#pp').onclick=function(){go(sel-1)};$('#pn').onclick=function(){go(sel+1)};$('#pl').onclick=function(){go(A.moves.length)};
  $('#cp').onclick=function(){copy(pgn,'PGN copied')};$('#na').onclick=function(){openAnalyze({})}}
var mineAt=0,mineV=null;function mine(){if(mineV&&Date.now()-mineAt<60000)return Promise.resolve(mineV);return post('/me',{auth:auth()},10000).then(function(m){if(m.ok){mineV=m;mineAt=Date.now();meData=m}return m})}
window.GGA={mine:mine,auth:auth,openLeaderboard:openLeaderboard,openAnalyze:openAnalyze,makePgn:makePgn,recordLocal:recordLocal,copy:copy,closeAll:closeAll,home:goHome,setHandle:function(h){LS('gb-handle',String(h||'').slice(0,20))}};
})();
