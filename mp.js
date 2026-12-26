/* Afec Gambit multiplayer client (loaded after the main app script). Needs: chess.js (Chess), PC (piece images).
   GMP.open()          lobby: create a room, copy the invite link, or join a code
   GMP.openRoom(id,sk) join / rejoin a room (invite links are  /?room=<id>; Traders City adds &sk=<seat key>&embed=tc)  */
(function(){'use strict';
var P=new URLSearchParams(location.search),EMBED=P.get('embed')==='tc',HOST=location.host,API='/mp/api',WSU=(location.protocol==='https:'?'wss://':'ws://')+HOST+'/mp/ws';
var css='#gmp{position:fixed;inset:0;z-index:200;background:#0f1114;color:#e6e8eb;display:flex;flex-direction:column;overflow-y:auto;font:16px/1.4 Roboto,system-ui,sans-serif;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);padding-top:max(env(safe-area-inset-top,0px),var(--tg-safe-top,0px),var(--tg-js-top,0px),var(--tg-content-safe-top,0px))}#gmp textarea{background:#0f1114;border:1px solid #3a4048;border-radius:14px;color:#e6e8eb;padding:10px 12px;width:100%;box-sizing:border-box;font:12.5px/1.5 ui-monospace,Menlo,monospace}#gmp .ea{flex-direction:column;align-items:stretch}#gmp .ea .mb{width:100%}#gmp .rk{font-weight:700}#gmp[hidden]{display:none}'
+'#gmp .mh{display:flex;align-items:center;gap:4px;padding:3px 6px;min-height:52px;flex:none}#gmp .mh h1{flex:1;margin:0;font-size:17px;font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gmp .hb{min-width:46px;height:46px;border:0;border-radius:23px;background:transparent;color:#e6e8eb;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;font:700 14px Roboto,system-ui,sans-serif;cursor:pointer;flex:none}#gmp .hb.w{background:#2a2f36;height:40px}#gmp .hb svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#gmp .col{width:100%;max-width:600px;margin:0 auto;box-sizing:border-box}'
+'#gmp .mb{border:0;border-radius:28px;min-height:56px;padding:0 18px;background:#66d9b8;color:#00382b;font-family:inherit;font-weight:700;font-size:17px;line-height:1.15;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}'
+'#gmp .mb.ton,#gmp .mb.out,#gmp .mb.red{background:#2a2f36;color:#e6e8eb}#gmp .mb[disabled]{opacity:.45}'
+'#gmp .mc{background:#1a1d21;border-radius:24px;padding:18px;margin:6px auto;width:calc(100% - 32px);max-width:568px;box-sizing:border-box;flex:none;display:flex;flex-direction:column;gap:14px}#gmp .mc h2{margin:0;font-size:22px;font-weight:700}#gmp .lb{font-size:14px;font-weight:700;color:#a3aab3;margin-bottom:-6px}#gmp .mut{color:#a3aab3}#gmp .sm{font-size:13px}'
+'#gmp .seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;border-radius:16px;background:#23272c}#gmp .seg button{min-height:44px;border-radius:12px;border:0;background:transparent;color:#e6e8eb;font:700 15px Roboto,system-ui,sans-serif;cursor:pointer;padding:0 4px}#gmp .seg button.on{background:#66d9b8;color:#00382b}'
+'#gmp .inv{display:flex;gap:8px;align-items:center;background:#0f1114;border:1px solid #2a2f36;border-radius:14px;padding:8px 10px}#gmp .inv code{flex:1;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a6f2d9}'
+'#gmp input{background:#0f1114;border:1px solid #3a4048;border-radius:16px;color:#e6e8eb;min-height:56px;padding:0 16px;width:100%;box-sizing:border-box;font:16px Roboto,system-ui,sans-serif}'
+'#gmp .pl{display:flex;align-items:center;gap:10px;padding:0 16px;height:50px;flex:none;width:100%;max-width:600px;margin:0 auto;box-sizing:border-box}#gmp .pl .nm{flex:1;font-size:17px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#gmp .pl .nm small{color:#a3aab3;font-weight:500;margin-left:6px}'
+'#gmp .dot{width:9px;height:9px;border-radius:5px;background:#555;display:inline-block;margin-right:6px}#gmp .dot.on{background:#66d9b8}'
+'#gmp .ck{font:700 20px/1 Roboto,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:#23272c;color:#a3aab3;border-radius:10px;padding:8px 10px;min-width:74px;text-align:center}#gmp .ck.run{background:#e6e8eb;color:#0f1114}#gmp .ck.low{background:#5a2a2a;color:#ffb4b4}'
+'#gmp .bd{position:relative;width:min(100vw,62vh,600px);flex:none;aspect-ratio:1;margin:0 auto;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);overflow:hidden;touch-action:manipulation;user-select:none}'
+'#gmp .sq{position:relative;display:grid;place-items:center}#gmp .sq.l{background:var(--l,#dfe5ea)}#gmp .sq.d{background:var(--d,#7f98ab)}#gmp .sq img{width:100%;height:100%;pointer-events:none}'
+'#gmp .sq.lm::before{content:"";position:absolute;inset:0;background:rgba(255,214,10,.38)}#gmp .sq.sel::before{content:"";position:absolute;inset:0;background:rgba(102,217,184,.55)}#gmp .sq.ck2::before{content:"";position:absolute;inset:0;background:radial-gradient(circle,rgba(255,60,60,.8),rgba(255,60,60,0) 70%)}'
+'#gmp .sq.dst::after{content:"";position:absolute;width:28%;height:28%;border-radius:50%;background:rgba(15,17,20,.38)}#gmp .sq.dst.cap::after{width:92%;height:92%;background:transparent;border:5px solid rgba(15,17,20,.38)}'
+'#gmp .co{position:absolute;font-size:10px;font-weight:700;opacity:.7;color:#223}#gmp .co.r{left:3px;top:2px}#gmp .co.f{right:3px;bottom:2px}'
+'#gmp .acts{display:flex;gap:12px;padding:6px 16px;flex:none;width:100%;max-width:600px;margin:0 auto;box-sizing:border-box}#gmp .acts .mb{flex:1 1 0;min-width:0;padding:0 12px}#gmp .acts.bot{margin-top:auto;padding-bottom:16px}#gmp .acts:empty{display:none}#gmp .now{flex:none;text-align:center;padding:14px 16px 2px;font-size:22px;font-weight:700}#gmp .mv{padding:0 20px 6px;font-size:16px;color:#a3aab3;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}'
+'#gmp .ban{margin:8px auto 4px;width:calc(100% - 32px);max-width:568px;box-sizing:border-box;flex:none;padding:16px;border-radius:24px;background:#1a1d21;font-size:20px;font-weight:700;text-align:center}#gmp .ban .sm{font-size:15px;font-weight:400}#gmp .ban.win{background:#0f4d3d;color:#d4fbec}#gmp .ban.loss{background:#33230f;color:#ffd9b0}'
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
var HOMELBL=function(){return EMBED?'‹ Back to city':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'};
function HDR(t,x){return '<div class="mh col"><button class="hb'+(EMBED?' w':'')+'" id="mx" aria-label="'+(EMBED?'Back to city':'Close')+'">'+HOMELBL()+'</button><h1>'+t+'</h1>'+(x||(EMBED?'':'<span style="width:46px;flex:none"></span>'))+'</div>'}
function leave(){closed=true;if(ws)try{ws.close()}catch(e){}ws=null;S=null;room=null;clearInterval(tick);sel=null;
  if(EMBED&&window.parent!==window){parentMsg({event:'close'});return}
  root.hidden=true;try{var u=new URL(location.href);u.searchParams.delete('room');u.searchParams.delete('sk');history.replaceState(history.state,'',u.pathname+(u.search||''))}catch(e){}}
function goHome(){leave();if(EMBED)return;try{if(window.GGA&&GGA.closeAll)GGA.closeAll()}catch(e){}if(typeof window.gambitHome==='function')window.gambitHome();else location.replace('/')}
function homeClick(e){var b=e.currentTarget;if(S&&S.status==='active'&&S.moves&&S.moves.length>=2&&S.you!=='s'&&!b._c){b._c=1;b.classList.add('w');b.textContent='Tap again to leave';setTimeout(function(){b._c=0;if(b.isConnected){b.innerHTML=HOMELBL();if(!EMBED)b.classList.remove('w')}},2500);return}goHome()}
/* ---------- lobby ---------- */
function lobby(){show();var seg=function(id,items,cur){return '<div class="seg" id="'+id+'">'+items.map(function(x){return '<button data-v="'+x[0]+'" class="'+(x[0]===cur?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'};
  root.innerHTML=HDR('Play a friend')
  +'<div class="mc"><div class="lb">You play</div>'+seg('ps',[['w','White'],['r','Random'],['b','Black']],pickSide)
  +'<div class="lb">Clock</div>'+seg('pt',[['none','None'],['3+2','3+2'],['5+0','5'],['10+5','10+5']],pickTc)
  +'<div class="lb">Game type</div>'+seg('pr',[['1','Ranked'],['0','Casual']],pickRank)+'<div class="sm mut" style="margin-top:-6px">'+(pickRank==='1'?'The result changes your rating.':'Just for fun. Your rating stays the same.')+'</div><button class="mb" id="mc">Create invite link</button><div class="sm" style="color:#ffb4b4" id="me">'+esc(errMsg)+'</div></div>'
  +'<div class="mc"><label class="lb" for="mj">Have an invite?</label><input id="mj" placeholder="Paste the link or room code" autocomplete="off"><button class="mb ton" id="mjb">Join game</button><div class="sm" style="color:#ffb4b4">'+esc(joinErr)+'</div></div>'
  +'<div class="acts"><button class="mb ton" id="mlb">Rankings</button><button class="mb ton" id="man">Analyze a game</button></div>';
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
  if(S.status==='waiting'){var open=S.open;banner=open?'<div class="mc"><h2>Waiting for your opponent</h2><div class="mut">Send this link. The game starts when they open it.</div><div class="inv"><code>'+esc(linkFor(S.room))+'</code></div><div class="acts" style="padding:0"><button class="mb ton" id="mcp">Copy</button><button class="mb" id="msh">Share link</button></div>'+(S.rated?'<div class="sm mut">Ranked game: your friend must open it from Traders City.</div>':S.ranked?'<div class="sm mut">Ranked game: the result changes both ratings.</div>':'')+'</div>':'<div class="ban">Waiting for both players to connect…</div>'}
  if(over){var w=S.result==='1-0'?'w':S.result==='0-1'?'b':null,msg=S.result==='*'?'Game aborted':w?((w===you?'You won':(you==='s'?(S.players[w]&&S.players[w].name)+' won':'You lost'))+', '+S.reason):'Draw, '+S.reason,cl2=w&&you!=='s'?(w===you?' win':' loss'):'';
    var rr2=S.ratingResult?(' · '+(you==='w'?S.ratingResult.whiteRating+' ('+(S.ratingResult.whiteDelta>=0?'+':'')+S.ratingResult.whiteDelta+')':you==='b'?S.ratingResult.blackRating+' ('+(S.ratingResult.blackDelta>=0?'+':'')+S.ratingResult.blackDelta+')':'')):'';
    banner='<div class="ban'+cl2+'">'+esc(msg)+(S.rated?(S.ratingResult?'<div class="sm">Elo '+esc(rr2.slice(3))+'</div>':'<div class="sm">Updating Elo…</div>'):'')+(!S.rated&&S.rank&&S.rank[you]?'<div class="sm rk">Rating '+S.rank[you].rating+' ('+(S.rank[you].delta>=0?'+':'')+S.rank[you].delta+')</div>':(!S.rated&&S.ranked&&S.result==='*'?'<div class="sm">No rating change (game aborted)</div>':''))+'</div>';
    var hasMoves=S.moves.length>0;
    endBlock='<div class="acts">'+(hasMoves?'<button class="mb ton" data-g="analyze">See all moves</button>':'')+'<button class="mb ton" data-g="rank">Rankings</button></div><div class="acts">'+(hasMoves?'<button class="mb ton" data-g="pgn">'+(showPgn?'Hide PGN':'Show PGN')+'</button>':'')+'<button class="mb ton" data-g="home">'+(EMBED?'‹ Back to city':'Done')+'</button></div>'
      +(showPgn&&S.pgn?'<div class="mc"><h2>PGN</h2><textarea readonly rows="7" id="mpgn">'+esc(S.pgn)+'</textarea><button class="mb ton" data-g="cpgn">Copy PGN</button></div>':'')}
  var acts='';
  if(you!=='s'){
    if(S.status==='active'){acts+=(S.moves.length<2?'<button class="mb out" data-a="abort">Abort</button>':'<button class="mb red" data-a="resign">Resign</button>');
      if(S.moves.length>=2){if(S.drawOffer===you)acts+='<button class="mb out" disabled>Draw offered</button>';else if(S.drawOffer)acts+='<button class="mb" data-a="draw_accept">Accept draw</button><button class="mb out" data-a="draw_decline">Decline</button>';else acts+='<button class="mb out" data-a="draw_offer">Offer draw</button>'}}
    if(over&&S.players.w&&S.players.b){var mine=S.rematch[you];acts+='<button class="mb" data-a="rematch"'+(mine?' disabled':'')+'>'+(mine?'Rematch requested':(S.rematch[you==='w'?'b':'w']?'Accept rematch':'Rematch'))+'</button>'}
    if(S.status==='waiting')acts+='<button class="mb out" data-a="abort">Cancel game</button>'}
  var pairs=[];for(var k=0;k<S.moves.length;k+=2)pairs.push((k/2+1)+'. '+S.moves[k]+(S.moves[k+1]?' '+S.moves[k+1]:''));
  root.innerHTML=HDR((S.rated||S.ranked?'Ranked':'Casual')+', '+esc(S.tc&&S.tc.label!=='Unlimited'?S.tc.label:'no clock'),EMBED||over?'':'<button class="hb" id="mcp2" aria-label="Copy invite link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg></button>')
   +pl(top,'ckT')+'<div class="bd" id="mbd">'+cells+'</div>'+pl(bot,'ckB')+'<div class="sm" id="mer" style="color:#ffb4b4;text-align:center;min-height:18px">'+(S.status==='active'&&!ws||ws&&ws.readyState!==1?'Reconnecting…':'')+'</div><span id="mst" hidden></span>'
   +(S.status==='active'?'<div class="now">'+(you==='s'?'Watching':myTurn?'Your move':'Their move')+'</div><div class="mv">'+esc(pairs.slice(-3).join('   '))+'</div>':'')+banner+(over?'<div class="acts">'+acts+'</div>'+endBlock:endBlock+'<div class="acts bot">'+acts+'</div>');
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
function toast(t){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;top:calc(60px + env(safe-area-inset-top,0px));transform:translateX(-50%);background:#e6e8eb;color:#0f1114;padding:10px 16px;border-radius:20px;z-index:300;font-weight:600';document.body.appendChild(d);setTimeout(function(){d.remove()},1800)}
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
window.GMP={open:lobby,openRoom:openRoom,embed:EMBED,home:goHome,close:leave,live:function(){return !!(S&&S.status==='active')},toast:toast};
/* auto-open from an invite link:  /?room=<id>  (Traders City adds &sk=<seat key>&embed=tc) */
var rp=P.get('room');if(rp&&/^[a-z0-9]{8}$/i.test(rp)){var go=function(){openRoom(rp.toLowerCase(),P.get('sk')||undefined)};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()}
})();
