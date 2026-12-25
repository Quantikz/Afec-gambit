/* Afec Gambit: player identity, Rankings (leaderboard) and Stockfish game analysis (PGN / moves).  Plain JS, needs chess.js (Chess).
   GGA.auth()            {init, pid, handle}: Telegram initData (verified by the server), a private local player id, an editable handle
   GGA.openLeaderboard() top players + your rating card + your recent games
   GGA.openAnalyze(o)    o={pgn|moves,fen,title}: full Stockfish 19 game analysis; with no game it shows a paste box + recent games
   GGA.openImport(user)  Chess.com games by username: filter, review any game, make puzzles from a range of games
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
function toast(t){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;top:calc(60px + env(safe-area-inset-top,0px));transform:translateX(-50%);background:#e6e8eb;color:#0f1114;padding:10px 16px;border-radius:20px;z-index:400;font-weight:600;max-width:90vw;text-align:center';document.body.appendChild(d);setTimeout(function(){d.remove()},2000)}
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
var css='#gga{position:fixed;inset:0;z-index:210;background:#0f1114;color:#e6e8eb;display:flex;flex-direction:column;overflow-y:auto;font:16px/1.4 Roboto,system-ui,sans-serif;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);padding-top:max(env(safe-area-inset-top,0px),var(--tg-safe-top,0px),var(--tg-js-top,0px),var(--tg-content-safe-top,0px))}#gga[hidden]{display:none}'
+'#gga .mh{display:flex;align-items:center;gap:4px;padding:3px 6px;min-height:52px;flex:none;width:100%;max-width:600px;margin:0 auto;box-sizing:border-box;position:sticky;top:0;background:#0f1114;z-index:3}#gga .hb{width:46px;height:46px;border:0;border-radius:23px;background:transparent;color:#e6e8eb;display:grid;place-items:center;cursor:pointer;flex:none;padding:0}#gga svg.k{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#gga .mh h1{flex:1;text-align:center;margin:0;font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
+'#gga .b{border:0;border-radius:28px;min-height:56px;padding:0 18px;font-family:inherit;line-height:1.15;background:#66d9b8;color:#00382b;font-weight:700;font-size:17px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}#gga .b.ton{background:#2a2f36;color:#e6e8eb}#gga .b.out{background:transparent;border:0;border-bottom:1px solid #2a2f36;border-radius:0;color:#e6e8eb;font-weight:400;font-size:16px;padding:8px 0}#gga .b.sm{min-height:48px;font-size:15px}#gga .b[disabled]{opacity:.45}'
+'#gga .c{background:#1a1d21;border-radius:24px;padding:18px;margin:6px auto;width:calc(100% - 32px);max-width:568px;box-sizing:border-box;flex:none;display:flex;flex-direction:column;gap:12px}#gga .c.pl{background:none;padding:4px 4px}#gga .c h2{margin:0;font-size:20px;font-weight:700}#gga .w{width:100%;max-width:600px;margin:0 auto;flex:none}#gga .nvb{display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 4px}#gga .nvb button{width:48px;height:44px;border:0;background:transparent;color:#a3aab3;display:grid;place-items:center;cursor:pointer}#gga .nvb button[disabled]{opacity:.35}#gga .nvb b{font-size:16px;font-weight:500}#gga .mut{color:#a3aab3}#gga .sm{font-size:13px}#gga .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}'
+'#gga textarea,#gga input{background:#0f1114;border:1px solid #3a4048;border-radius:16px;color:#e6e8eb;padding:10px 12px;width:100%;box-sizing:border-box;font:13px/1.5 ui-monospace,Menlo,monospace}#gga input{font:16px Roboto,system-ui,sans-serif;min-height:48px}'
+'#gga .tabs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;border-radius:16px;background:#23272c;flex:none}#gga .c+.tabs{width:calc(100% - 32px);max-width:568px;margin:6px auto;box-sizing:border-box}#gga .tabs button{min-height:44px;border-radius:12px;border:0;background:transparent;color:#e6e8eb;font:700 15px Roboto,system-ui,sans-serif;cursor:pointer}#gga .tabs button.on{background:#66d9b8;color:#00382b}'
+'#gga .big{font-size:56px;font-weight:900;line-height:1}#gga .lr{display:flex;align-items:center;gap:12px;min-height:52px;font-size:17px;padding:2px 4px;border-bottom:1px solid #2a2f36}#gga .lr:last-child{border:0}#gga .lr.you{background:#0f4d3d;color:#d4fbec;border:0;border-radius:14px;padding-left:12px;padding-right:12px}#gga .rk{width:26px;color:#a3aab3;font-weight:700}#gga .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}#gga .el{font-weight:800;font-variant-numeric:tabular-nums}'
+'#gga .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#gga .st{background:#23272c;border-radius:16px;padding:10px 12px}#gga .st b{display:block;font-size:26px;font-weight:800}'
+'#gga .bd{position:relative;width:min(100vw,56vh,600px);flex:none;aspect-ratio:1;margin:0 auto;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);overflow:hidden}#gga .sq{position:relative;display:grid;place-items:center}#gga .sq.l{background:var(--l,#dfe5ea)}#gga .sq.d{background:var(--d,#7f98ab)}#gga .sq img{position:relative;width:100%;height:100%;pointer-events:none}#gga .sq.lm::before{content:"";position:absolute;inset:0;background:rgba(255,214,10,.38)}#gga .sq.bm::before{content:"";position:absolute;inset:0;background:rgba(58,167,109,.6)}'
+'#gga .mvs{display:grid;grid-template-columns:34px 1fr 1fr;gap:2px 4px;align-items:center}#gga .mvs b{color:#a3aab3;font-weight:500}#gga .mvs button{border:0;background:transparent;text-align:left;font:700 17px Roboto,system-ui,sans-serif;min-height:40px;padding:0 10px;border-radius:8px;cursor:pointer}#gga .mvs button.cur{background:#2f5fc4;color:#fff}'
+'#gga .brilliant{color:#4dd8e6}#gga .great{color:#8ab4ff}#gga .best,#gga .excellent{color:#66d9b8}#gga .good,#gga .forced{color:#c3c9d0}#gga .book{color:#d3b48c}#gga .miss{color:#ff8fa3}#gga .inaccuracy{color:#ffd60a}#gga .mistake{color:#ff9f43}#gga .blunder{color:#ff6b6b}#gga .tag{display:inline-block;font-weight:800;font-size:12px;padding:1px 8px;border-radius:99px;color:#111}#gga .tag.brilliant{background:#4dd8e6}#gga .tag.great{background:#8ab4ff}#gga .tag.best,#gga .tag.excellent{background:#66d9b8}#gga .tag.good,#gga .tag.forced{background:#a3aab3}#gga .tag.book{background:#d3b48c}#gga .tag.miss{background:#ff8fa3}#gga .tag{color:#111}#gga .bdg{position:absolute;right:-4%;top:-4%;z-index:2;padding:0;min-width:46%;height:46%;display:grid;place-items:center;border-radius:99px;font:900 13px/1 Roboto,system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.5)}#gga .bdg.le{right:2%}#gga .bdg.lo{top:2%}#gga .sq.lm{z-index:1}#gga .ct{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:36px;gap:12px}#gga .ct b{font-size:17px;font-variant-numeric:tabular-nums}#gga .ct b:last-child{text-align:right}#gga .ct span{min-width:96px;text-align:center;font-weight:700}#gga .ct.hd span{color:#a3aab3;font-weight:400}#gga .ct.hd b{font-size:22px}#gga .gr{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:8px 0;border:0;border-bottom:1px solid #2a2f36;background:transparent;color:#e6e8eb;font:16px/1.35 Roboto,system-ui,sans-serif;text-align:left;cursor:pointer}#gga .gr .rz{width:42px;font-weight:700;color:#a3aab3;flex:none}#gga .gr .rz.W{color:#66d9b8}#gga .gr .rz.L{color:#ff9f9f}#gga .gi{flex:1;min-width:0;display:flex;flex-direction:column}#gga .gi>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#gga .ga{flex:none;text-align:right;display:flex;flex-direction:column;font-weight:700;font-variant-numeric:tabular-nums}#gga .c .tabs{width:100%;box-sizing:border-box}#gga #pk button{font-size:13px;padding:0 2px;line-height:1.15}#gga label input{margin-top:4px;color-scheme:dark}#gga button:focus-visible,#gga input:focus-visible{outline:2px solid #fff;outline-offset:2px}#gga .tag.inaccuracy{background:#ffd60a}#gga .tag.mistake{background:#ff9f43}#gga .tag.blunder{background:#ff6b6b}'
+'#gga .spin{width:28px;height:28px;border-radius:50%;border:4px solid #2b3a35;border-top-color:#66d9b8;animation:ggs 1s linear infinite;margin:10px auto}@keyframes ggs{to{transform:rotate(360deg)}}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var root=document.createElement('div');root.id='gga';root.hidden=true;root.setAttribute('role','dialog');document.body.appendChild(root);
var $=function(s){return root.querySelector(s)};
var gen=0;
var backFn=null;
function closeAll(){gen++;backFn=null;root.hidden=true;root.innerHTML=''}
function goHome(){closeAll();if(window.GMP&&GMP.home){GMP.home();return}if(typeof window.gambitHome==='function')window.gambitHome();else location.href='/'}
var IK={prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',first:'M18 5l-7 7 7 7M6 5v14',last:'M6 5l7 7-7 7M18 5v14',home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'},ik=function(k){return '<svg class="k" viewBox="0 0 24 24" aria-hidden="true"><path d="'+IK[k]+'"/></svg>'};
function HDR(t){return '<div class="mh"><button class="hb" id="gb" aria-label="Back">'+ik('prev')+'</button><h1>'+esc(t)+'</h1><button class="hb" id="gh" aria-label="Today">'+ik('home')+'</button></div>'}
function hdrWire(){$('#gh').onclick=goHome;$('#gb').onclick=function(){backFn?backFn():closeAll()}}
/* ---- Rankings ---- */
var lbTab='top',meData=null;
function openLeaderboard(){var my=++gen;backFn=null;root.hidden=false;root.innerHTML=HDR('Rankings')+'<div class="c"><div class="spin"></div><div class="sm mut" style="text-align:center">Loading…</div></div>';hdrWire();
  Promise.all([post('/leaderboard',{auth:auth(),limit:50},15000),post('/me',{auth:auth()},15000)]).then(function(a){if(my===gen)drawLb(a[0],a[1])})}
function eloLine(c){return c.rank?'Number '+c.rank+' of '+c.total:'Play a ranked game to get a place'}
function drawLb(L,M){
  if(!L.ok||!M.ok){root.innerHTML=HDR('Rankings')+'<div class="c"><div>'+esc(L.error||M.error||'Could not load rankings')+'</div><button class="b" id="rt">Retry</button></div>';hdrWire();$('#rt').onclick=openLeaderboard;return}
  meData=M;var c=M.card,id=M.identity,web=id&&id.kind==='web';
  var who=id?(id.kind==='tg'?'Telegram '+(id.username?'@'+esc(id.username):esc(id.name)):'Guest: '+esc(id.name)):'Not signed in';
  var card='<div class="c pl"><div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:nowrap"><div><div class="big">'+c.rating+'</div><div class="mut">'+eloLine(c)+(c.provisional&&c.games?', still settling':'')+'</div></div><div class="mut" style="text-align:right">'+c.w+' won, '+c.l+' lost'+(c.d?', '+c.d+' drawn':'')+'<br>Best '+c.peak+'</div></div>'
   +(M.tgInvalid?'<div class="sm" style="color:#ffb4b4">Telegram sign-in could not be verified, so you are ranked as a guest.</div>':'')
   +(id&&id.kind==='tg'?'<div class="sm mut">Signed in as '+who+'</div>':'')+(web?'<div class="sm mut" style="margin-bottom:-6px">Your name on the list</div><div class="row"><input id="hn" maxlength="20" value="'+esc(id.name)+'" placeholder="Your name" style="flex:1"><button class="b ton sm" id="hs">Save</button></div>':'')+'</div>';
  var rows=L.players.length?L.players.map(function(p){return '<div class="lr'+(p.you?' you':'')+'"><span class="rk">'+p.rank+'</span><span class="nm">'+(p.tg?'✈ ':'')+esc(p.name)+'</span><span class="sm mut">'+p.w+'-'+p.l+'-'+p.d+'</span><span class="el">'+p.rating+'</span></div>'}).join(''):'<div class="sm mut">No ranked games yet. Play a friend to get on the list.</div>';
  var hist=M.history||[];
  var hrows=hist.length?hist.map(function(h,i){return '<div class="lr"><span class="tag '+(h.res==='W'?'best':h.res==='L'?'blunder':'good')+'">'+h.res+'</span><span class="nm">vs '+esc(h.opp)+' <span class="sm mut">'+h.rating+'</span></span><span class="el" style="color:'+(h.delta>=0?'#66d9b8':'#ff9f9f')+'">'+(h.delta>=0?'+':'')+h.delta+'</span><button class="b ton sm" data-an="'+i+'">Analyze</button></div>'}).join(''):'<div class="sm mut">Your finished ranked games show here.</div>';
  root.innerHTML=HDR('Rankings')+card+'<div class="tabs"><button data-t="top" class="'+(lbTab==='top'?'on':'')+'">Top players</button><button data-t="my" class="'+(lbTab==='my'?'on':'')+'">My games</button></div>'
   +'<div class="c pl" style="gap:0">'+(lbTab==='top'?rows:hrows)+'</div><div class="c pl" style="margin-bottom:16px"><button class="b" id="bp">Play a ranked game</button></div>';
  hdrWire();root.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){lbTab=b.dataset.t;drawLb(L,M)}});
  root.querySelectorAll('[data-an]').forEach(function(b){b.onclick=function(){var h=hist[+b.dataset.an];openAnalyze({pgn:h.pgn,title:'vs '+h.opp})}});
  $('#bp').onclick=function(){closeAll();if(window.GMP)GMP.open()};
  var hs=$('#hs');if(hs)hs.onclick=function(){var v=($('#hn').value||'').replace(/[^\p{L}\p{N} _.\-]/gu,'').trim().slice(0,20);if(!v)return toast('Type a name first');LS('gb-handle',v);var g0=gen;mineV=null;post('/me',{auth:auth()},15000).then(function(m){toast(m.ok?'Name saved':'Could not save');if(g0===gen)openLeaderboard()})}}
/* ---- Analysis ---- */
var A=null,sel=0,fens=[],depthPick=12;
var GL={brilliant:'!!',great:'!',best:'',excellent:'',good:'',book:'',forced:'',inaccuracy:'?!',mistake:'?',miss:'✕',blunder:'??'};
var LBL={brilliant:'Brilliant',great:'Great',best:'Best',excellent:'Excellent',good:'Good',book:'Book',forced:'Only move',inaccuracy:'Inaccuracy',mistake:'Mistake',miss:'Miss',blunder:'Blunder'};
var CLS=['brilliant','great','best','excellent','good','book','forced','inaccuracy','mistake','miss','blunder'],MARK={brilliant:'!!',great:'!',best:'★',excellent:'✓',inaccuracy:'?!',mistake:'?',miss:'✕',blunder:'??'};
function evTxt(e){if(!e)return '';if(e.mate!=null)return '#'+Math.abs(e.mate)*(e.mate<0?-1:1);if(e.term==='mate')return 'mate';var v=e.cp/100;return (v>0?'+':'')+v.toFixed(1)}
function openAnalyze(o){o=o||{};++gen;root.hidden=false;A=null;backFn=null;
  if(o.pgn||o.moves){return run(o)}
  var loc=localGames(),h=(meData&&meData.history)||[];
  var recent=loc.map(function(x,i){return '<button class="b out sm" data-l="'+i+'" style="justify-content:flex-start;text-align:left">'+esc(x.t.replace(' · ',', '))+', '+esc(x.d)+'</button>'}).join('');
  root.innerHTML=HDR('Analyze a game')+'<div class="c"><h2>From Chess.com</h2><div class="mut">Type a username, pick any game, and turn your games into puzzles.</div><button class="b" id="ci">Get Chess.com games</button></div><div class="c"><h2>Paste the moves</h2><textarea id="ap" rows="7" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."></textarea>'
   +'<div class="tabs" id="dp">'+[[10,'Quick'],[12,'Standard'],[14,'Deep']].map(function(x){return '<button class="'+(depthPick===x[0]?'on':'')+'" data-d="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'
   +'<button class="b ton" id="ar">Check this game</button><div class="sm" id="ae" style="color:#ffb4b4"></div></div>'
   +'<div class="c"><h2>Recent games</h2><div class="sm mut">Games from this phone'+(h.length?' and your ranked games':'')+'.</div>'+(recent||h.length?recent:'<div class="sm mut">None yet. Finish a game and it appears here.</div>')
   +(h.length?h.map(function(x,i){return '<button class="b out sm" data-h="'+i+'" style="justify-content:flex-start;text-align:left">Ranked against '+esc(x.opp)+', '+({W:'won',L:'lost',D:'draw'}[x.res]||x.res)+' '+(x.delta>=0?'+':'')+x.delta+'</button>'}).join(''):'')+'</div>';
  hdrWire();$('#ci').onclick=function(){openImport()};
  root.querySelectorAll('[data-d]').forEach(function(b){b.onclick=function(){depthPick=+b.dataset.d;root.querySelectorAll('[data-d]').forEach(function(x){x.classList.toggle('on',x===b)})}});
  root.querySelectorAll('[data-l]').forEach(function(b){b.onclick=function(){run({pgn:loc[+b.dataset.l].pgn,title:loc[+b.dataset.l].t})}});
  root.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){run({pgn:h[+b.dataset.h].pgn,title:'vs '+h[+b.dataset.h].opp})}});
  $('#ar').onclick=function(){var t=($('#ap').value||'').trim();if(t.length<4){$('#ae').textContent='Paste a PGN or moves first.';return}
    if(/^\s*(\[|\d+\s*\.)/.test(t)||/[a-h][1-8]/.test(t)&&t.indexOf('.')>=0)run({pgn:t,title:'Pasted game'});else run({moves:t.replace(/\d+\.(\.\.)?/g,' ').split(/\s+/).filter(Boolean),title:'Pasted game'})}}
function run(o){var my=++gen;root.hidden=false;backFn=o.back||null;var title=o.title||'Game analysis';
  root.innerHTML=HDR(title)+'<div class="c"><div class="spin"></div><div style="text-align:center;font-weight:700">Checking every move…</div><div class="sm mut" style="text-align:center">This usually takes 5 to 30 seconds.</div></div>';hdrWire();
  post('/analyze',{pgn:o.pgn,moves:o.moves,fen:o.fen,depth:depthPick},120000).then(function(j){
    if(my!==gen)return;if(!j.ok){root.innerHTML=HDR(title)+'<div class="c"><div style="color:#ffb4b4">'+esc(j.error||'Analysis failed')+'</div><button class="b" id="rb">Try again</button><button class="b out" id="nb">Analyze a different game</button></div>';hdrWire();$('#rb').onclick=function(){run(o)};$('#nb').onclick=function(){openAnalyze({})};return}
    A=j;A.title=title;A.pgn=o.pgn||null;A.me=o.me||null;A.cc=o.cc||null;sel=0;if(o.cc)saveRev(o.cc,j);buildFens();drawA();root.scrollTop=0})}
function buildFens(){var c=new Chess(A.startFen);fens=[c.fen()];A.moves.forEach(function(m){c.move({from:m.uci.slice(0,2),to:m.uci.slice(2,4),promotion:m.uci[4]});fens.push(c.fen())})}
function PS(id){try{if(typeof PC!=='undefined'&&PC&&PC[id])return PC[id]}catch(e){}return 'assets/pieces/'+id+'.svg'}
function board(i){var fen=fens[i],rows=fen.split(' ')[0].split('/'),pb=[];rows.forEach(function(r){for(var k=0;k<r.length;k++){var ch=r[k];if(/\d/.test(ch)){for(var n=0;n<+ch;n++)pb.push(null)}else pb.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase())}});
  var m=i>0?A.moves[i-1]:null,bm=m&&m.best&&m.drop>=2&&m.cls!=='book'?m.best.uci:null,h='';
  for(var rr=0;rr<8;rr++)for(var ff=0;ff<8;ff++){var r=A.me==='b'?7-rr:rr,f=A.me==='b'?7-ff:ff,idx=r*8+f,n='abcdefgh'[f]+(8-r),cls='sq '+((r+f)%2?'d':'l');
    if(m&&(m.uci.slice(0,2)===n||m.uci.slice(2,4)===n))cls+=' lm';if(bm&&(bm.slice(0,2)===n||bm.slice(2,4)===n))cls+=' bm';
    h+='<div class="'+cls+'">'+(pb[idx]?'<img alt="" src="'+PS(pb[idx])+'" draggable="false">':'')+(m&&m.uci.slice(2,4)===n&&MARK[m.cls]?'<i class="bdg tag '+m.cls+(rr===0?' lo':'')+(ff===7?' le':'')+'">'+MARK[m.cls]+'</i>':'')+'</div>'}return h}
function graph(){var s=A.series,n=s.length,W=356,H=96;if(n<2)return '';var pts=s.map(function(v,i){var y=H/2-Math.max(-500,Math.min(500,v))/500*(H/2-4);return (i*W/(n-1)).toFixed(1)+' '+y.toFixed(1)});
  var cx=(sel*W/(n-1)).toFixed(1);return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block"><rect width="'+W+'" height="'+H+'" rx="8" fill="#2a2f36"/><path d="M0 '+H+' L'+pts.join(' L')+' L'+W+' '+H+' Z" fill="#e6e8eb"/><line x1="0" y1="'+H/2+'" x2="'+W+'" y2="'+H/2+'" stroke="#7d8590" stroke-dasharray="3 3"/><line x1="'+cx+'" y1="0" x2="'+cx+'" y2="'+H+'" stroke="#66d9b8" stroke-width="2"/></svg>'}
/* both players side by side: accuracy, then how many moves of each kind, then accuracy by phase */
function report(wn,bn){var W=A.white,B=A.black,pc=function(v){return v==null?'–':v+'%'},ca=A.cc&&A.cc.ca,row=function(a,l,b,c){return '<div class="ct"><b>'+a+'</b><span class="'+(c||'mut')+'">'+l+'</span><b>'+b+'</b></div>'};
  return '<div class="c"><h2>Game report</h2>'+(A.opening?'<div class="mut">'+esc(A.opening)+'</div>':'')+'<div><div class="ct sm mut"><div>'+esc(wn)+'</div><span></span><div style="text-align:right">'+esc(bn)+'</div></div><div class="ct hd"><b>'+pc(W.accuracy)+'</b><span>Accuracy</span><b>'+pc(B.accuracy)+'</b></div>'
   +(ca&&ca.w!=null&&ca.b!=null?row(Math.round(ca.w*10)/10+'%','On Chess.com',Math.round(ca.b*10)/10+'%'):'')
   +CLS.filter(function(k){return k==='brilliant'||k==='great'||k==='miss'||k==='blunder'||W.counts[k]||B.counts[k]}).map(function(k){return row(W.counts[k]||0,LBL[k]+(GL[k]?' '+GL[k]:''),B.counts[k]||0,k)}).join('')
   +[['open','Opening'],['mid','Middlegame'],['end','Endgame']].filter(function(p){return W.phases&&(W.phases[p[0]]!=null||B.phases[p[0]]!=null)}).map(function(p){return row(pc(W.phases[p[0]]),p[1],pc(B.phases[p[0]]))}).join('')+'</div></div>'}
/* plain-words reason, from the coach in the main app (not on the multiplayer-only page) */
function why(m){if(!window.gambitExplain)return '';try{var f=fens[m.ply-1],bad=/^(inaccuracy|mistake|miss|blunder)$/.test(m.cls);if(m.cls==='book')return 'A known opening move.';if(m.cls==='forced')return 'The only legal move.';
  if(bad&&m.best)return window.gambitExplain(f,m.best.uci,A.me||m.color)[0]||'';var s=window.gambitExplain(f,m.uci,A.me||m.color);return m.cls==='brilliant'?'A sacrifice that works. '+(s.filter(function(x){return !/^(Careful|It leaves|It takes a)/.test(x)})[0]||''):s[0]||''}catch(e){return ''}}
function drawA(){var hd=A.headers||{},wn=hd.White||'White',bn=hd.Black||'Black',m=sel>0?A.moves[sel-1]:null,pz=m&&A.cc&&window.gambitPuzzles&&m.color===A.me?(A.puzzles||[]).filter(function(p){return p.ply===m.ply})[0]:null;
  var mvs='';A.moves.forEach(function(x,i){if(x.color==='w')mvs+='<b>'+(Math.floor((x.ply-1)/2)+1)+'.</b>';else if(i===0)mvs+='<b>1.</b><span></span>';mvs+='<button data-p="'+(i+1)+'" class="'+x.cls+(sel===i+1?' cur':'')+'">'+esc(x.san)+GL[x.cls]+'</button>'});
  var info=m?'<div class="c pl" style="gap:4px;min-height:52px"><div><span class="tag '+m.cls+'">'+LBL[m.cls]+'</span> <span class="mut">'+evTxt(m.eval)+(m.drop>=5?', lost '+m.drop+'% winning chance':'')+'</span></div>'+(m.best&&m.drop>=2&&m.cls!=='book'?'<div>Better was <b>'+esc(m.best.san||m.best.uci)+'</b>, the green squares.'+(/^(inaccuracy|mistake|miss|blunder)$/.test(m.cls)?' '+esc(why(m)):'')+(m.best.line&&m.best.line.length>1?' <span class="mut">Then '+esc(m.best.line.slice(1,4).join(' '))+'</span>':'')+'</div>':'<div>'+esc(why(m))+'</div>')+(pz?'<button class="b ton sm" id="tp" style="margin-top:6px">Solve this position</button>':'')+'</div>'
    :'<div class="c pl mut" style="min-height:52px">Step through the game, or tap a move below.</div>';
  var tp=A.turning.length?A.turning.map(function(t){return '<button class="b out sm" data-p="'+t.ply+'" style="justify-content:flex-start;text-align:left;height:auto;padding:8px 12px"><span class="tag '+t.cls+'">'+LBL[t.cls]+'</span> '+(Math.floor((t.ply-1)/2)+1)+(t.color==='w'?'. ':'… ')+esc(t.san)+(t.best?' <span class="mut">better: '+esc(t.best)+'</span>':'')+'</button>'}).join(''):'<div class="sm mut">No big moments. A steady game.</div>';
  var pgn=A.pgn||('[White "'+wn+'"]\n[Black "'+bn+'"]\n\n'+A.sans.map(function(s,i){return (i%2?'':(i/2+1)+'. ')+s}).join(' '));
  var lb=m?(Math.floor((m.ply-1)/2)+1)+(m.color==='w'?'. ':'... ')+m.san+GL[m.cls]:'Start';
  root.innerHTML=HDR(A.title)+'<div class="bd" id="ab">'+board(sel)+'</div><div class="w nvb"><button id="pf" aria-label="First move"'+(sel?'':' disabled')+'>'+ik('first')+'</button><button id="pp" aria-label="Previous move"'+(sel?'':' disabled')+'>'+ik('prev')+'</button><b>'+esc(lb)+'</b><button id="pn" aria-label="Next move"'+(sel<A.moves.length?'':' disabled')+'>'+ik('next')+'</button><button id="pl" aria-label="Last move"'+(sel<A.moves.length?'':' disabled')+'>'+ik('last')+'</button></div>'+info
   +'<div class="c pl">'+graph()+'</div><div class="c pl"><div class="mvs" id="amv">'+mvs+'</div></div>'
   +report(wn,bn)+'<div class="c"><h2>Key moments</h2><div style="display:flex;flex-direction:column">'+tp+'</div></div>'
   +'<div class="c pl" style="margin-bottom:16px"><button class="b ton" id="cp">Copy as PGN</button><button class="b ton" id="na">Check another game</button><div class="sm mut" style="text-align:center">Stockfish 19, depth '+A.depth+'</div></div>';
  hdrWire();var go=function(i,top){var y=root.scrollTop;sel=Math.max(0,Math.min(A.moves.length,i));drawA();root.scrollTop=top?0:y;if(top){var t=$('#ab');if(t&&t.scrollIntoView)try{t.scrollIntoView({block:'center'})}catch(e){}}};
  root.querySelectorAll('[data-p]').forEach(function(b){b.onclick=function(){go(+b.dataset.p,true)}});
  $('#pf').onclick=function(){go(0)};$('#pp').onclick=function(){go(sel-1)};$('#pn').onclick=function(){go(sel+1)};$('#pl').onclick=function(){go(A.moves.length)};
  $('#cp').onclick=function(){copy(pgn,'PGN copied')};$('#na').onclick=function(){backFn?backFn():openAnalyze({})};
  if(pz)$('#tp').onclick=function(){var g=A.cc,x={k:pz.k,c:pz.cls,f:pz.f,u:pz.u,s:pz.s,p:pz.p,n:pz.ply,m:pz.mate};closeAll();window.gambitPuzzles([puzItem(x,g)],0)}}
/* ---- Chess.com: import by username, pick games, filter, make puzzles ---- */
var CCB='https://api.chess.com/pub/player/',CC=null,MAXSCAN=50;
var TC=[['all','All'],['rapid','Rapid'],['blitz','Blitz'],['bullet','Bullet'],['daily','Daily']],RG=[['10','10'],['20','20'],['50','50'],['100','100'],['dates','Dates']],RS=[['all','All'],['W','Won'],['L','Lost'],['D','Drawn']],PK=[['all','All'],['mistake','Mistakes'],['miss','Missed wins'],['star','Best moves']];
function jget(u){var ac=window.AbortController?new AbortController():null,t=ac&&setTimeout(function(){ac.abort()},25000);return fetch(u,{signal:ac?ac.signal:undefined}).then(function(r){clearTimeout(t);return r.json().catch(function(){return null}).then(function(j){return {s:r.status,j:j}})},function(){clearTimeout(t);return {s:0,j:null}})}
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}
/* straight from Chess.com's public API; if the browser is blocked or offline from it, through our server */
function ccGet(path){return jget(CCB+path).then(function(r){
  if(r.s===404||r.s===410)throw new Error('No Chess.com player with that username.');if(r.s>=200&&r.s<300&&r.j)return r.j;
  return (r.s===429?wait(1500):Promise.resolve()).then(function(){return jget(API+'/chesscom/'+path)}).then(function(q){if(q.j&&q.j.ok)return q.j;throw new Error(q.j&&q.j.error||'Could not reach Chess.com. Check your connection and try again.')})})}
var DRAWS=/^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
function tcText(t){t=String(t||'');var m;if(m=/^1\/(\d+)$/.exec(t)){var d=Math.round(m[1]/86400);return d+(d===1?' day':' days')+' a move'}if(m=/^(\d+)(?:\+(\d+))?$/.exec(t)){var a=+m[1],mn=a/60;return m[2]&&+m[2]?(mn>=1?mn:a+'s')+'+'+m[2]:mn>=1?mn+' min':a+' sec'}return ''}
function clsOf(g){if(g.time_class)return g.time_class;var t=String(g.time_control||'');if(t.indexOf('/')>=0)return 'daily';var p=t.split('+'),e=+p[0]+40*(+p[1]||0);return e<180?'bullet':e<600?'blitz':'rapid'}
function normGame(g,user){if((g.rules&&g.rules!=='chess')||!g.white||!g.black||!g.url)return null;
  var body=String(g.pgn||'').split(/\n\s*\n/).slice(1).join(' ').replace(/\{[^}]*\}/g,' ').replace(/\d+\.\.\./g,' ').replace(/\s+/g,' ').trim();if(!/[a-hO]/.test(body))return null;
  var me=String(g.white.username).toLowerCase()===user?'w':'b',A=me==='w'?g.white:g.black,O=me==='w'?g.black:g.white,ac=g.accuracies,op=/ECOUrl ".*?\/openings\/([^"]+)"/.exec(g.pgn||''),fen=/\[FEN "([^"]+)"\]/.exec(g.pgn||'');
  return {id:g.url,end:(g.end_time||0)*1000,tc:clsOf(g),t:tcText(g.time_control),rated:g.rated!==false,me:me,r:A.result==='win'?'W':DRAWS.test(A.result)?'D':'L',how:A.result==='win'?O.result:A.result,
    my:A.rating,opp:O.username||'?',or:O.rating,wn:g.white.username,bn:g.black.username,wr:g.white.rating,br:g.black.rating,ca:ac?{w:ac.white,b:ac.black}:null,body:body,fen:fen&&fen[1]}}
function ccPgn(g){var q=function(v){return String(v==null?'':v).replace(/[\\"\r\n]/g,"'")},d=new Date(g.end).toISOString().slice(0,10).replace(/-/g,'.'),res=g.r==='D'?'1/2-1/2':(g.r==='W')===(g.me==='w')?'1-0':'0-1';
  return [['Event','Chess.com '+g.tc],['Site',g.id],['Date',d],['White',g.wn],['Black',g.bn],['Result',res],['WhiteElo',g.wr],['BlackElo',g.br]].concat(g.fen?[['SetUp','1'],['FEN',g.fen]]:[]).map(function(x){return '['+x[0]+' "'+q(x[1])+'"]'}).join('\n')+'\n\n'+g.body}
/* checked games stay on the phone: accuracy, labels and puzzles, newest 400 */
function revs(){try{return JSON.parse(LS('gb-ccrev')||'{}')}catch(e){return {}}}
function saveRev(g,a){var R=revs(),s=g.me==='w'?a.white:a.black,c={};Object.keys(s.counts).forEach(function(k){if(s.counts[k])c[k]=s.counts[k]});
  R[g.id]={at:Date.now(),a:s.accuracy,c:c,z:(a.puzzles||[]).filter(function(p){return p.color===g.me}).map(function(p){return {k:p.k,c:p.cls,f:p.f,u:p.u,s:p.s,p:p.p,n:p.ply,m:p.mate}})};
  var ks=Object.keys(R).sort(function(x,y){return R[y].at-R[x].at}).slice(0,400),o={};ks.forEach(function(k){o[k]=R[k]});
  try{localStorage.setItem('gb-ccrev',JSON.stringify(o))}catch(e){ks.slice(100).forEach(function(k){delete o[k]});LS('gb-ccrev',JSON.stringify(o))}return o[g.id]}
function dayStr(t){var d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fdate(t){try{return new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:new Date(t).getFullYear()===new Date().getFullYear()?undefined:'numeric'})}catch(e){return dayStr(t)}}
function openImport(u){var my=++gen;root.hidden=false;A=null;backFn=null;var saved=u||LS('gb-ccuser')||'';
  if(CC&&(!u||CC.user===u.toLowerCase()))return drawCC();if(saved)return loadUser(saved);askUser('',my)}
function askUser(msg){root.innerHTML=HDR('Chess.com games')+'<div class="c"><h2>Whose games?</h2><div class="mut">Type a Chess.com username. No password needed, their finished games are public.</div><input id="cu" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="25" aria-label="Chess.com username" placeholder="Username" value="'+esc(LS('gb-ccuser')||'')+'"><button class="b" id="cg">Get the games</button>'+(msg?'<div role="alert" style="color:#ffb4b4">'+esc(msg)+'</div>':'')+'</div>';hdrWire();
  var f=function(){var v=($('#cu').value||'').trim().replace(/^@/,'').replace(/^.*\/member\//i,'').replace(/[\/?#].*$/,'');if(!/^[A-Za-z0-9_-]{2,25}$/.test(v))return askUser('A username has only letters, numbers, - and _.');loadUser(v)};$('#cg').onclick=f;$('#cu').onkeydown=function(e){if(e.key==='Enter')f()}}
function loadUser(v){var my=++gen,u=v.toLowerCase();root.innerHTML=HDR('Chess.com games')+'<div class="c"><div class="spin"></div><div style="text-align:center;font-weight:700">Getting '+esc(v)+'’s games…</div></div>';hdrWire();
  ccGet(u+'/games/archives').then(function(a){if(my!==gen)return;LS('gb-ccuser',v);
    CC={user:u,name:v,arch:(a.archives||[]).map(function(x){var m=/(\d{4})\/(\d{2})$/.exec(x);return m?m[1]+'/'+m[2]:null}).filter(Boolean).reverse(),at:0,games:[],odd:0,stats:null,tc:'all',res:'all',rg:'20',from:dayStr(Date.now()-30*864e5),to:dayStr(Date.now()),pk:'all',show:20,busy:false,scan:null,err:'',y:0};
    ccGet(u+'/stats').then(function(s){if(CC&&CC.user===u){CC.stats=s;if(onCC())drawCC()}}).catch(function(){});drawCC();fill()},function(e){if(my===gen)askUser(e.message)})}
function onCC(){return !root.hidden&&!!$('#ccp')}
function inFilter(g){return (CC.tc==='all'||g.tc===CC.tc)&&(CC.res==='all'||g.r===CC.res)}
function dayT(s,end){var p=String(s).split('-');if(p.length!==3)return NaN;return new Date(+p[0],p[1]-1,+p[2],end?23:0,end?59:0,end?59:0,end?999:0).getTime()}
/* the games the current filters and range point at, newest first */
function picked(){var L=CC.games.filter(inFilter);if(CC.rg==='dates'){var a=dayT(CC.from),b=dayT(CC.to,1);return L.filter(function(g){return g.end>=a&&g.end<=b})}return L.slice(0,+CC.rg)}
function needMore(){if(CC.at>=CC.arch.length)return false;if(CC.rg==='dates'){var a=dayT(CC.from),m=CC.arch[CC.at].split('/');if(isNaN(a))return false;return new Date(+m[0],+m[1],1).getTime()+864e5>=a}return CC.games.filter(inFilter).length<+CC.rg}
/* fetch months newest first, one at a time, until the range is full (24 months at most per go) */
function fill(){var C=CC;if(C.busy)return;C.err='';C.paused=false;var n=0;C.busy=true;
  (function step(){if(CC!==C){return}if(!needMore()){C.busy=false;if(onCC())drawCC();return}if(n++>=24){C.busy=false;C.paused=true;if(onCC())drawCC();return}
    ccGet(C.user+'/games/'+C.arch[C.at]).then(function(j){if(CC!==C)return;C.at++;(j.games||[]).forEach(function(g){var x=normGame(g,C.user);if(x)C.games.push(x);else C.odd++});C.games.sort(function(a,b){return b.end-a.end});if(onCC())drawCC();step()},function(e){C.busy=false;C.err=e.message;if(CC===C&&onCC())drawCC()})})()}
function tabs(id,L,cur){return '<div class="tabs" role="group" id="'+id+'">'+L.map(function(x){return '<button data-v="'+x[0]+'" aria-pressed="'+(x[0]===cur)+'" class="'+(x[0]===cur?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'}
function puzOf(L,R,k){var seen={},o=[];L.forEach(function(g){var r=R[g.id];if(r)r.z.forEach(function(z){if((k==='all'||z.k===k)&&!seen[z.f]){seen[z.f]=1;o.push({g:g,z:z})}})});return o}
function plu(n,w){return n+' '+w+(n===1?'':'s')}
function puzCard(L,R){var done=L.filter(function(g){return R[g.id]}).length,left=L.length-done,P=puzOf(L,R,CC.pk),all=puzOf(L,R,'all').length,sv={};try{sv=JSON.parse(LS('gb-solved')||'{}')}catch(e){}
  var open=P.filter(function(p){return !sv[p.z.f]}).length,s=CC.scan,h='<div class="c" id="pzc"><h2>Puzzles from '+(L.length===1?'this game':'these '+L.length+' games')+'</h2>';
  if(s)return h+'<div>Stockfish is checking game '+Math.min(s.i+1,s.n)+' of '+s.n+'. '+plu(all,'puzzle')+' so far.</div><div style="height:6px;border-radius:3px;background:#4a515a;overflow:hidden"><i style="display:block;height:100%;background:#66d9b8;width:'+Math.round(s.i/s.n*100)+'%"></i></div><button class="b ton" id="ps">Stop</button></div>';
  if(!L.length)return '';
  if(done)h+=tabs('pk',PK,CC.pk)+'<div class="mut">'+(P.length?plu(P.length,'puzzle')+(open<P.length?', '+open+' not solved yet':'')+'. ':'No puzzles of this kind yet. ')+done+' of '+L.length+' games checked.</div>'+(P.length?'<button class="b" id="pp">'+(open?'Solve '+plu(open,'puzzle'):'Solve them again')+'</button>':'');
  else h+='<div class="mut">Stockfish finds the moves you missed and the wins you let go, and turns each one into a puzzle.</div>';
  if(left)h+='<button class="b'+(P.length?' ton':'')+'" id="pc">'+(done?'Check '+plu(Math.min(left,MAXSCAN),'more game'):'Make puzzles')+'</button>'+(left>MAXSCAN?'<div class="sm mut">'+MAXSCAN+' games at a time.</div>':'');
  if(CC.note)h+='<div class="sm" role="status" style="color:#ffb4b4">'+esc(CC.note)+'</div>';return h+'</div>'}
function gameRow(g,R){var r=R[g.id],my=r?r.a:g.ca?g.ca[g.me]:null,c=r?r.c:{},m='';[['brilliant','!!'],['great','!'],['miss','✕'],['blunder','??']].forEach(function(x){if(c[x[0]])m+=' <span class="'+x[0]+'">'+x[1]+c[x[0]]+'</span>'});
  return '<button class="gr" data-g="'+esc(g.id)+'"><span class="rz '+g.r+'">'+{W:'Won',L:'Lost',D:'Draw'}[g.r]+'</span><span class="gi"><b>'+esc(g.opp)+' <span class="mut">'+(g.or||'')+'</span></b><span class="sm mut">'+{rapid:'Rapid',blitz:'Blitz',bullet:'Bullet',daily:'Daily'}[g.tc]+(g.t?' '+esc(g.t):'')+', '+(g.me==='w'?'White':'Black')+', '+fdate(g.end)+'</span></span><span class="ga">'+(my!=null?'<b>'+Math.round(my)+'%</b>':'')+'<span class="sm">'+m+'</span></span></button>'}
function drawCC(){var y=root.scrollTop,L=picked(),R=revs(),s=CC.stats,rt=s?[['Rapid','chess_rapid'],['Blitz','chess_blitz'],['Bullet','chess_bullet'],['Daily','chess_daily']].map(function(x){var v=s[x[1]]&&s[x[1]].last;return v?x[0]+' '+v.rating:''}).filter(Boolean).join(', '):'';
  backFn=null;
  root.innerHTML=HDR('Chess.com games')+'<div class="c pl" id="ccp"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><div style="font-size:22px;font-weight:700;overflow:hidden;text-overflow:ellipsis">'+esc(CC.name)+'</div><div class="mut sm">'+(rt||'&nbsp;')+'</div></div><button class="b ton sm" id="cx">Change</button></div>'
   +tabs('ft',TC,CC.tc)+tabs('fr',RS,CC.res)+'<div class="sm mut" style="margin-bottom:-6px">How many games, newest first</div>'+tabs('fg',RG,CC.rg)
   +(CC.rg==='dates'?'<div class="g2"><label class="sm mut">From<input type="date" id="d1" value="'+esc(CC.from)+'" max="'+dayStr(Date.now())+'"></label><label class="sm mut">To<input type="date" id="d2" value="'+esc(CC.to)+'" max="'+dayStr(Date.now())+'"></label></div>':'')+'</div>'
   +puzCard(L,R)
   +'<div class="c pl" style="gap:0;margin-bottom:16px"><div class="row" style="justify-content:space-between"><b>'+(L.length?'Tap a game to see every move':CC.busy?'':'No games match')+'</b></div>'+L.slice(0,CC.show).map(function(g){return gameRow(g,R)}).join('')
   +(CC.busy?'<div class="spin"></div><div class="sm mut" style="text-align:center">Getting '+esc(CC.arch[CC.at]||'')+'…</div>':'')+(CC.err?'<div role="alert" style="color:#ffb4b4;padding:8px 0">'+esc(CC.err)+'</div><button class="b ton" id="rf">Try again</button>':'')
   +(L.length>CC.show?'<button class="b ton" id="sm">Show more</button>':'')+(!CC.busy&&CC.paused&&CC.at<CC.arch.length?'<button class="b ton" id="ol">Look further back</button>':'')
   +(!CC.busy&&!L.length&&!CC.err&&!CC.paused?'<div class="mut">Try another time control, result or range.</div>':'')+'</div>';
  hdrWire();root.scrollTop=y;
  var pick=function(id,f){var e=$('#'+id);if(e)e.onclick=function(v){var b=v.target.closest('[data-v]');if(!b)return;f(b.dataset.v);CC.note='';drawCC();fill()}};
  if(!CC.scan){pick('ft',function(v){CC.tc=v;CC.show=20});pick('fr',function(v){CC.res=v;CC.show=20});pick('fg',function(v){CC.rg=v;CC.show=20})}else root.querySelectorAll('#ft button,#fr button,#fg button,#d1,#d2').forEach(function(b){b.disabled=true});
  pick('pk',function(v){CC.pk=v});['d1','d2'].forEach(function(id){var e=$('#'+id);if(e)e.onchange=function(){if(!e.value)return;CC[id==='d1'?'from':'to']=e.value;if(CC.from>CC.to){if(id==='d1')CC.to=CC.from;else CC.from=CC.to}drawCC();fill()}});
  $('#cx').onclick=function(){if(CC.scan)CC.scan.stop=true;CC=null;gen++;askUser('')};
  var on=function(id,f){var e=$('#'+id);if(e)e.onclick=f};
  on('rf',fill);on('ol',fill);on('sm',function(){CC.show+=30;drawCC()});on('pc',scan);on('ps',function(){CC.scan.stop=true;CC.scan=null;drawCC()});on('pp',playPuz);
  root.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var g=CC.games.find(function(x){return x.id===b.dataset.g});CC.y=root.scrollTop;reviewCC(g)}})}
function backToCC(){gen++;A=null;if(!CC)return openImport();drawCC();root.scrollTop=CC.y||0}
function reviewCC(g){run({pgn:ccPgn(g),title:'vs '+g.opp,me:g.me,cc:g,back:backToCC})}
/* analyse the picked games one after another; every finished game is saved, so stopping or losing the network loses nothing */
function scan(){var C=CC,R=revs(),L=picked().filter(function(g){return !R[g.id]}).slice(0,MAXSCAN),s=C.scan={i:0,n:L.length,stop:false},busy=0,skipped=0;C.note='';drawCC();
  (function next(){if(CC!==C||s.stop)return;if(s.i>=L.length){C.scan=null;C.note=skipped?plu(skipped,'game')+' could not be checked.':'';if(onCC())drawCC();return}
    var g=L[s.i];post('/analyze',{pgn:ccPgn(g),depth:12},120000).then(function(j){
      if(j.ok){busy=0;saveRev(g,j);if(CC!==C||s.stop)return;s.i++;if(onCC())drawCC();return next()}
      if(CC!==C||s.stop)return;
      if(/busy/i.test(j.error||'')&&busy++<8)return wait(4000).then(next);
      if(/Network|this hour|busy/i.test(j.error||'')){C.scan=null;C.note='Stopped after '+plu(s.i,'game')+'. '+j.error+'. What was found is saved.';if(onCC())drawCC();return}
      skipped++;s.i++;if(onCC())drawCC();next()})})()}
function puzItem(p,g,back){var no=Math.floor((p.n-1)/2)+1,q=p.k==='star'?'You found a '+p.c+' move here against '+g.opp+'. Find it again.':p.k==='miss'?g.opp+' slipped and gave you a chance. You played '+p.p+' and let it go. What was better?':'You played '+p.p+' here against '+g.opp+'. Find a better move.';
  return {f:p.f,t:'Move '+no+' against '+g.opp,q:q,h:p.m?(p.m===1?'There is checkmate in one.':'There is a forced checkmate.'):/x/.test(p.s||'')?'Something can be taken.':/\+/.test(p.s||'')?'Start with a check.':'Look for the move that makes a threat.',m:'plan'}}
function playPuz(){if(!window.gambitPuzzles)return toast('Open Gambit to solve puzzles');var sv={};try{sv=JSON.parse(LS('gb-solved')||'{}')}catch(e){}
  var P=puzOf(picked(),revs(),CC.pk),O=P.filter(function(p){return !sv[p.z.f]});if(!O.length)O=P;if(CC.scan)CC.scan.stop=true,CC.scan=null;closeAll();window.gambitPuzzles(O.map(function(p){return puzItem(p.z,p.g)}),0)}
var mineAt=0,mineV=null;function mine(){if(mineV&&Date.now()-mineAt<60000)return Promise.resolve(mineV);return post('/me',{auth:auth()},10000).then(function(m){if(m.ok){mineV=m;mineAt=Date.now();meData=m}return m})}
window.GGA={mine:mine,auth:auth,openImport:openImport,openLeaderboard:openLeaderboard,openAnalyze:openAnalyze,makePgn:makePgn,recordLocal:recordLocal,copy:copy,closeAll:closeAll,home:goHome,setHandle:function(h){LS('gb-handle',String(h||'').slice(0,20))}};
})();
