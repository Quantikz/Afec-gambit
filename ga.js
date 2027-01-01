/* Afec Gambit: player identity, Rankings (leaderboard) and Stockfish game analysis (PGN / moves).  Plain JS, needs chess.js (Chess).
   GGA.auth()            {init, pid, handle}: Telegram initData (verified by the server), a private local player id, an editable handle
   GGA.openLeaderboard() top players + your rating card + your recent games
   GGA.openAnalyze(o)    o={pgn|moves,fen,title}: full Stockfish 19 game analysis; with no game it shows a paste box + recent games
   GGA.openImport(user)  Chess.com games by username: filter, review any game, make puzzles from a range of games
   GGA.makePgn(o)        build a PGN;  GGA.recordLocal(pgn,title) remember a game for the "recent games" list;  GGA.copy(text,msg) */
(function(){'use strict';
var API='/mp/api',LS=function(k,v){try{if(v===undefined){var x=localStorage.getItem(k);return x}localStorage.setItem(k,v);if(window.gbDirty)gbDirty()}catch(e){return null}};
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
+'#gga .spin{width:28px;height:28px;border-radius:50%;border:4px solid rgba(255,255,255,.2);border-top-color:#f4f6f7;animation:ggs 1s linear infinite;margin:10px auto}@keyframes ggs{to{transform:rotate(360deg)}}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var root=document.createElement('div');root.id='gga';root.hidden=true;root.setAttribute('role','dialog');document.body.appendChild(root);
var $=function(s){return root.querySelector(s)};
var gen=0;
var backFn=null;
function closeAll(){var was=!root.hidden;gen++;if(A&&A.tour){A.tour=null;if(window.gambitHush)window.gambitHush()}backFn=null;root.hidden=true;root.innerHTML='';if(was&&window.gambitPlanReady)window.gambitPlanReady()}
function goHome(){closeAll();if(window.GMP&&GMP.home){GMP.home();return}if(typeof window.gambitHome==='function')window.gambitHome();else location.href='/'}
var IK={prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',first:'M18 5l-7 7 7 7M6 5v14',last:'M6 5l7 7-7 7M18 5v14',home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'},ik=function(k){return '<svg class="k" viewBox="0 0 24 24" aria-hidden="true"><path d="'+IK[k]+'"/></svg>'};
function HDR(t){return '<div class="mh"><button class="hb" id="gb" aria-label="Back">'+ik('prev')+'</button><h1>'+esc(t)+'</h1><button class="hb" id="gh" aria-label="Today">'+ik('home')+'</button></div>'}
function hdrWire(){$('#gh').onclick=goHome;$('#gb').onclick=function(){if(A&&A.tour)return talkEnd();backFn?backFn():closeAll()}}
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
var A=null,sel=0,fens=[];
var GL={brilliant:'!!',great:'!',best:'',excellent:'',good:'',book:'',forced:'',inaccuracy:'?!',mistake:'?',miss:'✕',blunder:'??'};
var LBL={brilliant:'Brilliant',great:'Great',best:'Best',excellent:'Excellent',good:'Good',book:'Book',forced:'Only move',inaccuracy:'Inaccuracy',mistake:'Mistake',miss:'Miss',blunder:'Blunder'};
var CLS=['brilliant','great','best','excellent','good','book','forced','inaccuracy','mistake','miss','blunder'],MARK={brilliant:'!!',great:'!',best:'★',excellent:'✓',inaccuracy:'?!',mistake:'?',miss:'✕',blunder:'??'};
function evTxt(e){if(!e)return '';if(e.mate!=null)return '#'+Math.abs(e.mate)*(e.mate<0?-1:1);if(e.term==='mate')return 'mate';var v=e.cp/100;return (v>0?'+':'')+v.toFixed(1)}
function openAnalyze(o){o=o||{};++gen;root.hidden=false;A=null;backFn=null;
  if(o.pgn||o.moves){return run(o)}
  var loc=localGames(),h=(meData&&meData.history)||[];
  var recent=loc.map(function(x,i){return '<button class="b out sm" data-l="'+i+'" style="justify-content:flex-start;text-align:left">'+esc(x.t.replace(' · ',', '))+', '+esc(x.d)+'</button>'}).join('');
  root.innerHTML=HDR('Analyze a game')+'<div class="c"><h2>From Chess.com</h2><div class="mut">Type a username, pick any game, and turn your games into puzzles.</div><button class="b" id="ci">Get Chess.com games</button></div><div class="c"><h2>Paste the moves</h2><textarea id="ap" rows="7" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."></textarea>'
   +'<button class="b ton" id="ar">Check this game</button><div class="sm" id="ae" style="color:#ffb4b4"></div></div>'
   +'<div class="c"><h2>Recent games</h2><div class="sm mut">Games from this phone'+(h.length?' and your ranked games':'')+'.</div>'+(recent||h.length?recent:'<div class="sm mut">None yet. Finish a game and it appears here.</div>')
   +(h.length?h.map(function(x,i){return '<button class="b out sm" data-h="'+i+'" style="justify-content:flex-start;text-align:left">Ranked against '+esc(x.opp)+', '+({W:'won',L:'lost',D:'draw'}[x.res]||x.res)+' '+(x.delta>=0?'+':'')+x.delta+'</button>'}).join(''):'')+'</div>';
  hdrWire();$('#ci').onclick=function(){openImport()};
  root.querySelectorAll('[data-l]').forEach(function(b){b.onclick=function(){run({pgn:loc[+b.dataset.l].pgn,title:loc[+b.dataset.l].t})}});
  root.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){run({pgn:h[+b.dataset.h].pgn,title:'vs '+h[+b.dataset.h].opp})}});
  $('#ar').onclick=function(){var t=($('#ap').value||'').trim();if(t.length<4){$('#ae').textContent='Paste a PGN or moves first.';return}
    if(/^\s*(\[|\d+\s*\.)/.test(t)||/[a-h][1-8]/.test(t)&&t.indexOf('.')>=0)run({pgn:t,title:'Pasted game'});else run({moves:t.replace(/\d+\.(\.\.)?/g,' ').split(/\s+/).filter(Boolean),title:'Pasted game'})}}
function run(o){var my=++gen;root.hidden=false;backFn=o.back||null;var title=o.title||'Game analysis';
  root.innerHTML=HDR(title)+'<div class="c"><div class="spin"></div><div style="text-align:center;font-weight:700">Checking every move…</div><div class="prog"><i id="abar" style="display:block;height:100%;border-radius:2px;background:var(--l,#dfe5ea);width:2%;transition:width .6s"></i></div><div class="sm mut" style="text-align:center">Stockfish looks deep at each move. A long game can take a minute.</div></div>';hdrWire();
  var job=Math.random().toString(36).slice(2,12)+Date.now().toString(36),tm=setInterval(function(){var b=$('#abar');if(my!==gen||!b)return clearInterval(tm);
    fetch(API+'/analyze/'+job).then(function(r){return r.json()}).then(function(q){if(q&&q.done>0&&my===gen&&$('#abar'))$('#abar').style.width=Math.max(2,Math.round(q.done*92))+'%'}).catch(function(){})},1500);
  post('/analyze',{pgn:o.pgn,moves:o.moves,fen:o.fen,job:job},150000).then(function(j){clearInterval(tm);
    if(my!==gen)return;if(!j.ok){root.innerHTML=HDR(title)+'<div class="c"><div style="color:#ffb4b4">'+esc(j.error||'Analysis failed')+'</div><button class="b" id="rb">Try again</button><button class="b out" id="nb">Analyze a different game</button></div>';hdrWire();$('#rb').onclick=function(){run(o)};$('#nb').onclick=function(){openAnalyze({})};return}
    A=j;A.title=title;A.pgn=o.pgn||null;A.me=o.me||null;A.cc=o.cc||null;A.src=o;sel=0;if(o.cc)saveRev(o.cc,j);buildFens();drawA();root.scrollTop=0})}
function buildFens(){var c=new Chess(A.startFen);fens=[c.fen()];A.moves.forEach(function(m){c.move({from:m.uci.slice(0,2),to:m.uci.slice(2,4),promotion:m.uci[4]});fens.push(c.fen())})}
function PS(id){try{if(typeof PC!=='undefined'&&PC&&PC[id])return PC[id]}catch(e){}return 'assets/pieces/'+id+'.svg'}
function board(i){var fen=fens[i],rows=fen.split(' ')[0].split('/'),pb=[];rows.forEach(function(r){for(var k=0;k<r.length;k++){var ch=r[k];if(/\d/.test(ch)){for(var n=0;n<+ch;n++)pb.push(null)}else pb.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase())}});
  var m=i>0?A.moves[i-1]:null,bm=m&&m.best&&m.drop>=2&&m.cls!=='book'?m.best.uci:null,h='';
  for(var rr=0;rr<8;rr++)for(var ff=0;ff<8;ff++){var r=A.me==='b'?7-rr:rr,f=A.me==='b'?7-ff:ff,idx=r*8+f,n='abcdefgh'[f]+(8-r),cls='sq '+((r+f)%2?'d':'l');
    if(m&&(m.uci.slice(0,2)===n||m.uci.slice(2,4)===n))cls+=' lm';if(bm&&(bm.slice(0,2)===n||bm.slice(2,4)===n))cls+=' bm';
    h+='<div class="'+cls+'">'+(pb[idx]?'<img alt="" src="'+PS(pb[idx])+'" draggable="false">':'')+(m&&m.uci.slice(2,4)===n&&MARK[m.cls]?'<i class="bdg tag '+m.cls+(rr===0?' lo':'')+(ff===7?' le':'')+'">'+MARK[m.cls]+'</i>':'')+'</div>'}return h}
function graph(){var s=A.series,n=s.length,W=356,H=96;if(n<2)return '';var pts=s.map(function(v,i){var y=H/2-Math.max(-500,Math.min(500,v))/500*(H/2-4);return (i*W/(n-1)).toFixed(1)+' '+y.toFixed(1)});
  var cx=(sel*W/(n-1)).toFixed(1);return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block"><rect width="'+W+'" height="'+H+'" rx="8" fill="#2a2f36"/><path d="M0 '+H+' L'+pts.join(' L')+' L'+W+' '+H+' Z" fill="#e6e8eb"/><line x1="0" y1="'+H/2+'" x2="'+W+'" y2="'+H/2+'" stroke="#7d8590" stroke-dasharray="3 3"/><line x1="'+cx+'" y1="0" x2="'+cx+'" y2="'+H+'" stroke="#f4f6f7" stroke-width="2"/></svg>'}
/* both players side by side: accuracy, then how many moves of each kind, then accuracy by phase */
function report(wn,bn){var W=A.white,B=A.black,pc=function(v){return v==null?'–':v+'%'},ca=A.cc&&A.cc.ca,row=function(a,l,b,c){return '<div class="ct"><b>'+a+'</b><span class="'+(c||'mut')+'">'+l+'</span><b>'+b+'</b></div>'};
  return '<div class="c"><h2>Game report</h2>'+(A.opening?'<div class="mut">'+esc(A.opening)+'</div>':'')+'<div><div class="ct sm mut"><div>'+esc(wn)+'</div><span></span><div style="text-align:right">'+esc(bn)+'</div></div><div class="ct hd"><b>'+pc(W.accuracy)+'</b><span>Accuracy</span><b>'+pc(B.accuracy)+'</b></div>'
   +(ca&&ca.w!=null&&ca.b!=null?row(Math.round(ca.w*10)/10+'%','On Chess.com',Math.round(ca.b*10)/10+'%'):'')
   +(W.rating||B.rating?row(W.rating||'–','Played like',B.rating||'–'):'')
   +CLS.filter(function(k){return k==='brilliant'||k==='great'||k==='miss'||k==='blunder'||W.counts[k]||B.counts[k]}).map(function(k){return row(W.counts[k]||0,LBL[k]+(GL[k]?' '+GL[k]:''),B.counts[k]||0,k)}).join('')
   +[['open','Opening'],['mid','Middlegame'],['end','Endgame']].filter(function(p){return W.phases&&(W.phases[p[0]]!=null||B.phases[p[0]]!=null)}).map(function(p){return row(pc(W.phases[p[0]]),p[1],pc(B.phases[p[0]]))}).join('')+'</div>'+(W.rating||B.rating?'<div class="sm mut">'+(W.rated||B.rated?'Played like compares this game with how players of the same rating usually do.':'Played like is only a rough guess, because this game has no player ratings.')+'</div>':'')+'</div>'}
/* a brilliant in words: what was given, what it buys, and how it goes on, all from the engine's line */
var GN={q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
function listOf(W){var c={},o=[];W.forEach(function(x){c[x]=(c[x]||0)+1});['q','r','b','n'].forEach(function(k){if(c[k])o.push(c[k]===1?'a '+GN[k]:({2:'two ',3:'three ',4:'four '}[c[k]]||c[k]+' ')+GN[k]+'s')});return o.length>1?o.slice(0,-1).join(', ')+' and '+o[o.length-1]:o[0]||''}
function giftWords(m,talk){var g=m.gift,cp=m.eval&&m.eval.cp!=null?m.eval.cp*(m.color==='w'?1:-1):null,s=function(x){return talk?sanWords(x):x},a=g.gave==='q'?'the queen':'a '+GN[g.gave],w=g.win.slice();
  var near=g.mate&&g.mate<=5,x='Gives up '+a+(near?' to force checkmate.':!g.mate&&g.net>=1&&w.length?' to win '+(w.length===1&&w[0]==='q'?'the queen':listOf(w))+'.':!g.mate&&g.net>=1?' and gets more back in pawns.':' for '+(g.mate||cp>=300?'a winning attack.':cp>=120?'a strong attack.':'better play.'));
  if(!g.next)return x;x+=' If they take it, '+(talk?'next comes '+sanWords(g.next):s(g.next)+(g.mate===1?' is checkmate':' comes next'))+'.';return x+(near&&g.mate>1?' That leads to checkmate in '+g.mate+'.':'')}
/* plain-words reason, from the coach in the main app (not on the multiplayer-only page) */
function why(m,talk){if(m.gift)return giftWords(m,talk);if(!window.gambitExplain)return '';try{var f=fens[m.ply-1],bad=/^(inaccuracy|mistake|miss|blunder)$/.test(m.cls);if(m.cls==='book')return 'A known opening move.';if(m.cls==='forced')return 'The only legal move.';
  if(bad&&m.best)return window.gambitExplain(f,m.best.uci,A.me||m.color)[0]||'';var s=window.gambitExplain(f,m.uci,A.me||m.color);return m.cls==='brilliant'?'A sacrifice that works. '+(s.filter(function(x){return !/^(Careful|It leaves|It takes a)/.test(x)})[0]||''):s[0]||''}catch(e){return ''}}
function drawA(){var hd=A.headers||{},wn=hd.White||'White',bn=hd.Black||'Black',m=sel>0?A.moves[sel-1]:null,pz=m&&A.cc&&window.gambitPuzzles&&m.color===A.me?(A.puzzles||[]).filter(function(p){return p.ply===m.ply})[0]:null;
  var mvs='';A.moves.forEach(function(x,i){if(x.color==='w')mvs+='<b>'+(Math.floor((x.ply-1)/2)+1)+'.</b>';else if(i===0)mvs+='<b>1.</b><span></span>';mvs+='<button data-p="'+(i+1)+'" class="'+x.cls+(sel===i+1?' cur':'')+'">'+esc(x.san)+GL[x.cls]+'</button>'});
  var info=m?'<div class="c pl" style="gap:4px;min-height:52px"><div><span class="tag '+m.cls+'">'+LBL[m.cls]+'</span> <span class="mut">'+evTxt(m.eval)+(m.drop>=5?', lost '+m.drop+'% winning chance':'')+'</span></div>'+(m.best&&m.drop>=2&&m.cls!=='book'?'<div>Better was <b>'+esc(m.best.san||m.best.uci)+'</b>, the green squares.'+(/^(inaccuracy|mistake|miss|blunder)$/.test(m.cls)?' '+esc(why(m)):'')+(m.best.line&&m.best.line.length>1?' <span class="mut">Then '+esc(m.best.line.slice(1,4).join(' '))+'</span>':'')+'</div>':'<div>'+esc(why(m))+'</div>')+(pz?'<button class="b ton sm" id="tp" style="margin-top:6px">Solve this position</button>':'')+(m.color===(A.me||m.color)&&/^(mistake|miss|blunder)$/.test(m.cls)&&window.gambitPlayFrom?'<button class="b ton sm" id="po" style="margin-top:6px">Play it out from here</button>':'')+'</div>'
    :'<div class="c pl mut" style="min-height:52px">Step through the game, or tap a move below.</div>';
  var tp=A.turning.length?A.turning.map(function(t){return '<button class="b out sm" data-p="'+t.ply+'" style="justify-content:flex-start;text-align:left;height:auto;padding:8px 12px"><span class="tag '+t.cls+'">'+LBL[t.cls]+'</span> '+(Math.floor((t.ply-1)/2)+1)+(t.color==='w'?'. ':'… ')+esc(t.san)+(t.best?' <span class="mut">better: '+esc(t.best)+'</span>':'')+'</button>'}).join(''):'<div class="sm mut">No big moments. A steady game.</div>';
  var pgn=A.pgn||('[White "'+wn+'"]\n[Black "'+bn+'"]\n\n'+A.sans.map(function(s,i){return (i%2?'':(i/2+1)+'. ')+s}).join(' '));
  var lb=m?(Math.floor((m.ply-1)/2)+1)+(m.color==='w'?'. ':'... ')+m.san+GL[m.cls]:'Start';
  root.innerHTML=HDR(A.title)+'<div class="bd" id="ab">'+board(sel)+'</div><div class="w nvb"><button id="pf" aria-label="First move"'+(sel?'':' disabled')+'>'+ik('first')+'</button><button id="pp" aria-label="Previous move"'+(sel?'':' disabled')+'>'+ik('prev')+'</button><b>'+esc(lb)+'</b><button id="pn" aria-label="Next move"'+(sel<A.moves.length?'':' disabled')+'>'+ik('next')+'</button><button id="pl" aria-label="Last move"'+(sel<A.moves.length?'':' disabled')+'>'+ik('last')+'</button></div>'+(A.tour&&m?talkCard(m):info+(moments().length?'<div class="c pl"><button class="b" id="tk">Talk me through it</button></div>':''))
   +'<div class="c pl">'+graph()+'</div><div class="c pl"><div class="mvs" id="amv">'+mvs+'</div></div>'
   +report(wn,bn)+'<div class="c"><h2>Key moments</h2><div style="display:flex;flex-direction:column">'+tp+'</div></div>'
   +'<div class="c pl" style="margin-bottom:16px"><button class="b ton" id="cp">Copy as PGN</button>'+'<button class="b ton" id="na">Check another game</button><div class="sm mut" style="text-align:center">Stockfish 19, depth '+A.depth+'</div></div>';
  hdrWire();var tk=$('#tk');if(tk)tk.onclick=function(){A.tour=moments();talkGo(0)};if(A.tour&&m){$('#tn').onclick=function(){talkGo(A.at+1)};$('#tx').onclick=function(){talkEnd()};$('#tr').onclick=function(){if(window.gambitSay)window.gambitSay(tellMove(m))}}
  var go=function(i,top){if(A.tour){A.tour=null;if(window.gambitHush)window.gambitHush()}var y=root.scrollTop;sel=Math.max(0,Math.min(A.moves.length,i));drawA();root.scrollTop=top?0:y;if(top){var t=$('#ab');if(t&&t.scrollIntoView)try{t.scrollIntoView({block:'center'})}catch(e){}}};
  root.querySelectorAll('[data-p]').forEach(function(b){b.onclick=function(){go(+b.dataset.p,true)}});
  $('#pf').onclick=function(){go(0)};$('#pp').onclick=function(){go(sel-1)};$('#pn').onclick=function(){go(sel+1)};$('#pl').onclick=function(){go(A.moves.length)};
  $('#cp').onclick=function(){copy(pgn,'PGN copied')};$('#na').onclick=function(){backFn?backFn():openAnalyze({})};
  if($('#po'))$('#po').onclick=function(){var f=fens[m.ply-1],c=m.color;closeAll();window.gambitPlayFrom(f,c)};
  if(pz&&$('#tp'))$('#tp').onclick=function(){var g=A.cc,x={k:pz.k,c:pz.cls,f:pz.f,u:pz.u,s:pz.s,p:pz.p,n:pz.ply,m:pz.mate};closeAll();window.gambitPuzzles([puzItem(x,g)],0)}}
/* ---- the coach talks through the key moments, one at a time ---- */
var MT={missmate:'Missing checkmate',mate:'Walking into checkmate',hang:'Leaving pieces to be taken',fork:'Walking into forks',free:'Missing free material',plan:'Letting the position slip'};
var PNM={K:'king',Q:'queen',R:'rook',B:'bishop',N:'knight'};
function sanWords(s){if(!s)return '';if(/^O-O-O/.test(s))return 'castling queenside';if(/^O-O/.test(s))return 'castling kingside';var m=/^([KQRBN]?)[a-h]?[1-8]?(x?)([a-h][1-8])(=([QRBN]))?/.exec(s);if(!m)return s;
  return (PNM[m[1]]||'pawn')+(m[2]?' takes on ':' to ')+m[3]+(m[5]?', making a '+PNM[m[5]]:'')+(/#/.test(s)?', checkmate':/\+/.test(s)?', check':'')}
function tellMove(m){var me=A.me||'w',mine=m.color===me,who=A.me?(mine?'You':'They'):(m.color==='w'?'White':'Black'),no=Math.floor((m.ply-1)/2)+1,kind=LBL[m.cls].toLowerCase(),x='Move '+no+'. '+who+' played '+sanWords(m.san)+'. ';
  if(m.cls==='brilliant')return x+'Brilliant. '+why(m,true).replace(/^A sacrifice/,'It is a sacrifice').replace(/^Gives/,'It gives');
  if(m.cls==='great')return x+'A great move, the one that kept the result. '+why(m);
  x+='That is '+(/^[aeiou]/.test(kind)?'an ':'a ')+kind+'. ';
  var rp=m.reply&&m.reply.san?sanWords(m.reply.san):'';
  x+={missmate:'There was a forced checkmate here. ',mate:'It allows a forced checkmate'+(rp?', starting with '+rp:'')+'. ',hang:'It lets the other side win material with '+rp+'. ',fork:'It allows a fork with '+rp+'. ',free:'There was material to win. ',plan:'It gave away '+Math.round(m.drop)+' percent of the winning chance. '}[m.t]||'';
  if(m.best)x+='Better was '+sanWords(m.best.san)+'. '+why(m);return x.replace(/\s+/g,' ').trim()}
function moments(){var k=/^(brilliant|great|miss|mistake|blunder)$/,L=A.moves.filter(function(m){return k.test(m.cls)&&(!A.me||m.color===A.me)});if(L.length>8){var s=L.slice().sort(function(a,b){return (/^(brilliant|great)$/.test(b.cls)?45:b.drop)-(/^(brilliant|great)$/.test(a.cls)?45:a.drop)}).slice(0,8);L=L.filter(function(m){return s.indexOf(m)>=0})}return L}
function talkGo(i){var L=A.tour;if(i>=L.length){talkEnd(true);return}A.at=i;sel=L[i].ply;drawA();root.scrollTop=0;if(window.gambitSay)window.gambitSay(tellMove(L[i]))}
function talkEnd(done){A.tour=null;if(window.gambitHush)window.gambitHush();drawA();root.scrollTop=0;if(done)toast('That was the last key moment')}
function talkCard(m){var L=A.tour,z=(A.puzzles||[]).some(function(p){return p.ply===m.ply})&&A.cc&&window.gambitPuzzles;
  return '<div class="c" id="tour" style="gap:10px"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span><span class="tag '+m.cls+'">'+LBL[m.cls]+'</span> <span class="mut">'+(A.at+1)+' of '+L.length+'</span></span><button class="b ton sm" id="tr">Say it again</button></div><div aria-live="polite" style="font-size:17px">'+esc(tellMove(m))+'</div><div class="g2"><button class="b ton" id="tx">Stop</button><button class="b" id="tn">'+(A.at+1<L.length?'Next':'Finish')+'</button></div>'+(z?'<button class="b out sm" id="tp" style="border:0;font-weight:700">Solve this position</button>':'')+'</div>'}
/* ---- patterns across every checked game in the chosen range ---- */
var MINMV=8;
function patData(L,R,ck){var X=L.filter(function(g){return R[g.id]}),P=X.filter(function(g){return R[g.id].n>=MINMV}),n=P.length,o={all:X.length,n:n,skip:X.length-n,G:P.slice().reverse()},sum=function(f){return P.reduce(function(a,g){return a+(f(R[g.id],g)||0)},0)};if(!n)return o;
  o.acc=sum(function(r){return r.a})/n;o.bl=sum(function(r){return r.c.blunder})/n;o.win=P.filter(function(g){return g.r==='W'}).length/n*100;
  var h=Math.floor(n/2),mean=function(a){return a.reduce(function(s,g){return s+R[g.id].a},0)/a.length};o.diff=n>=8?mean(P.slice(0,h))-mean(P.slice(n-h)):null;
  o.ph=['open','mid','end'].map(function(k){var v=P.map(function(g){return R[g.id].ph[k]}).filter(function(x){return x!=null});return {k:k,n:v.length,v:v.length?v.reduce(function(a,b){return a+b},0)/v.length:null}});
  var w=o.ph.filter(function(p){return p.n>=3}).sort(function(a,b){return a.v-b.v});o.weak=w.length>1?w[0]:null;
  var T={};X.forEach(function(g){var t=R[g.id].t||{};Object.keys(t).forEach(function(k){T[k]=(T[k]||0)+t[k]})});o.mt=Object.keys(T).map(function(k){return {k:k,n:T[k]}}).sort(function(a,b){return b.n-a.n});
  var O={};P.forEach(function(g){var r=R[g.id],k=(r.o||'Other opening')+'|'+g.me,e=O[k]=O[k]||{o:r.o||'Other opening',me:g.me,n:0,w:0,d:0,a:0};e.n++;e.a+=r.a;if(g.r==='W')e.w++;if(g.r==='D')e.d++});
  o.op=Object.keys(O).map(function(k){var e=O[k];e.acc=e.a/e.n;e.s=(e.w+e.d/2)/e.n*100;return e}).sort(function(a,b){return b.n-a.n||b.s-a.s});
  o.col=['w','b'].map(function(c){var q=P.filter(function(g){return g.me===c});return {c:c,n:q.length,w:q.filter(function(g){return g.r==='W'}).length,a:q.length?mean(q):null}});
  var E={};L.filter(function(g){return g.r==='L'}).forEach(function(g){var k={checkmated:'Checkmated',timeout:'Ran out of time',resigned:'Resigned',abandoned:'Left the game'}[g.how]||'Other';E[k]=(E[k]||0)+1});o.end=Object.keys(E).map(function(k){return {k:k,n:E[k]}}).sort(function(a,b){return b.n-a.n});
  o.tm=P.reduce(function(a,g){var w=R[g.id].w;if(w){a.n++;a.m+=w.m;a.q+=w.q;a.v+=w.v;a.b+=w.b;a.f+=w.f;a.l+=w.l}return a},{n:0,m:0,q:0,v:0,b:0,f:0,l:0});return o}
var PHN={open:'Opening',mid:'Middlegame',end:'Endgame'};
function bar(l,v,max,t,hot){return '<div><div class="row" style="justify-content:space-between;flex-wrap:nowrap;margin-bottom:6px"><span>'+esc(l)+'</span><b style="white-space:nowrap">'+t+'</b></div><div style="height:8px;border-radius:2px;background:rgba(0,0,0,.42);overflow:hidden"><i style="display:block;height:100%;border-radius:0 4px 4px 0;width:'+(v?Math.max(2,Math.round(v/max*100)):0)+'%;background:'+(hot?'#ff9f43':'var(--l,#dfe5ea)')+'"></i></div></div>'}
/* accuracy per game, oldest to newest: a dot for each game, a line for the average of the last 5 */
function trend(G,R,at){var W=340,H=150,l=30,b=8,n=G.length,xs=function(i){return l+8+(n<2?0:i*(W-l-16)/(n-1))},ys=function(v){return 8+(100-v)*(H-b-8)/100},a=G.map(function(g){return R[g.id].a}),av=a.map(function(_,i){var q=a.slice(Math.max(0,i-4),i+1);return q.reduce(function(s,v){return s+v},0)/q.length});
  return '<svg viewBox="0 0 '+W+' '+H+'" id="tsv" role="img" aria-label="Accuracy in each game, oldest on the left" style="width:100%;height:auto;display:block;touch-action:pan-y">'+[0,50,100].map(function(v){return '<line x1="'+l+'" x2="'+W+'" y1="'+ys(v)+'" y2="'+ys(v)+'" stroke="#2a2f36"/><text x="'+(l-6)+'" y="'+(ys(v)+4)+'" fill="#a3aab3" font-size="11" text-anchor="end">'+v+'</text>'}).join('')
   +a.map(function(v,i){return '<circle cx="'+xs(i).toFixed(1)+'" cy="'+ys(v).toFixed(1)+'" r="'+(i===at?6:4)+'" fill="'+(i===at?'#fff':'#7d8590')+'" stroke="#1a1d21" stroke-width="2"/>'}).join('')+'<path d="M'+av.map(function(v,i){return xs(i).toFixed(1)+' '+ys(v).toFixed(1)}).join(' L')+'" fill="none" stroke="#f4f6f7" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/></svg>'}
function clockCard(t){if(!t||t.n<3||t.b<5)return '';var f=t.f/t.b*100,q=t.q/t.v*100,l=t.l/t.b*100,m=t.m/t.n,x=l>=30?'Many of your bad moves come when your clock is almost empty. Play the opening faster and keep time for later.':f>q+8?'You blunder more when you move fast. Before every move, take one breath and look at their checks and captures.':f<q-8?'Your bad moves come after long thinks. If two moves look equal, choose the safer one and move on.':'Speed is not your main problem. Your bad moves come at your normal pace.';
  return '<div class="c"><h2>Your clock</h2><div>'+x+'</div><div>'+[['Average time for a move',(m<10?m.toFixed(1):Math.round(m))+' s'],['Bad moves played fast',t.f+' of '+t.b],['Bad moves in time trouble',t.l+' of '+t.b]].map(function(r){return '<div class="row" style="justify-content:space-between;min-height:36px;flex-wrap:nowrap"><span class="mut">'+r[0]+'</span><b>'+r[1]+'</b></div>'}).join('')+'</div><div class="sm mut">Fast means less than half your usual time in that game.</div></div>'}
function openPatterns(at){var L=picked(),R=revs(),d=patData(L,R),y=typeof at==='number'?root.scrollTop:0;backFn=backToCC;A=null;
  var many=function(k){return puzOf(L,R,'all').filter(function(p){return p.z.t===k}).length},h=HDR('Your patterns');
  if(d.n<3){root.innerHTML=h+'<div class="c"><h2>Not enough games yet</h2><div class="mut">I need at least 3 checked games with '+MINMV+' moves or more. You have '+d.n+'.</div><button class="b" id="pbk">Check more games</button></div>';hdrWire();$('#pbk').onclick=backToCC;return}
  var top=d.mt.filter(function(m){return m.k!=='plan'})[0]||d.mt[0],tp=top?many(top.k):0,g=d.G[at],nm=function(e){return esc(e.o)+' <span class="mut">as '+(e.me==='w'?'White':'Black')+'</span>'};
  var rk=d.op.filter(function(e){return e.n>=2&&e.o!=='Other opening'}).sort(function(a,b){return b.s-a.s||b.acc-a.acc});
  h+='<div class="c"><div class="sm mut">Work on this first</div><h2>'+esc(top?MT[top.k]:'No repeated mistake')+'</h2><div>'+(top?'It happened '+plu(top.n,'time')+' in '+plu(d.all,'game')+'. ':'')+(d.weak?'Your weakest phase is the '+PHN[d.weak.k].toLowerCase()+', at '+Math.round(d.weak.v)+'% accuracy.':'')+'</div>'+(tp?'<button class="b" data-mt="'+top.k+'">Practise with '+plu(tp,'puzzle')+'</button>':'')+'</div>'
   +'<div class="c pl"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">'+[[Math.round(d.acc)+'%','Accuracy'],[Math.round(d.win)+'%','Games won'],[d.bl.toFixed(1),'Blunders a game']].map(function(v){return '<div><b style="display:block;font-size:26px;font-weight:900;line-height:1.1">'+v[0]+'</b><span class="mut" style="font-size:14px">'+v[1]+'</span></div>'}).join('')+'</div></div>'
   +'<div class="c"><h2>Accuracy over time</h2>'+(d.diff!=null?'<div class="mut">'+(Math.abs(d.diff)<2?'About the same as before.':'Your newer games are '+Math.abs(Math.round(d.diff))+' points '+(d.diff>0?'better':'worse')+' than the older half.')+'</div>':'')+trend(d.G,R,at)
   +(g?'<button class="gr" data-g="'+esc(g.id)+'" style="border:0"><span class="gi"><b>'+Math.round(R[g.id].a)+'% against '+esc(g.opp)+'</b><span class="sm mut">'+{W:'Won',L:'Lost',D:'Draw'}[g.r]+', '+fdate(g.end)+'</span></span><b class="best">Review</b></button>':'<div class="sm mut">Oldest on the left. The line is the average of the last 5. Tap a dot to see the game.</div>')+'</div>'
   +'<div class="c"><h2>Phases of the game</h2>'+d.ph.filter(function(p){return p.v!=null}).map(function(p){return bar(PHN[p.k],p.v,100,Math.round(p.v)+'%',d.weak===p)}).join('')+'</div>'
   +(d.mt.length?'<div class="c"><h2>Mistakes you repeat</h2>'+d.mt.map(function(m){var z=many(m.k);return '<div>'+bar(MT[m.k]||m.k,m.n,d.mt[0].n,m.n,m===top)+(z?'<button class="b out sm" data-mt="'+m.k+'" style="border:0;font-weight:700;font-size:15px;min-height:44px">Practise '+plu(z,'puzzle')+'</button>':'')+'</div>'}).join('')+'</div>':'')
   +clockCard(d.tm)+'<div class="c"><h2>Openings</h2>'+(rk.length>1?'<div>Best so far: <b>'+nm(rk[0])+'</b>.<br>Needs work: <b>'+nm(rk[rk.length-1])+'</b>.</div>':'<div class="mut">Play an opening twice or more to compare it.</div>')+'<table style="width:100%;border-collapse:collapse;font-size:15px"><tr class="sm mut" style="text-align:right"><th style="text-align:left;font-weight:400">Opening</th><th style="font-weight:400;padding:0 8px">Games</th><th style="font-weight:400">Score</th></tr>'+d.op.slice(0,8).map(function(e){return '<tr style="border-top:1px solid #2a2f36"><td style="padding:10px 0;line-height:1.3">'+nm(e)+'</td><td style="text-align:right;padding:0 8px">'+e.n+'</td><td style="text-align:right;font-weight:700">'+Math.round(e.s)+'%</td></tr>'}).join('')+'</table><div class="sm mut">Score counts a win as 1 and a draw as half.</div></div>'
   +'<div class="c"><h2>White and Black</h2>'+d.col.filter(function(c){return c.n}).map(function(c){return bar(c.c==='w'?'White':'Black',c.w/c.n*100,100,c.w+' of '+c.n+' won')}).join('')+(d.end.length?'<h2 style="margin-top:8px">How you lose</h2>'+d.end.map(function(e){return bar(e.k,e.n,d.end[0].n,e.n)}).join(''):'')+'</div>'
   +'<div class="c pl sm mut" style="margin-bottom:16px">From '+plu(d.all,'checked game')+'.'+(d.skip?' '+plu(d.skip,'game')+' shorter than '+MINMV+' moves '+(d.skip===1?'is':'are')+' left out of the averages.':'')+' Small numbers can mislead, so check at least 20 games.</div>';
  root.innerHTML=h;hdrWire();root.scrollTop=y;
  root.querySelectorAll('[data-mt]').forEach(function(b){b.onclick=function(){goPuz(puzOf(L,R,'all').filter(function(p){return p.z.t===b.dataset.mt}))}});
  $('#tsv').onclick=function(e){var r=$('#tsv').getBoundingClientRect(),x=(e.clientX-r.left)/r.width*340,n=d.G.length;openPatterns(Math.max(0,Math.min(n-1,Math.round((x-38)/((340-46)/Math.max(1,n-1))))))};
  root.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var q=CC.games.find(function(x){return x.id===b.dataset.g});reviewCC(q,function(){gen++;openPatterns()})}})}
/* ---- Chess.com: import by username, pick games, filter, make puzzles ---- */
var CCB='https://api.chess.com/pub/player/',CC=null,MAXSCAN=50;
var TC=[['all','All'],['rapid','Rapid'],['blitz','Blitz'],['bullet','Bullet'],['daily','Daily']],RG=[['10','10'],['20','20'],['50','50'],['100','100'],['dates','Dates']],RS=[['all','All'],['W','Won'],['L','Lost'],['D','Drawn']],PK=[['all','All'],['mistake','Mistakes'],['miss','Missed wins'],['star','Best moves']];
function jget(u,now){var ac=window.AbortController?new AbortController():null,t=ac&&setTimeout(function(){ac.abort()},25000);return fetch(u,{signal:ac?ac.signal:undefined,cache:now?'no-cache':'default'}).then(function(r){clearTimeout(t);return r.json().catch(function(){return null}).then(function(j){return {s:r.status,j:j}})},function(){clearTimeout(t);return {s:0,j:null}})}
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}
/* straight from Chess.com's public API; if the browser is blocked or offline from it, through our server.  now: do not trust the browser's saved copy */
function ccGet(path,now){return jget(CCB+path,now).then(function(r){
  if(r.s===404||r.s===410)throw new Error('No Chess.com player with that username.');if(r.s>=200&&r.s<300&&r.j)return r.j;
  return (r.s===429?wait(1500):Promise.resolve()).then(function(){return jget(API+'/chesscom/'+path,now)}).then(function(q){if(q.j&&q.j.ok)return q.j;throw new Error(q.j&&q.j.error||'Could not reach Chess.com. Check your connection and try again.')})})}
var DRAWS=/^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
function tcText(t){t=String(t||'');var m;if(m=/^1\/(\d+)$/.exec(t)){var d=Math.round(m[1]/86400);return d+(d===1?' day':' days')+' a move'}if(m=/^(\d+)(?:\+(\d+))?$/.exec(t)){var a=+m[1],mn=a/60;return m[2]&&+m[2]?(mn>=1?mn:a+'s')+'+'+m[2]:mn>=1?mn+' min':a+' sec'}return ''}
function clsOf(g){if(g.time_class)return g.time_class;var t=String(g.time_control||'');if(t.indexOf('/')>=0)return 'daily';var p=t.split('+'),e=+p[0]+40*(+p[1]||0);return e<180?'bullet':e<600?'blitz':'rapid'}
function normGame(g,user){if((g.rules&&g.rules!=='chess')||!g.white||!g.black||!g.url)return null;
  var body=String(g.pgn||'').split(/\n\s*\n/).slice(1).join(' ').replace(/\{[^}]*\}/g,' ').replace(/\d+\.\.\./g,' ').replace(/\s+/g,' ').trim();if(!/[a-hO]/.test(body))return null;
  var me=String(g.white.username).toLowerCase()===user?'w':'b',A=me==='w'?g.white:g.black,O=me==='w'?g.black:g.white,ac=g.accuracies,op=/ECOUrl ".*?\/openings\/([^"]+)"/.exec(g.pgn||''),fen=/\[FEN "([^"]+)"\]/.exec(g.pgn||'');
  return {id:g.url,end:(g.end_time||0)*1000,tc:clsOf(g),t:tcText(g.time_control),rated:g.rated!==false,me:me,r:A.result==='win'?'W':DRAWS.test(A.result)?'D':'L',how:A.result==='win'?O.result:A.result,
    my:A.rating,opp:O.username||'?',or:O.rating,wn:g.white.username,bn:g.black.username,wr:g.white.rating,br:g.black.rating,ca:ac?{w:ac.white,b:ac.black}:null,body:body,fen:fen&&fen[1],ck:g.clk||clks(g.pgn),tcs:String(g.time_control||'')}}
function clks(p){return (String(p||'').match(/%clk [\d:.]+/g)||[]).map(function(x){var q=x.slice(5).split(':').map(Number);return q[0]*3600+q[1]*60+q[2]})}
/* how the clock was used: average seconds a move, share of fast moves, and how many of the bad moves were fast or in time trouble */
function timing(g,z){var m=/^(\d+)(?:\+(\d+))?$/.exec(g.tcs||''),c=g.ck||[];if(!m||c.length<16)return null;var base=+m[1],inc=+(m[2]||0),s={},v=[],i=g.me==='w'?0:1,p=base;for(;i<c.length;i+=2){var t=Math.max(0,p-c[i]+inc);s[i+1]=t;if(i>7)v.push(t);p=c[i]}
  if(v.length<4)return null;var avg=v.reduce(function(a,b){return a+b},0)/v.length,lim=Math.max(2,avg/2),B=z.filter(function(q){return q.k!=='star'&&s[q.n]!=null&&q.n>8});
  return {m:Math.round(avg*10)/10,q:v.filter(function(t){return t<=lim}).length,v:v.length,b:B.length,f:B.filter(function(q){return s[q.n]<=lim}).length,l:B.filter(function(q){return c[q.n-1]<base*.1}).length}}
function ccPgn(g){var q=function(v){return String(v==null?'':v).replace(/[\\"\r\n]/g,"'")},d=new Date(g.end).toISOString().slice(0,10).replace(/-/g,'.'),res=g.r==='D'?'1/2-1/2':(g.r==='W')===(g.me==='w')?'1-0':'0-1';
  return [['Event','Chess.com '+g.tc],['Site',g.id],['Date',d],['White',g.wn],['Black',g.bn],['Result',res],['WhiteElo',g.wr],['BlackElo',g.br]].concat(g.fen?[['SetUp','1'],['FEN',g.fen]]:[]).map(function(x){return '['+x[0]+' "'+q(x[1])+'"]'}).join('\n')+'\n\n'+g.body}
/* checked games stay on the phone: accuracy, labels and puzzles, newest 400 */
var RK='gb-ccrev4';
/* games checked with the first strict curve scored messy games too low: correct the saved numbers, no re-check needed */
try{localStorage.removeItem('gb-ccrev');var o3=localStorage.getItem('gb-ccrev3');if(o3&&!localStorage.getItem(RK)){var K3=33,A3=2.47*Math.pow(K3,.866),ease=function(a){if(a==null||100-a<=A3)return a;var l=Math.pow((100-a)/2.47,1/.866);return Math.round((100-A3-(l-K3)*(100-A3)/(100-K3))*10)/10},Q=JSON.parse(o3);
  Object.keys(Q).forEach(function(k){Q[k].a=ease(Q[k].a);Object.keys(Q[k].ph||{}).forEach(function(p){Q[k].ph[p]=Math.round(ease(Q[k].ph[p]))})});localStorage.setItem(RK,JSON.stringify(Q))}localStorage.removeItem('gb-ccrev3')}catch(e){}
function revs(){try{return JSON.parse(LS(RK)||'{}')}catch(e){return {}}}
/* games checked before the ratings improved still count, but are offered for a new check */
var RV=5;function fresh(r){return !!r&&(r.v||0)>=RV}
function saveRev(g,a){var R=revs(),s=g.me==='w'?a.white:a.black,c={};Object.keys(s.counts).forEach(function(k){if(s.counts[k])c[k]=s.counts[k]});
  R[g.id]={at:Date.now(),v:a.v,u:CC?CC.user:null,g:meta(g),a:s.accuracy,c:c,n:s.moves,ph:s.phases||{},t:s.motifs||{},o:String(a.opening||'').replace(/^[A-E]\d\d /,'').split(/[:,]/)[0]||null,z:(a.puzzles||[]).filter(function(p){return p.color===g.me}).map(function(p){return {k:p.k,c:p.cls,f:p.f,u:p.u,s:p.s,p:p.p,n:p.ply,m:p.mate,t:p.t}})};R[g.id].w=timing(g,R[g.id].z);
  var ks=Object.keys(R).sort(function(x,y){return R[y].at-R[x].at}).slice(0,400),o={};ks.forEach(function(k){o[k]=R[k]});
  try{localStorage.setItem(RK,JSON.stringify(o));if(window.gbDirty)gbDirty()}catch(e){ks.slice(100).forEach(function(k){delete o[k]});LS(RK,JSON.stringify(o))}return o[g.id]}
function meta(g){return {o:g.opp,r:g.r,me:g.me,e:g.end}}
/* whose games feed the daily plan: the first username used here, until the player picks another */
function mine0(){return LS('gb-ccme')||''}
function tagRevs(){var R=revs(),ch=false;CC.games.forEach(function(g){var r=R[g.id];if(r&&!r.g){r.g=meta(g);r.u=CC.user;ch=true}if(r&&r.w===undefined){r.w=timing(g,r.z);ch=true}});if(ch)LS(RK,JSON.stringify(R))}
/* what the daily plan needs from the newest 60 checked games: repeated mistakes with unsolved puzzles, weak phase, weaker colour */
function planInfo(){var R=revs(),me=mine0(),sv={};try{sv=JSON.parse(LS('gb-solved')||'{}')}catch(e){}
  var L=Object.keys(R).map(function(k){return R[k]}).filter(function(r){return !r.u||!me||r.u===me}),at=L.reduce(function(m,r){return Math.max(m,r.at)},0);
  L.sort(function(a,b){return ((b.g&&b.g.e)||b.at)-((a.g&&a.g.e)||a.at)});L=L.slice(0,60);
  var T={},Z={},ph={},seen={},sd={w:[0,0],b:[0,0]};L.forEach(function(r){Object.keys(r.t||{}).forEach(function(k){T[k]=(T[k]||0)+r.t[k]});
    r.z.forEach(function(z){if(z.k==='star'||!z.t||sv[z.f]||seen[z.f])return;seen[z.f]=1;(Z[z.t]=Z[z.t]||[]).push(puzItem(z,{opp:r.g?r.g.o:'your opponent'}))});
    if(r.n>=MINMV){Object.keys(r.ph||{}).forEach(function(k){(ph[k]=ph[k]||[]).push(r.ph[k])});if(r.g){sd[r.g.me][1]++;if(r.g.r==='W')sd[r.g.me][0]++}}});
  var w=Object.keys(ph).filter(function(k){return ph[k].length>=3}).map(function(k){return {k:k,v:ph[k].reduce(function(a,b){return a+b},0)/ph[k].length}}).sort(function(a,b){return a.v-b.v}),
   sw=sd.w[1]>=4&&sd.b[1]>=4?sd.w[0]/sd.w[1]-sd.b[0]/sd.b[1]:0;
  return {n:L.length,age:at?(Date.now()-at)/864e5:99,types:Object.keys(T).map(function(k){return {k:k,n:T[k],z:Z[k]||[]}}).sort(function(a,b){return b.n-a.n}),weak:w.length>1?w[0].k:null,side:sw<=-.25?'w':sw>=.25?'b':null}}
function dayStr(t){var d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fdate(t){try{return new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:new Date(t).getFullYear()===new Date().getFullYear()?undefined:'numeric'})}catch(e){return dayStr(t)}}
function openImport(u){var my=++gen;root.hidden=false;A=null;backFn=null;var saved=u||LS('gb-ccuser')||'';
  if(CC&&(!u||CC.user===u.toLowerCase())){drawCC();return autoRefresh()}if(saved)return loadUser(saved);askUser('',my)}
function askUser(msg){root.innerHTML=HDR('Chess.com games')+'<div class="c"><h2>Whose games?</h2><div class="mut">Type a Chess.com username. No password needed, their finished games are public.</div><input id="cu" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="25" aria-label="Chess.com username" placeholder="Username" value="'+esc(LS('gb-ccuser')||'')+'"><button class="b" id="cg">Get the games</button>'+(msg?'<div role="alert" style="color:#ffb4b4">'+esc(msg)+'</div>':'')+'</div>';hdrWire();
  var f=function(){var v=($('#cu').value||'').trim().replace(/^@/,'').replace(/^.*\/member\//i,'').replace(/[\/?#].*$/,'');if(!/^[A-Za-z0-9_-]{2,25}$/.test(v))return askUser('A username has only letters, numbers, - and _.');loadUser(v)};$('#cg').onclick=f;$('#cu').onkeydown=function(e){if(e.key==='Enter')f()}}
function loadUser(v){var my=++gen,u=v.toLowerCase();root.innerHTML=HDR('Chess.com games')+'<div class="c"><div class="spin"></div><div style="text-align:center;font-weight:700">Getting '+esc(v)+'’s games…</div></div>';hdrWire();
  ccGet(u+'/games/archives',true).then(function(a){if(my!==gen)return;LS('gb-ccuser',v);if(!mine0())LS('gb-ccme',u);
    CC={user:u,name:v,arch:months(a),at:0,games:[],odd:0,stats:null,tc:'all',res:'all',rg:'20',from:dayStr(Date.now()-30*864e5),to:dayStr(Date.now()),pk:'all',show:20,busy:false,scan:null,err:'',y:0,chk:Date.now(),ref:false,msg:''};
    ccGet(u+'/stats',true).then(function(s){if(CC&&CC.user===u){CC.stats=s;if(onCC())drawCC()}}).catch(function(){});fill();drawCC()},function(e){if(my===gen)askUser(e.message)})}
function months(a){return (a.archives||[]).map(function(x){var m=/(\d{4})\/(\d{2})$/.exec(x);return m?m[1]+'/'+m[2]:null}).filter(Boolean).reverse()}
/* look for games played since the last look: the newest month we had (it may have grown) and every month after it.
   Nothing changes until all of it has arrived, so a lost connection keeps the list as it was. */
function refreshCC(){var C=CC;if(!C||C.ref||C.busy||C.scan)return;C.ref=true;C.msg='';if(onCC())drawCC();var t0=Date.now(),got=[],arch;
  ccGet(C.user+'/stats',true).then(function(s){C.stats=s}).catch(function(){});
  ccGet(C.user+'/games/archives',true).then(function(a){arch=months(a);var k=C.at?arch.indexOf(C.arch[0]):-1,L=k>=0?arch.slice(0,k+1):C.at?[C.arch[0]]:[];
    return L.reduce(function(p,m){return p.then(function(){return ccGet(C.user+'/games/'+m,true)}).then(function(j){got=got.concat(j.games||[])})},Promise.resolve()).then(function(){return k})
  }).then(function(k){var at={},add=[];C.games.forEach(function(g,i){at[g.id]=i});
    if(k>=0){C.arch=arch;C.at+=k}else if(!C.at)C.arch=arch;
    got.forEach(function(g){var x=normGame(g,C.user);if(!x)return;if(at[x.id]!=null)C.games[at[x.id]]=x;else{at[x.id]=C.games.push(x)-1;add.push(x)}});
    C.games.sort(function(a,b){return b.end-a.end});if(C.to===dayStr(C.chk))C.to=dayStr(t0);C.chk=t0;C.ref=false;if(CC!==C)return;
    var hid=add.filter(function(g){return !inFilter(g)}).length;C.msg=add.length?plu(add.length,'new game')+(hid?hid===add.length?', hidden by your filters':', '+hid+' hidden by your filters':''):'No new games';
    tagRevs();fill();if(onCC())drawCC()
  }).catch(function(e){C.ref=false;C.msg='!'+e.message;if(CC===C&&onCC())drawCC()})}
/* coming back to this screen, or to the app, after a while looks by itself */
function autoRefresh(){if(CC&&Date.now()-CC.chk>120000)refreshCC()}
document.addEventListener('visibilitychange',function(){if(!document.hidden&&onCC())autoRefresh()});
function chkLine(){var d=new Date(CC.chk),m=CC.msg,bad=m.charAt(0)==='!',at=(dayStr(d)===dayStr(Date.now())?'':fdate(d)+', ')+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  return '<div class="row" style="flex-wrap:nowrap"><span class="sm'+(bad?'':' mut')+'" role="status" style="flex:1;min-width:0'+(bad?';color:#ffb4b4':'')+'">'+(CC.ref?'Looking for new games…':bad?esc(m.slice(1)):(m?'<b style="color:#e6e8eb">'+m+'</b><br>':'')+'Last checked '+at)+'</span><button class="b ton sm" id="cr" style="flex:none"'+(CC.ref||CC.busy||CC.scan?' disabled':'')+'>Refresh</button></div>'}
function onCC(){return !root.hidden&&!!$('#ccp')}
function inFilter(g){return (CC.tc==='all'||g.tc===CC.tc)&&(CC.res==='all'||g.r===CC.res)}
function dayT(s,end){var p=String(s).split('-');if(p.length!==3)return NaN;return new Date(+p[0],p[1]-1,+p[2],end?23:0,end?59:0,end?59:0,end?999:0).getTime()}
/* the games the current filters and range point at, newest first */
function picked(){var L=CC.games.filter(inFilter);if(CC.rg==='dates'){var a=dayT(CC.from),b=dayT(CC.to,1);return L.filter(function(g){return g.end>=a&&g.end<=b})}return L.slice(0,+CC.rg)}
function needMore(){if(CC.at>=CC.arch.length)return false;if(CC.rg==='dates'){var a=dayT(CC.from),m=CC.arch[CC.at].split('/');if(isNaN(a))return false;return new Date(+m[0],+m[1],1).getTime()+864e5>=a}return CC.games.filter(inFilter).length<+CC.rg}
/* fetch months newest first, one at a time, until the range is full (24 months at most per go) */
function fill(){var C=CC;if(C.busy)return;C.err='';C.paused=false;var n=0;C.busy=true;
  (function step(){if(CC!==C){return}if(!needMore()){C.busy=false;if(onCC())drawCC();return}if(n++>=24){C.busy=false;C.paused=true;if(onCC())drawCC();return}
    ccGet(C.user+'/games/'+C.arch[C.at],!C.at).then(function(j){if(CC!==C)return;C.at++;(j.games||[]).forEach(function(g){var x=normGame(g,C.user);if(x)C.games.push(x);else C.odd++});C.games.sort(function(a,b){return b.end-a.end});tagRevs();if(onCC())drawCC();step()},function(e){C.busy=false;C.err=e.message;if(CC===C&&onCC())drawCC()})})()}
function tabs(id,L,cur){return '<div class="tabs" role="group" id="'+id+'">'+L.map(function(x){return '<button data-v="'+x[0]+'" aria-pressed="'+(x[0]===cur)+'" class="'+(x[0]===cur?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'}
function puzOf(L,R,k){var seen={},o=[];L.forEach(function(g){var r=R[g.id];if(r)r.z.forEach(function(z){if((k==='all'||z.k===k)&&!seen[z.f]){seen[z.f]=1;o.push({g:g,z:z})}})});return o}
function plu(n,w){return n+' '+w+(n===1?'':'s')}
function puzCard(L,R){var done=L.filter(function(g){return R[g.id]}).length,left=L.filter(function(g){return !fresh(R[g.id])}).length,old=left-(L.length-done),P=puzOf(L,R,CC.pk),all=puzOf(L,R,'all').length,sv={};try{sv=JSON.parse(LS('gb-solved')||'{}')}catch(e){}
  var open=P.filter(function(p){return !sv[p.z.f]}).length,s=CC.scan,h='<div class="c" id="pzc"><h2>Puzzles from '+(L.length===1?'this game':'these '+L.length+' games')+'</h2>';
  if(s)return h+'<div>Stockfish is checking game '+Math.min(s.i+1,s.n)+' of '+s.n+'. '+plu(all,'puzzle')+' so far.</div><div style="height:6px;border-radius:3px;background:#4a515a;overflow:hidden"><i style="display:block;height:100%;background:var(--l,#dfe5ea);width:'+Math.round(s.i/s.n*100)+'%"></i></div><button class="b ton" id="ps">Stop</button></div>';
  if(!L.length)return '';
  if(done)h+=tabs('pk',PK,CC.pk)+'<div class="mut">'+(P.length?plu(P.length,'puzzle')+(open<P.length?', '+open+' not solved yet':'')+'. ':'No puzzles of this kind yet. ')+done+' of '+L.length+' games checked.</div>'+(P.length?'<button class="b" id="pp">'+(open?'Solve '+plu(open,'puzzle'):'Solve them again')+'</button>':'');
  else h+='<div class="mut">Stockfish finds the moves you missed and the wins you let go, and turns each one into a puzzle.</div>';
  if(old)h+='<div class="sm mut">Every game is now checked deeper. Check your games again to update them.</div>';
  if(left)h+='<button class="b'+(P.length?' ton':'')+'" id="pc">'+(done?(old===left?'Check '+plu(Math.min(left,MAXSCAN),'game')+' again':'Check '+plu(Math.min(left,MAXSCAN),old?'game':'more game')):'Make puzzles')+'</button>'+(left>MAXSCAN?'<div class="sm mut">'+MAXSCAN+' games at a time.</div>':'');
  if(done>=3)h+='<button class="b ton" id="pt">See your patterns</button>';
  if(CC.note)h+='<div class="sm" role="status" style="color:#ffb4b4">'+esc(CC.note)+'</div>';return h+'</div>'}
function gameRow(g,R){var r=R[g.id],my=r?r.a:g.ca?g.ca[g.me]:null,c=r?r.c:{},m='';[['brilliant','!!'],['great','!'],['miss','✕'],['blunder','??']].forEach(function(x){if(c[x[0]])m+=' <span class="'+x[0]+'">'+x[1]+c[x[0]]+'</span>'});
  return '<button class="gr" data-g="'+esc(g.id)+'"><span class="rz '+g.r+'">'+{W:'Won',L:'Lost',D:'Draw'}[g.r]+'</span><span class="gi"><b>'+esc(g.opp)+' <span class="mut">'+(g.or||'')+'</span></b><span class="sm mut">'+{rapid:'Rapid',blitz:'Blitz',bullet:'Bullet',daily:'Daily'}[g.tc]+(g.t?' '+esc(g.t):'')+', '+(g.me==='w'?'White':'Black')+', '+fdate(g.end)+'</span></span><span class="ga">'+(my!=null?'<b>'+Math.round(my)+'%</b>':'')+'<span class="sm">'+m+'</span></span></button>'}
function drawCC(){var y=root.scrollTop,L=picked(),R=revs(),s=CC.stats,rt=s?[['Rapid','chess_rapid'],['Blitz','chess_blitz'],['Bullet','chess_bullet'],['Daily','chess_daily']].map(function(x){var v=s[x[1]]&&s[x[1]].last;return v?x[0]+' '+v.rating:''}).filter(Boolean).join(', '):'';
  backFn=null;
  root.innerHTML=HDR('Chess.com games')+'<div class="c pl" id="ccp"><div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><div style="font-size:22px;font-weight:700;overflow:hidden;text-overflow:ellipsis">'+esc(CC.name)+'</div><div class="mut sm">'+(rt||'&nbsp;')+'</div></div><button class="b ton sm" id="cx">Change</button></div>'+chkLine()
   +(mine0()&&mine0()!==CC.user?'<div class="row" style="flex-wrap:nowrap"><span class="mut sm" style="flex:1">Your daily plan uses the games of '+esc(mine0())+'.</span><button class="b ton sm" id="cm">This is me</button></div>':'')
   +tabs('ft',TC,CC.tc)+tabs('fr',RS,CC.res)+'<div class="sm mut" style="margin-bottom:-6px">How many games, newest first</div>'+tabs('fg',RG,CC.rg)
   +(CC.rg==='dates'?'<div class="g2"><label class="sm mut">From<input type="date" id="d1" value="'+esc(CC.from)+'" max="'+dayStr(Date.now())+'"></label><label class="sm mut">To<input type="date" id="d2" value="'+esc(CC.to)+'" max="'+dayStr(Date.now())+'"></label></div>':'')+'</div>'
   +puzCard(L,R)
   +'<div class="c pl" style="gap:0;margin-bottom:16px"><div class="row" style="justify-content:space-between"><b>'+(L.length?'Tap a game to see every move':CC.busy?'':'No games match')+'</b></div>'+L.slice(0,CC.show).map(function(g){return gameRow(g,R)}).join('')
   +(CC.busy?'<div class="spin"></div><div class="sm mut" style="text-align:center">Getting '+esc(CC.arch[CC.at]||'')+'…</div>':'')+(CC.err?'<div role="alert" style="color:#ffb4b4;padding:8px 0">'+esc(CC.err)+'</div><button class="b ton" id="rf">Try again</button>':'')
   +(L.length>CC.show?'<button class="b ton" id="sm">Show more</button>':'')+(!CC.busy&&CC.paused&&CC.at<CC.arch.length?'<button class="b ton" id="ol">Look further back</button>':'')
   +(!CC.busy&&!L.length&&!CC.err&&!CC.paused?'<div class="mut">Try another time control, result or range.</div>':'')+'</div>';
  hdrWire();root.scrollTop=y;
  var pick=function(id,f){var e=$('#'+id);if(e)e.onclick=function(v){var b=v.target.closest('[data-v]');if(!b)return;f(b.dataset.v);CC.note='';fill();drawCC()}};
  if(!CC.scan){pick('ft',function(v){CC.tc=v;CC.show=20});pick('fr',function(v){CC.res=v;CC.show=20});pick('fg',function(v){CC.rg=v;CC.show=20})}else root.querySelectorAll('#ft button,#fr button,#fg button,#d1,#d2').forEach(function(b){b.disabled=true});
  pick('pk',function(v){CC.pk=v});['d1','d2'].forEach(function(id){var e=$('#'+id);if(e)e.onchange=function(){if(!e.value)return;CC[id==='d1'?'from':'to']=e.value;if(CC.from>CC.to){if(id==='d1')CC.to=CC.from;else CC.from=CC.to}fill();drawCC()}});
  $('#cx').onclick=function(){if(CC.scan)CC.scan.stop=true;CC=null;gen++;askUser('')};
  var on=function(id,f){var e=$('#'+id);if(e)e.onclick=f};
  on('cm',function(){LS('gb-ccme',CC.user);LS('gb-dplan','null');toast('Your plan now uses these games');drawCC()});on('cr',refreshCC);on('rf',fill);on('ol',fill);on('sm',function(){CC.show+=30;drawCC()});on('pc',scan);on('ps',function(){CC.scan.stop=true;CC.scan=null;drawCC()});on('pp',playPuz);on('pt',function(){CC.y=root.scrollTop;openPatterns();root.scrollTop=0});
  root.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var g=CC.games.find(function(x){return x.id===b.dataset.g});CC.y=root.scrollTop;reviewCC(g)}})}
function backToCC(){gen++;A=null;if(!CC)return openImport();drawCC();root.scrollTop=CC.y||0}
function reviewCC(g,back){run({pgn:ccPgn(g),title:'vs '+g.opp,me:g.me,cc:g,back:back||backToCC})}
/* analyse the picked games one after another; every finished game is saved, so stopping or losing the network loses nothing */
function scan(){var C=CC,R=revs(),L=picked().filter(function(g){return !fresh(R[g.id])}).slice(0,MAXSCAN),s=C.scan={i:0,n:L.length,stop:false},busy=0,skipped=0;C.note='';drawCC();
  (function next(){if(CC!==C||s.stop)return;if(s.i>=L.length){C.scan=null;C.note=skipped?plu(skipped,'game')+' could not be checked.':'';if(onCC())drawCC();return}
    var g=L[s.i];post('/analyze',{pgn:ccPgn(g)},150000).then(function(j){
      if(j.ok){busy=0;saveRev(g,j);if(CC!==C||s.stop)return;s.i++;if(onCC())drawCC();return next()}
      if(CC!==C||s.stop)return;
      if(/busy/i.test(j.error||'')&&busy++<8)return wait(4000).then(next);
      if(/Network|this hour|busy/i.test(j.error||'')){C.scan=null;C.note='Stopped after '+plu(s.i,'game')+'. '+j.error+'. What was found is saved.';if(onCC())drawCC();return}
      skipped++;s.i++;if(onCC())drawCC();next()})})()}
function puzItem(p,g,back){var no=Math.floor((p.n-1)/2)+1,q=p.k==='star'?'You found a '+p.c+' move here against '+g.opp+'. Find it again.':p.k==='miss'?g.opp+' slipped and gave you a chance. You played '+p.p+' and let it go. What was better?':'You played '+p.p+' here against '+g.opp+'. Find a better move.';
  return {f:p.f,t:'Move '+no+' against '+g.opp,q:q,h:p.m?(p.m===1?'There is checkmate in one.':'There is a forced checkmate.'):/x/.test(p.s||'')?'Something can be taken.':/\+/.test(p.s||'')?'Start with a check.':'Look for the move that makes a threat.',m:'plan'}}
function playPuz(){
  goPuz(puzOf(picked(),revs(),CC.pk))}
function goPuz(P){if(!window.gambitPuzzles)return toast('Open Gambit to solve puzzles');var sv={};try{sv=JSON.parse(LS('gb-solved')||'{}')}catch(e){}
  var O=P.filter(function(p){return !sv[p.z.f]});if(!O.length)O=P;if(CC.scan)CC.scan.stop=true,CC.scan=null;closeAll();window.gambitPuzzles(O.map(function(p){return puzItem(p.z,p.g)}),0)}
var mineAt=0,mineV=null;function mine(){if(mineV&&Date.now()-mineAt<60000)return Promise.resolve(mineV);return post('/me',{auth:auth()},10000).then(function(m){if(m.ok){mineV=m;mineAt=Date.now();meData=m}return m})}
window.GGA={deep:function(){return !!backFn||!!(A&&A.tour)},plan:planInfo,mine:mine,auth:auth,openImport:openImport,openLeaderboard:openLeaderboard,openAnalyze:openAnalyze,makePgn:makePgn,recordLocal:recordLocal,copy:copy,closeAll:closeAll,home:goHome,setHandle:function(h){LS('gb-handle',String(h||'').slice(0,20))}};
if(window.gambitPlanReady)window.gambitPlanReady();
})();
