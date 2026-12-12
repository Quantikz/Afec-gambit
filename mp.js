/* Afec Gambit multiplayer client (loaded after the main app script). Needs: chess.js (Chess), PC (piece images).
   GMP.open()          lobby: create a room, copy the invite link, or join a code
   GMP.openRoom(id,sk) join / rejoin a room (invite links are  /?room=<id>; Traders City adds &sk=<seat key>&embed=tc)  */
(function(){'use strict';
var P=new URLSearchParams(location.search),EMBED=P.get('embed')==='tc',HOST=location.host,API='/mp/api',WSU=(location.protocol==='https:'?'wss://':'ws://')+HOST+'/mp/ws';
var css='#gmp{position:fixed;inset:0;z-index:200;background:#0f1114;color:#e6e8eb;display:flex;flex-direction:column;overflow-y:auto;font:15px/1.4 Roboto,system-ui,sans-serif;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);padding-top:max(env(safe-area-inset-top,0px),var(--tg-safe-top,0px),var(--tg-js-top,0px),var(--tg-content-safe-top,0px))}#gmp textarea{background:#0f1114;border:1px solid #3a4048;border-radius:14px;color:#e6e8eb;padding:10px 12px;width:100%;box-sizing:border-box;font:12.5px/1.5 ui-monospace,Menlo,monospace}#gmp .ea{flex-direction:column;align-items:stretch}#gmp .ea .mb{width:100%}#gmp .rk{font-weight:700;color:#a6f2d9}#gmp[hidden]{display:none}'
+'#gmp .mh{display:flex;align-items:center;gap:8px;padding:8px 10px;min-height:56px}#gmp .mh h1{flex:1;margin:0;font-size:18px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
+'#gmp .mb{border:0;border-radius:22px;min-height:44px;padding:0 18px;background:#66d9b8;color:#00382b;font-weight:700;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}'
+'#gmp .mb.ton{background:#2b3a35;color:#a6f2d9}#gmp .mb.out{background:transparent;border:1px solid #3a4048;color:#e6e8eb}#gmp .mb.red{background:#5a2a2a;color:#ffb4b4}#gmp .mb.sm{min-height:38px;padding:0 14px;font-size:14px}#gmp .mb[disabled]{opacity:.45}'
+'#gmp .mc{background:#1a1d21;border-radius:20px;padding:16px;margin:6px 14px;display:flex;flex-direction:column;gap:12px}#gmp .mc h2{margin:0;font-size:17px}#gmp .mut{color:#a3aab3}#gmp .sm{font-size:13px}'
+'#gmp .seg{display:flex;gap:6px;flex-wrap:wrap}#gmp .seg button{flex:1;min-height:42px;border-radius:21px;border:1px solid #3a4048;background:transparent;color:#e6e8eb;font-weight:600;cursor:pointer;padding:0 10px}#gmp .seg button.on{background:#66d9b8;border-color:#66d9b8;color:#00382b}'
+'#gmp .inv{display:flex;gap:8px;align-items:center;background:#0f1114;border:1px solid #2a2f36;border-radius:14px;padding:8px 10px}#gmp .inv code{flex:1;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a6f2d9}'
+'#gmp input{background:#0f1114;border:1px solid #3a4048;border-radius:14px;color:#e6e8eb;min-height:44px;padding:0 12px;width:100%}'
+'#gmp .pl{display:flex;align-items:center;gap:10px;padding:4px 14px}#gmp .pl .nm{flex:1;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#gmp .pl .nm small{color:#a3aab3;font-weight:500;margin-left:6px}'
+'#gmp .dot{width:9px;height:9px;border-radius:5px;background:#555;display:inline-block;margin-right:6px}#gmp .dot.on{background:#66d9b8}'
+'#gmp .ck{font:700 20px/1 ui-monospace,Menlo,monospace;background:#23272c;border-radius:10px;padding:8px 10px;min-width:74px;text-align:center}#gmp .ck.run{background:#2b3a35;color:#a6f2d9}#gmp .ck.low{background:#5a2a2a;color:#ffb4b4}'
+'#gmp .bd{position:relative;width:min(100vw,62vh,520px);aspect-ratio:1;margin:6px auto;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);border-radius:10px;overflow:hidden;touch-action:manipulation;user-select:none}'
+'#gmp .sq{position:relative;display:grid;place-items:center}#gmp .sq.l{background:#c7d0da}#gmp .sq.d{background:#6f8299}#gmp .sq img{width:92%;height:92%;pointer-events:none}'
+'#gmp .sq.lm::before{content:"";position:absolute;inset:0;background:rgba(255,214,10,.38)}#gmp .sq.sel::before{content:"";position:absolute;inset:0;background:rgba(102,217,184,.55)}#gmp .sq.ck2::before{content:"";position:absolute;inset:0;background:radial-gradient(circle,rgba(255,60,60,.8),rgba(255,60,60,0) 70%)}'
+'#gmp .sq.dst::after{content:"";position:absolute;width:28%;height:28%;border-radius:50%;background:rgba(15,17,20,.38)}#gmp .sq.dst.cap::after{width:92%;height:92%;background:transparent;border:5px solid rgba(15,17,20,.38)}'
+'#gmp .co{position:absolute;font-size:10px;font-weight:700;opacity:.7;color:#223}#gmp .co.r{left:3px;top:2px}#gmp .co.f{right:3px;bottom:2px}'
+'#gmp .acts{display:flex;gap:8px;flex-wrap:wrap;padding:6px 14px;justify-content:center}#gmp .mv{padding:4px 14px;font-size:13px;color:#a3aab3;max-height:52px;overflow:auto}'
+'#gmp .ban{margin:6px 14px;padding:12px 14px;border-radius:16px;background:#23272c;font-weight:600;text-align:center}#gmp .ban.win{background:#1f4a3b;color:#a6f2d9}#gmp .ban.loss{background:#4a2323;color:#ffb4b4}'
+'#gmp .pro{position:absolute;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;gap:8px;z-index:5}#gmp .pro button{width:20%;aspect-ratio:1;border-radius:12px;border:0;background:#e6e8eb;display:grid;place-items:center;cursor:pointer}#gmp .pro img{width:90%}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var root=document.createElement('div');root.id='gmp';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-label','Multiplayer');document.body.appendChild(root);
var ws=null,S=null,room=null,myKey=null,recv=0,tick=null,sel=null,legal=[],promo=null,pend=null,retry=0,closed=false,wd=null,gotState=false,connIssue='',fails=0,pickSide='r',pickTc='none',pickRank='1',showPgn=false,errMsg='',joinErr='';
var PS=function(id){try{if(typeof PC!=='undefined'&&PC&&PC[id])return PC[id]}catch(e){}return 'assets/pieces/'+id+'.svg'};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var $=function(s){return root.querySelector(s)};
function myName(){try{return (typeof SET!=='undefined'&&SET.name)||'Guest'}catch(e){return 'Guest'}}
function parentMsg(o){if(EMBED&&window.parent!==window)try{window.parent.postMessage(Object.assign({gambit:true},o),'*')}catch(e){}}
function keyGet(r){try{return localStorage.getItem('gmp.k.'+r)}catch(e){return null}}function keySet(r,k){try{localStorage.setItem('gmp.k.'+r,k)}catch(e){}}
function linkFor(r){return location.origin+'/?room='+r}
function show(){root.hidden=false}
function HDR(t,x){return '<div class="mh"><button class="mb ton sm" id="mx" aria-label="Home">'+(EMBED?'‹ Back to city':'⌂ Home')+'</button><h1>'+t+'</h1>'+(x||'')+'</div>'}
var HOMELBL=function(){return EMBED?'‹ Back to city':'⌂ Home'};
function leave(){closed=true;if(ws)try{ws.close()}catch(e){}ws=null;S=null;room=null;clearInterval(tick);sel=null;
  if(EMBED&&window.parent!==window){parentMsg({event:'close'});return}
  root.hidden=true;try{var u=new URL(location.href);u.searchParams.delete('room');u.searchParams.delete('sk');history.replaceState(null,'',u.pathname+(u.search||''))}catch(e){}}
function goHome(){leave();if(EMBED)return;try{if(window.GGA&&GGA.closeAll)GGA.closeAll()}catch(e){}if(typeof window.gambitHome==='function')window.gambitHome();else location.replace('/')}
function homeClick(e){var b=e.currentTarget;if(S&&S.status==='active'&&S.moves&&S.moves.length>=2&&S.you!=='s'&&!b._c){b._c=1;b.textContent='Tap again to leave game';setTimeout(function(){b._c=0;if(b.isConnected)b.textContent=HOMELBL()},2500);return}goHome()}
/* ---------- lobby ---------- */
function lobby(){show();var seg=function(id,items,cur){return '<div class="seg" id="'+id+'">'+items.map(function(x){return '<button data-v="'+x[0]+'" class="'+(x[0]===cur?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'};
  root.innerHTML=HDR('Play a friend')
  +'<div class="mc"><h2>New game</h2><div class="sm mut">Play as</div>'+seg('ps',[['w','White'],['r','Random'],['b','Black']],pickSide)
  +'<div class="sm mut">Time control</div>'+seg('pt',[['none','Unlimited'],['5+0','5+0'],['10+5','10+5'],['3+2','3+2']],pickTc)
  +'<div class="sm mut">Game type</div>'+seg('pr',[['1','Ranked (Elo)'],['0','Casual']],pickRank)+'<button class="mb" id="mc">Create room &amp; invite link</button><div class="sm" style="color:#ffb4b4" id="me">'+esc(errMsg)+'</div></div>'
  +'<div class="mc"><h2>Have an invite?</h2><input id="mj" placeholder="Paste invite link or room code" autocomplete="off"><button class="mb ton" id="mjb">Join game</button><div class="sm" style="color:#ffb4b4">'+esc(joinErr)+'</div></div>'
  +'<div class="mc"><div class="acts" style="padding:0"><button class="mb ton" id="mlb">Rankings</button><button class="mb ton" id="man">Analyze a game</button></div><div class="sm mut">Live moves, clocks, resign, draw and rematch. Ranked games change your Elo (start 500); sign-in is automatic inside Telegram.</div></div>';
  $('#mx').onclick=goHome;var lb0=$('#mlb');if(lb0)lb0.onclick=function(){window.GGA&&GGA.openLeaderboard()};lb0=$('#man');if(lb0)lb0.onclick=function(){window.GGA&&GGA.openAnalyze({})};
  $('#pr').onclick=function(e){var b=e.target.closest('button');if(b){pickRank=b.dataset.v;lobby()}};
  $('#ps').onclick=function(e){var b=e.target.closest('button');if(b){pickSide=b.dataset.v;lobby()}};$('#pt').onclick=function(e){var b=e.target.closest('button');if(b){pickTc=b.dataset.v;lobby()}};
  $('#mc').onclick=create;$('#mjb').onclick=function(){var v=$('#mj').value.trim(),m=/room=([a-z0-9]{8})/i.exec(v)||/^([a-z0-9]{8})$/i.exec(v);if(!m){joinErr='That does not look like an invite link.';return lobby()}joinErr='';openRoom(m[1].toLowerCase())}}
function create(){var b=$('#mc');b.disabled=true;errMsg='';
  fetch(API+'/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({side:pickSide==='r'?undefined:pickSide,tc:pickTc,ranked:pickRank==='1',name:myName()})})
   .then(function(r){return r.json()}).then(function(j){if(!j.ok){errMsg=j.error||'Could not create the room';return lobby()}keySet(j.room,j.key);openRoom(j.room,j.key)})
   .catch(function(){errMsg='Network error, try again';lobby()})}
/* ---------- connection ---------- */
function openRoom(id,sk){show();closed=false;room=id;myKey=sk||keyGet(id);S=null;sel=null;retry=0;connect();draw()}
function armWatch(){clearTimeout(wd);wd=setTimeout(function(){if(S||closed)return;connIssue=(ws&&ws.readyState===1)?'The game server did not answer.':'Could not reach the game server.';fails++;draw()},8000)}
function connect(){if(closed||!room)return;armWatch();try{ws&&ws.close()}catch(e){}
  ws=new WebSocket(WSU);var me=ws;
  me.onopen=function(){retry=0;me.send(JSON.stringify({t:'hello',room:room,sk:myKey||undefined,name:myName(),auth:(window.GGA&&GGA.auth)?GGA.auth():undefined}))};
  me.onmessage=function(ev){var m;try{m=JSON.parse(ev.data)}catch(e){return}
    if(m.t==='seat'){myKey=m.key;keySet(room,m.key)}
    else if(m.t==='state'){gotState=true;clearTimeout(wd);S=m;recv=Date.now();pend=null;if(sel&&(S.turn!==S.you||S.status!=='active')){sel=null;legal=[]}parentMsg({event:'state',status:S.status,result:S.result,you:S.you,room:S.room});draw()}
    else if(m.t==='err'){errMsg=m.error;if(m.fatal){closed=true;S={fatal:m.error}}else{var el=$('#mer');if(el){el.textContent=m.error;setTimeout(function(){if(el.textContent===m.error)el.textContent=''},2500)}}draw()}};
  me.onerror=function(){};
  me.onclose=function(){if(closed||ws!==me)return;fails++;if(!S){connIssue='Connection lost. Retrying…';draw()}var el=$('#mst');if(el)el.textContent='Reconnecting…';setTimeout(connect,Math.min(5000,500*Math.pow(2,retry++)))}}
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))}
/* ---------- rendering ---------- */
function fmt(ms){ms=Math.max(0,Math.ceil(ms/1000));var m=Math.floor(ms/60),s=ms%60;return m+':'+(s<10?'0':'')+s}
function clockOf(c){if(!S||!S.clocks)return null;var v=S.clocks[c];if(S.clocks.running===c)v-=Date.now()-recv;return Math.max(0,v)}
function sqName(i){return 'abcdefgh'[i%8]+(8-Math.floor(i/8))}
function pieceAt(fen){var b=[],rows=fen.split(' ')[0].split('/');rows.forEach(function(r){for(var i=0;i<r.length;i++){var ch=r[i];if(/\d/.test(ch)){for(var k=0;k<+ch;k++)b.push(null)}else b.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase())}});return b}
function draw(){try{drawInner()}catch(e){root.innerHTML=HDR('Something went wrong')+'<div class="mc"><div>'+esc(e&&e.message||e)+'</div><button class="mb" id="mrt">Reload</button></div>';$('#mx').onclick=goHome;$('#mrt').onclick=function(){location.reload()}}}
function drawInner(){
  if(!room){return}
  if(!S){root.innerHTML=HDR('Connecting…')+'<div class="mc" id="mst">'+(connIssue?esc(connIssue):'Joining the game…')+'</div>'+(connIssue?'<div class="acts"><button class="mb" id="mrt">Retry now</button></div>':'')+'<div class="sm mut" style="text-align:center">'+(fails>1?'If this keeps happening, check your internet connection and tap Retry.':'')+'</div>';$('#mx').onclick=goHome;var rb=$('#mrt');if(rb)rb.onclick=function(){connIssue='';retry=0;connect()};return}
  if(S.fatal){root.innerHTML=HDR('Game not found')+'<div class="mc"><div>'+esc(S.fatal)+'</div><button class="mb" id="ml">Create a new game</button></div>';$('#mx').onclick=goHome;$('#ml').onclick=function(){closed=false;room=null;S=null;errMsg='';EMBED?leave():lobby()};return}
  var you=S.you,flip=you==='b',top=flip?'w':'b',bot=flip?'b':'w',pb=pieceAt(S.fen),over=S.status==='over',myTurn=S.status==='active'&&S.turn===you;
  var pl=function(c,id){var p=S.players[c],cl=clockOf(c);return '<div class="pl"><span class="nm"><span class="dot'+(p&&p.online?' on':'')+'"></span>'+(p?esc(p.name):'Waiting…')+(p&&p.rating!=null?'<small>'+p.rating+'</small>':'')+(S.you===c?'<small>you</small>':'')+'</span>'+(S.clocks?'<span class="ck'+(S.clocks.running===c?' run':'')+(cl!=null&&cl<20000?' low':'')+'" id="'+id+'">'+fmt(cl)+'</span>':'')+'</div>'};
  var cells='';for(var r=0;r<8;r++)for(var f=0;f<8;f++){var rr=flip?7-r:r,ff=flip?7-f:f,i=rr*8+ff,n=sqName(i),pc=pb[i],cls='sq '+(((rr+ff)%2)?'d':'l');
    if(S.last&&(S.last.from===n||S.last.to===n))cls+=' lm';if(sel===n)cls+=' sel';
    if(S.check&&pc&&pc[1]==='K'&&pc[0]===S.turn)cls+=' ck2';var dm=legal.find(function(m){return m.to===n});if(dm)cls+=' dst'+(dm.captured||pc?' cap':'');
    cells+='<div class="'+cls+'" data-sq="'+n+'">'+(pc?'<img alt="" src="'+PS(pc)+'" draggable="false">':'')+(f===0?'<span class="co r">'+(8-rr)+'</span>':'')+(r===7?'<span class="co f">'+'abcdefgh'[ff]+'</span>':'')+'</div>'}
  var banner='',endBlock='';
  if(S.status==='waiting'){var open=S.open;banner=open?'<div class="mc"><h2>Waiting for your opponent</h2><div class="sm mut">Send this link to a friend. They open it and the game starts right away.</div><div class="inv"><code>'+esc(linkFor(S.room))+'</code></div><div class="acts" style="padding:0"><button class="mb" id="mcp">Copy invite link</button><button class="mb ton" id="msh">Share</button></div>'+(S.rated?'<div class="sm mut">Ranked game: your friend must open it from Traders City.</div>':S.ranked?'<div class="sm mut">Ranked game: the result changes both players’ Elo.</div>':'')+'</div>':'<div class="ban">Waiting for both players to connect…</div>'}
  if(over){var w=S.result==='1-0'?'w':S.result==='0-1'?'b':null,msg=S.result==='*'?'Game aborted':w?((w===you?'You won':(you==='s'?(S.players[w]&&S.players[w].name)+' won':'You lost'))+' · '+S.reason):'Draw · '+S.reason,cl2=w&&you!=='s'?(w===you?' win':' loss'):'';
    var rr2=S.ratingResult?(' · '+(you==='w'?S.ratingResult.whiteRating+' ('+(S.ratingResult.whiteDelta>=0?'+':'')+S.ratingResult.whiteDelta+')':you==='b'?S.ratingResult.blackRating+' ('+(S.ratingResult.blackDelta>=0?'+':'')+S.ratingResult.blackDelta+')':'')):'';
    banner='<div class="ban'+cl2+'">'+esc(msg)+(S.rated?(S.ratingResult?'<div class="sm">Elo '+esc(rr2.slice(3))+'</div>':'<div class="sm">Updating Elo…</div>'):'')+(!S.rated&&S.rank&&S.rank[you]?'<div class="sm rk">Rating '+S.rank[you].rating+' ('+(S.rank[you].delta>=0?'+':'')+S.rank[you].delta+')</div>':(!S.rated&&S.ranked&&S.result==='*'?'<div class="sm">No rating change (game aborted)</div>':''))+'</div>';
    var hasMoves=S.moves.length>0;
    endBlock='<div class="acts ea"><button class="mb" data-g="home">'+(EMBED?'‹ Back to city':'⌂ Back to Home')+'</button>'+(hasMoves?'<button class="mb ton" data-g="analyze">Analyze with Stockfish</button><button class="mb out" data-g="pgn">'+(showPgn?'Hide PGN / moves':'PGN / moves')+'</button>':'')+'<button class="mb out" data-g="rank">Rankings</button></div>'
      +(showPgn&&S.pgn?'<div class="mc"><h2>PGN</h2><textarea readonly rows="7" id="mpgn">'+esc(S.pgn)+'</textarea><button class="mb ton" data-g="cpgn">Copy PGN</button></div>':'')}
  var acts='';
  if(you!=='s'){
    if(S.status==='active'){acts+=(S.moves.length<2?'<button class="mb out sm" data-a="abort">Abort</button>':'<button class="mb red sm" data-a="resign">Resign</button>');
      if(S.moves.length>=2){if(S.drawOffer===you)acts+='<button class="mb out sm" disabled>Draw offered</button>';else if(S.drawOffer)acts+='<button class="mb sm" data-a="draw_accept">Accept draw</button><button class="mb out sm" data-a="draw_decline">Decline</button>';else acts+='<button class="mb out sm" data-a="draw_offer">Offer draw</button>'}}
    if(over&&S.players.w&&S.players.b){var mine=S.rematch[you];acts+='<button class="mb sm" data-a="rematch"'+(mine?' disabled':'')+'>'+(mine?'Rematch requested':(S.rematch[you==='w'?'b':'w']?'Accept rematch':'Rematch'))+'</button>'}
    if(S.status==='waiting')acts+='<button class="mb out sm" data-a="abort">Cancel game</button>'}
  var pairs=[];for(var k=0;k<S.moves.length;k+=2)pairs.push((k/2+1)+'. '+S.moves[k]+(S.moves[k+1]?' '+S.moves[k+1]:''));
  var status=S.status==='active'?(myTurn?'Your move':'Opponent’s move'):S.status==='waiting'?'Waiting':'Game over';
  root.innerHTML='<div class="mh"><button class="mb ton sm" id="mx" aria-label="Home">'+HOMELBL()+'</button><h1>'+(S.rated||S.ranked?'Ranked · ':'')+esc(S.tc?S.tc.label:'Unlimited')+' · '+status+'</h1>'+(EMBED?'':'<button class="mb ton sm" id="mcp2">Copy link</button>')+'</div>'
   +pl(top,'ckT')+'<div class="bd" id="mbd">'+cells+'</div>'+pl(bot,'ckB')+'<div class="sm" id="mer" style="color:#ffb4b4;text-align:center;min-height:18px">'+(S.status==='active'&&!ws||ws&&ws.readyState!==1?'Reconnecting…':'')+'</div><span id="mst" hidden></span>'
   +banner+endBlock+'<div class="acts">'+acts+'</div><div class="mv">'+esc(pairs.join('   '))+'</div>';
  $('#mx').onclick=homeClick;
  root.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var a=b.dataset.g;
    if(a==='home')goHome();else if(a==='analyze'){if(window.GGA)GGA.openAnalyze({pgn:S.pgn,title:'Game analysis'});else toast('Analysis is not available here')}
    else if(a==='pgn'){showPgn=!showPgn;draw()}else if(a==='rank'){if(window.GGA)GGA.openLeaderboard()}
    else if(a==='cpgn'){if(window.GGA)GGA.copy(S.pgn,'PGN copied');else prompt('Copy PGN',S.pgn)}}});
  var cp=function(){var t=linkFor(S.room);(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(function(){toast('Invite link copied')}).catch(function(){prompt('Copy this invite link',t)})};
  var b1=$('#mcp');if(b1)b1.onclick=cp;b1=$('#mcp2');if(b1)b1.onclick=cp;b1=$('#msh');if(b1)b1.onclick=function(){if(navigator.share)navigator.share({title:'Play me at chess on Gambit',url:linkFor(S.room)}).catch(function(){});else cp()};
  root.querySelectorAll('[data-a]').forEach(function(b){b.onclick=function(){var a=b.dataset.a;if(a==='resign'&&!b._c){b._c=1;b.textContent='Tap again to resign';setTimeout(function(){b._c=0;if(b.isConnected)b.textContent='Resign'},2500);return}send({t:a})}});
  var bd=$('#mbd');if(bd)bd.onclick=function(e){var q=e.target.closest('[data-sq]');if(q)tap(q.dataset.sq)};
  tickClocks()}
function toast(t){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#23272c;color:#e6e8eb;padding:10px 16px;border-radius:20px;z-index:300;font-weight:600';document.body.appendChild(d);setTimeout(function(){d.remove()},1800)}
function tap(n){if(!S||S.status!=='active'||S.turn!==S.you)return;if(promo)return;
  var ch=new Chess(S.fen),pc=ch.get(n);
  if(sel&&sel!==n){var mv=legal.find(function(m){return m.to===n});if(mv){
      if(mv.piece==='p'&&(n[1]==='8'||n[1]==='1')){showPromo(sel,n);return}
      send({t:'move',from:sel,to:n});sel=null;legal=[];draw();return}}
  if(pc&&pc.color===S.you){sel=n;legal=ch.moves({square:n,verbose:true})}else{sel=null;legal=[]}draw()}
function showPromo(from,to){var bd=$('#mbd');var d=document.createElement('div');d.className='pro';
  d.innerHTML=['q','r','b','n'].map(function(p){return '<button data-p="'+p+'"><img alt="'+p+'" src="'+PS(S.you+p.toUpperCase())+'"></button>'}).join('');
  d.onclick=function(e){var b=e.target.closest('[data-p]');if(!b)return;send({t:'move',from:from,to:to,promotion:b.dataset.p});sel=null;legal=[];promo=null;draw()};promo=1;bd.appendChild(d)}
function tickClocks(){clearInterval(tick);if(!S||!S.clocks)return;tick=setInterval(function(){if(!S||!S.clocks){clearInterval(tick);return}
  var flip=S.you==='b',t=document.getElementById('ckT'),b=document.getElementById('ckB'),top=flip?'w':'b',bot=flip?'b':'w';
  if(t){t.textContent=fmt(clockOf(top));t.classList.toggle('low',clockOf(top)<20000)}if(b){b.textContent=fmt(clockOf(bot));b.classList.toggle('low',clockOf(bot)<20000)}},250)}
/* Telegram Mini App: keep the header below the status bar and Telegram's own top bar (safeAreaInset + contentSafeAreaInset, Bot API 8.0) */
(function(){var tgApp=false;try{tgApp=/tgWebAppData=/.test(location.hash)||/[?&]tg=1\b/.test(location.search)||!!window.TelegramWebviewProxy}catch(e){}
 if(!tgApp||EMBED)return;document.documentElement.classList.add('gmp-tg');
 var apply=function(){try{var w=window.Telegram&&window.Telegram.WebApp;if(!w)return;var a=w.safeAreaInset||{},c=w.contentSafeAreaInset||{};var top=(+a.top||0)+(+c.top||0);if(top>0)document.documentElement.style.setProperty('--tg-safe-top',top+'px')}catch(e){}};
 var start=function(w){apply();try{w.onEvent('safeAreaChanged',apply);w.onEvent('contentSafeAreaChanged',apply)}catch(e){}};
 if(window.Telegram&&window.Telegram.WebApp)return start(window.Telegram.WebApp);
 var s=document.createElement('script');s.src='https://telegram.org/js/telegram-web-app.js';s.async=true;s.onload=function(){if(window.Telegram&&window.Telegram.WebApp)start(window.Telegram.WebApp)};document.head.appendChild(s)})();
window.GMP={open:lobby,openRoom:openRoom,embed:EMBED,home:goHome,close:leave};
/* auto-open from an invite link:  /?room=<id>  (Traders City adds &sk=<seat key>&embed=tc) */
var rp=P.get('room');if(rp&&/^[a-z0-9]{8}$/i.test(rp)){var go=function(){openRoom(rp.toLowerCase(),P.get('sk')||undefined)};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()}
})();
