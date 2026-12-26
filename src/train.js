/* ===== Gambit school: scripted lines (puzzles with several moves, openings, famous games), course, skills, backup.
   Inlined into the app script by build.py, so it shares its helpers ===== */
LES.push(...LES2);EG.push(...EG2.filter(d=>!d.skip));
for(const [i,k,f,mv,id] of EXS)Object.assign(LES[i+11].s[k],{ex:{id,f,all:mv.split(' ')}});
const ORD=CH.flatMap(c=>c.l),lesDone=()=>S.get('lessons',{}),nextLes=()=>{const d=lesDone(),i=ORD.find(i=>!d[i]);return i==null?-1:i},afterLes=i=>{const k=ORD.indexOf(i);return k>=0&&k+1<ORD.length?ORD[k+1]:-1};
const chOf=i=>CH.find(c=>c.l.includes(i));
/* ---- one engine for every exercise where the right moves are known ----
   o: {f,mv,side,pre,title,chip,back, onTurn(first),onRight(mv),onWrong(mv),onHelp(),onEnd(),end()->buttons, hint, mate, skip, segs, delay} */
let X=null;
function lineStart(o){X=Object.assign({k:0,miss:0,help:0},o);mode='line';reset(o.f,o.side);setMode();$('#bt').textContent=o.title;$('#bchip').textContent=o.chip||'';
  const id=gid;if(o.pre){busy=true;renderBoard();strip();acts();coachSay(pt2('Watch their move.',''),null,{l:'Their move'});setTimeout(()=>{if(id!==gid)return;last=G.move(U2(o.pre));snd(last);renderBoard();lineTurn(true)},700)}else lineTurn(true)}
function lineTurn(first){if(X.k>=X.mv.length||G.game_over()){over=true;busy=true;X.done=true;X.onEnd();renderBoard();strip();acts();return}
  if(G.turn()===X.side){busy=false;sel=null;HL=0;GLOW=[];ARW=[];const b=X.mv[X.k];preP=Promise.resolve({fen:G.fen(),best:b,pv:X.mv.slice(X.k),ew:0,lines:[]});if(X.onTurn)X.onTurn(!!first);renderBoard();strip();acts();return}
  busy=true;renderBoard();strip();acts();const id=gid;setTimeout(()=>{if(id!==gid)return;last=G.move(U2(X.mv[X.k++]));snd(last);renderBoard();lineTurn()},X.delay||600)}
function lineMove(mv,uci,id){if(uci===X.mv[X.k]||(X.mate&&G.in_checkmate())){X.k=G.in_checkmate()?X.mv.length:X.k+1;if(X.onRight)X.onRight(mv);lineTurn();return}
  X.miss++;X.onWrong(mv);acts();if(over)return;setTimeout(()=>{if(id!==gid||over)return;G.undo();const h=G.history({verbose:true});last=h[h.length-1]||null;sel=null;busy=false;if(X.onBack)X.onBack();renderBoard();acts()},1300)}
function lineHint(){if(!X||over||busy)return;const b=X.mv[X.k];X.help++;if(X.onHelp)X.onHelp();if(HL===0){HL=1;GLOW=[b.slice(0,2)];renderBoard();coachSay(pt2(X.hint||'This piece makes the move.','Look at the glowing piece. Where can it go?'),null,{l:'Hint'})}
  else{HL=2;GLOW=[];ARW=[{u:b,c:'#1f8f6b'}];renderBoard();coachSay(pt2(moveWords(G.fen(),b)+'.','Play it on the board to go on.'),null,{l:'The move'})}acts()}
const lineActs=()=>over?X.end():(X.lesson?ci('lprev','prev','Previous step',LS.k===0):'')+bt('lhint',HL===0?'Give me a hint':'Show the move','ton',busy||HL>1)+(X.skip?ci('lskip','skip','Skip this one'):'')+micB();
function lineStrip(){const e=$('#strip');$('#mvl').innerHTML='';const v=X.lesson?(LS.k+(over?1:0))/LES[LS.i].s.length:X.bar?X.bar():X.k/Math.max(1,X.mv.length);e.innerHTML=`<div class="pbar"><i style="width:${Math.round(Math.min(1,v)*100)}%"></i></div>`}

/* ---- rated puzzles ---- */
const BAND={};
function band(i){if(i<0||i>10)return Promise.resolve([]);return BAND[i]=BAND[i]||fetch('data/pz/'+i+'.txt').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>t.split('\n').filter(Boolean).map(l=>{const [id,f,mv,r,th]=l.split('|');return{id,f,all:mv.split(' '),r:+r,th:th.split(',').map(i=>THK[i])}})).catch(e=>{delete BAND[i];throw e})}
const THK=Object.keys(THM),PR0=600,prt=()=>S.get('prt',null)||{r:PR0,n:0,best:PR0};
const doneIds=()=>S.get('tdone','');
function markDone(id){let d=doneIds();if(d.includes(id))return;d+=id;if(d.length>20000)d=d.slice(-20000);S.set('tdone',d)}
const isDone=(d,id)=>{for(let i=d.indexOf(id);i>=0;i=d.indexOf(id,i+1))if(i%5===0)return true;return false};
/* closest unsolved puzzles to the target level; widens the search until something fits */
async function pickPuz(target,th){const c=Math.max(0,Math.min(10,Math.floor((target-400)/200))),d=doneIds(),near=((target-400)/200)%1<.5?-1:1;let got=[],ok=0;
  for(const o of [0,near,-near,2*near,-2*near,3*near,-3*near,4*near,5,6,7,8,9,10,-5,-6,-7,-8,-9,-10]){if(c+o<0||c+o>10)continue;let L;try{L=await band(c+o);ok++}catch(e){continue}got=got.concat(L.filter(p=>(!th||p.th.includes(th))&&!isDone(d,p.id)));if(got.length>=(th?6:20)&&ok>1)break}
  if(!ok)throw new Error('offline');if(!got.length){if(!th)return null;const L=(await Promise.all([c-1,c,c+1].map(i=>band(i).catch(()=>[])))).flat().filter(p=>p.th.includes(th));return L.length?L[Math.floor(Math.random()*L.length)]:null}
  got.sort((a,b)=>Math.abs(a.r-target)-Math.abs(b.r-target));return got[Math.floor(Math.random()*Math.min(got.length,th?6:14))]}
const GEN=new Set(['middlegame','opening','sacrifice','advancedPawn','kingsideAttack','exposedKing','defensiveMove','pawnEndgame','rookEndgame','bishopEndgame','knightEndgame','queenEndgame']);
const mainTh=p=>{const t=p.th.filter(x=>THM[x]);return t.find(x=>/Mate$|^mateIn/.test(x)&&!/^mateIn/.test(x))||t.find(x=>!GEN.has(x)&&!/^mateIn/.test(x))||t.find(x=>/^mateIn/.test(x))||t[0]||'middlegame'};
let T=null;
const noNet=()=>{toast('The puzzles need internet the first time. Check your connection.');if(scr==='bs')leave()};
/* o: {theme, test, daily, rush, back, left} */
function startTac(o){T=Object.assign({n:0,ok:0},o||{});rush=null;openBoard();mode='line';X={mv:[1],k:0,end:()=>''};nextTac()}
async function nextTac(){const t=T;if(!t)return;gid++;const id=gid;over=true;busy=true;const r=t.test?t.r:t.rush?400+t.n*35:prt().r+(Math.random()*120-70);let p;
  try{if(t.daily){const L=(await band(3)).concat(await band(4)),n=Math.floor(new Date(today()+'T00:00:00')/864e5);p=L[(n*37)%L.length]}else p=await pickPuz(r,t.theme)}catch(e){if(T===t&&gid===id)noNet();return}
  if(T!==t||gid!==id)return;if(!p){toast('No more puzzles here');leave();return}playTac(p,t)}
function tacChip(){return T.rush?`${Math.max(0,Math.ceil((T.till-Date.now())/1000))} seconds, ${T.n} solved, ${3-T.x} lives`:T.test?`${T.n+1} of ${T.of}`:T.daily?'One a day':`Your level ${prt().r}`}
function tacScore(win,p){if(T.rush||T.test||p.scored)return null;p.scored=1;const o=prt(),e=1/(1+Math.pow(10,(p.r-o.r)/400)),k=o.n<15?60:o.n<50?32:20,d=Math.round(k*((win?1:0)-e));o.r=Math.max(200,o.r+d);o.n++;o.best=Math.max(o.best||0,o.r);S.set('prt',o);
  const h=S.get('prh',[]);const l=h[h.length-1];if(l&&l[0]===today())l[1]=o.r;else h.push([today(),o.r]);S.set('prh',h.slice(-120));const ts=S.get('thst',{}),m=mainTh(p),q=ts[m]=ts[m]||[0,0];q[1]++;if(win)q[0]++;S.set('thst',ts);return d}
const tacItem=p=>({f:p.f,all:p.all,t:p.t||'Puzzle',m:'plan',th:p.th,r:p.r,id:p.id});
function playTac(p,t){p=Object.assign({},p);const pre=p.all[0],mv=p.all.slice(1),side=new Chess(p.f).turn()==='w'?'b':'w',nm=t.theme?THM[t.theme]:null;let sc=null;
  const fail=()=>{if(p.failed)return;p.failed=1;S.set('streak',0);if(t.set||!(t.rush||t.test))srsMiss(tacItem(p));const d=t.set?null:tacScore(false,p);if(d!=null)sc=d};
  const wd=side==='w'?'White':'Black',left=()=>mv.slice(X.k).filter((_,i)=>i%2===0).length;
  lineStart({f:p.f,pre,mv,side,mate:true,delay:t.rush?300:600,title:t.rush?'Puzzle rush':t.test?'Find your level':t.daily?'Daily puzzle':t.set||(nm?nm[0]:'Puzzles'),chip:t.set?t.chip:tacChip(),skip:!t.test&&!t.rush&&!t.daily,back:t.back||'learn',hint:nm?nm[1]:null,
    bar:()=>t.rush?Math.max(0,(t.till-Date.now())/18e4):t.test?(t.n+(over?1:0))/t.of:t.set?t.bar(over):X.k/mv.length,
    onTurn(first){const n=left();coachSay(first?pt2(`Find the best move for ${wd}.`,nm&&!t.set?nm[1]:n>1?'There is more than one move to find.':'Look at checks, captures and threats.'):pt2('Good. Keep going.',n>1?`${n} more moves to find.`:'One more move.'),null,{l:first?`${wd} to move`:'Right',k:first?'':'good'});if(first&&!t.rush)say(`Find the best move for ${wd}.`)},
    onHelp:fail,
    onWrong(m){fail();if(t.test||t.rush){over=true;busy=true;X.lost=1;ARW=[];if(t.rush){t.x++;if(t.x>=3)return rushEnd();coachSay(pt2('No.',''),null,{l:'Missed',k:'warn'});const id=gid;setTimeout(()=>{if(id===gid)nextTac()},600);return}
        testStep(false,p);return}
      const e=explain(m?new Chess(fenAt(G.history().length-1)).fen():G.fen(),m.from+m.to+(m.promotion||''));coachSay(pt2('That is not it.',`${m.san}: ${e.s[0]||''} The piece goes back, so try again.`),null,{l:'Not yet',k:'warn'});say('Not that one. Try again.')},
    onBack(){coachSay(pt2(`Find the best move for ${wd}.`,'Checks first, then captures, then threats.'),null,{l:'Try again'})},
    onEnd(){markDone(p.id);if(!p.failed)S.set('streak',S.get('streak',0)+1);bumpProg('tac');sndEnd(!p.failed);vib(20);
      if(t.rush){t.n++;const id=gid;setTimeout(()=>{if(id===gid)nextTac()},350);return}if(t.test){testStep(true,p);return}
      const d=p.failed?sc:t.set?null:tacScore(true,p),th=THM[mainTh(p)],bk=t.set?(p.failed?'This one comes back tomorrow.':srsHit(p)):p.failed?'This one comes back tomorrow.':'';t.n++;if(!p.failed)t.ok++;if(t.daily)S.set('dailyd',today());if(t.set&&t.k)bumpProg(t.k);if(!t.set)$('#bchip').textContent=tacChip();
      coachSay(pt2(th[0]+'.',th[1],`${d!=null?`<p>Your level is ${prt().r} (${d>=0?'+':'−'}${Math.abs(d)}). This puzzle was ${p.r}.</p>`:''}${bk?`<p>${esc(bk)}</p>`:''}`),null,{l:p.failed?'Solved with help':'Solved',k:'good'});say(p.failed?'Solved.':'Correct. '+th[0]+'.')},
    end:()=>t.test||t.rush?(t.over?bt('leave','Done'):bt('tnext','Next')):t.set?bt(t.last()?'leave':'skip',t.last()?'Done':'Next puzzle'):t.daily?bt('leave','Done'):bt('leave','Stop','ton')+bt('tnext','Next puzzle')})}
/* a missed rated puzzle inside a normal set (returning puzzles) */
function setPuzzle(p){const L=PL,c=cur;T={set:ccT,k:ccK,chip:`${c+1} of ${L.length}`,back:ccB,n:0,ok:0,last:()=>c>=L.length-1,bar:o=>(c+(o?1:0))/L.length};playTac(p,T)}
/* level test: 12 puzzles, big steps that shrink */
function startTest(back){startTac({test:1,of:12,r:900,st:320,back:back||'learn'})}
function testStep(win,p){const t=T;t.r=Math.max(400,Math.min(2500,t.r+(win?t.st:-t.st)));t.st=Math.max(70,t.st*.78);if(win)t.ok++;t.n++;const id=gid;
  if(t.n<t.of){coachSay(pt2(win?'Right.':'Not that one.',win?'The next one is harder.':'The next one is easier.'),null,{l:win?'Correct':'Missed',k:win?'good':'warn'});acts();setTimeout(()=>{if(id===gid)nextTac()},900);return}
  t.over=true;const r=Math.round(t.r/10)*10;S.set('prt',{r,n:Math.max(15,prt().n),best:Math.max(r,prt().best||0)});S.set('lvtest',today());const h=S.get('prh',[]);h.push([today(),r]);S.set('prh',h.slice(-120));sndEnd(true);
  coachSay(pt2(`Your puzzle level is ${r}.`,`You solved ${t.ok} of ${t.of}. ${r<800?'Start with the course from lesson 1.':r<1300?'You know the basics. Go through Tactics and Safe play.':'Strong. Strategy, Endgames and Openings will help you most.'}`),null,{l:'Done',k:'good'});say('Your puzzle level is '+r+'.');acts()}
/* rush: 3 minutes, 3 lives, every puzzle a little harder */
function startRush(){startTac({rush:1,x:0,till:Date.now()+180000,back:'learn'});const t=T,iv=setInterval(()=>{if(T!==t||t.over||scr!=='bs'){clearInterval(iv);return}if(Date.now()>t.till){clearInterval(iv);rushEnd();return}if(X&&!X.lost)$('#bchip').textContent=tacChip();if(mode==='line')lineStrip()},500)}
function rushEnd(){const t=T,n=t.n;t.over=true;gid++;over=true;busy=true;const b=S.get('rushbest',0);if(n>b)S.set('rushbest',n);X.end=()=>bt('leave','Done','ton')+bt('ragain','Try again');ARW=[];GLOW=[];$('#bchip').textContent=n+' solved';renderBoard();coachSay(pt2(`You solved ${n} puzzle${n===1?'':'s'}.`,n>b?'That is a new best.':`Your best is ${b}.`),null,{l:t.x>=3?'Three misses':'Time',k:'good'});say(`You solved ${n}.`);acts()}

/* ---- opening trainer ---- */
const OGAP=[1,3,7,14,30],opsKey=(o,i)=>OPN[o].id+'/'+i;
const opAll=()=>OPN.flatMap((o,a)=>o.l.map((l,i)=>({a,i,k:opsKey(a,i)}))),opDue=()=>{const s=S.get('ops',{}),t=today();return opAll().filter(x=>s[x.k]&&s[x.k].d<=t)},opKnown=()=>{const s=S.get('ops',{});return opAll().filter(x=>s[x.k]&&s[x.k].s>=2).length};
const sanLine=m=>{const c=new Chess();return m.split(' ').map(x=>{const v=c.move(x);return v.from+v.to+(v.promotion||'')})};
function startOpen(a,i,learn,back){const o=OPN[a],l=o.l[i],mv=sanLine(l.m);openBoard();const note=k=>l.n[k+1]||'Keep developing.';let bad=0;
  lineStart({f:START,mv,side:o.c,title:o.t,chip:l.t+(learn?', learning':', from memory'),back:back||'open',delay:700,hint:null,
    onTurn(){const u=mv[X.k];if(learn){ARW=[{u,c:'#1f8f6b'}];coachSay(pt2(moveWords(G.fen(),u)+'.',note(X.k)),null,{l:X.k<2?'Follow the arrow':'Your move'});say(note(X.k))}else coachSay(pt2('What do you play here?',X.k<2?o.x:''),null,{l:'Your move'})},
    onHelp(){bad++},onWrong(m){if(!learn)bad++;coachSay(pt2(`Not ${m.san} in this line.`,learn?'Follow the green arrow.':'Think: '+note(X.k)),null,{l:'Try again',k:'warn'})},
    onBack(){if(learn){ARW=[{u:mv[X.k],c:'#1f8f6b'}]}},
    onEnd(){const s=S.get('ops',{}),k=opsKey(a,i),q=s[k];S.set('opd',today());sndEnd(true);
      if(learn){if(!q){s[k]={s:0,d:today()};S.set('ops',s)}coachSay(pt2('That is the line.','Now play it once from memory, without arrows.'),null,{l:'Learned',k:'good'});say('Now try it from memory.');return}
      let t;if(bad){s[k]={s:0,d:dayPlus(1)};t='It comes back tomorrow.'}else{const n=q&&q.d<=today()?Math.min(q.s+1,OGAP.length):q?q.s:1;s[k]={s:n,d:q&&q.d>today()?q.d:dayPlus(OGAP[Math.max(0,n-1)])};t=`Perfect. It comes back on ${new Date(s[k].d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'long'})}.`}S.set('ops',s);
      coachSay(pt2(bad?'Finished, with help.':'You know this line.',t+' From here, play your own game: '+(l.n[mv.length]||l.n[mv.length-1]||o.x)),null,{l:'Done',k:'good'});say(t)},
    end:()=>learn?bt('leave','Later','ton')+bt('opmem','Play from memory'):bt('leave','Done','ton')+bt('opplay','Play on')});X.op=[a,i]}

/* ---- famous games: find the winner's moves ---- */
function startGame(i,back){const g=FG[i],mv=sanLine(g.m);let first=0,tot=0,tried=0;const mine=g.s==='w'?0:1;openBoard();
  lineStart({f:START,mv,side:g.s,title:g.t,chip:g.y,back:back||'games',delay:650,
    onTurn(f){tried=0;const n=Math.floor(X.k/2)+1;coachSay(pt2(f?'Play the opening moves.':'What would you play?',f?g.x:last?`They played ${last.san}.`:''),null,{l:'Move '+n})},
    onHelp(){tried++},onRight(m){tot++;if(!tried)first++;},
    onWrong(m){tried++;coachSay(pt2(`${m.san} was not played.`,tried>1?'Follow the arrow to see the real move.':'Try once more. Look for the most forcing move.'),null,{l:'Not in the game',k:'warn'})},
    onBack(){if(tried>1)ARW=[{u:mv[X.k],c:'#1f8f6b'}]},
    onEnd(){const pc=Math.round(first/Math.max(1,tot)*100),b=S.get('fg',{});b[i]=Math.max(b[i]||0,pc);S.set('fg',b);sndEnd(true);coachSay(pt2(`You found ${first} of ${tot} moves.`,`${g.t}, ${g.y}. ${G.in_checkmate()?'It ended in checkmate.':'The other side gave up here.'}`),null,{l:'The end',k:'good'});say(`You found ${first} of ${tot} moves.`)},
    end:()=>bt('leave','Done','ton')+bt('fgagain','Play it again')});X.fg=i}

/* ---- board vision ---- */
let VI=null;
function visStart(k){VI={k,n:0,x:0,till:Date.now()+30000,on:true};visNext();const v=VI,iv=setInterval(()=>{if(VI!==v||scr!=='sub'){clearInterval(iv);if(VI===v)VI=null;return}const e=$('#vit');if(e)e.textContent=Math.max(0,Math.ceil((v.till-Date.now())/1000))+' seconds';if(Date.now()>v.till){clearInterval(iv);v.on=false;const b=S.get('vis',{});v.best=v.n>(b[k]||0);if(v.best)b[k]=v.n;S.set('vis',b);S.set('visd',today());drawSub()}},250)}
function visNext(){const f=Math.floor(Math.random()*8),r=Math.floor(Math.random()*8);VI.q=F[f]+(r+1);drawSub()}
const visBoard=fl=>{let h='';for(let i=0;i<64;i++){const r=i>>3,c=i&7,R=fl?r:7-r,C=fl?7-c:c;h+=`<button data-q="${F[C]}${R+1}" tabindex="-1" aria-label="square" style="background:var(${(R+C)%2?'--l':'--d'})"></button>`}return `<div class="vb">${h}</div>`};
function visHtml(){const b=S.get('vis',{});if(!VI)return `<div class="mut">Seeing the board without counting makes everything else easier. Each round lasts 30 seconds.</div><section class="card"><h2>Find the square</h2><div class="mut">I name a square, you tap it. Best: ${b.sq||0}</div><button class="bt" data-vi="sq">Start as White</button><button class="bt ton" data-vi="sb">Start as Black${b.sb?', best '+b.sb:''}</button></section><section class="card"><h2>Light or dark?</h2><div class="mut">I name a square, you say its colour. Best: ${b.ld||0}</div><button class="bt" data-vi="ld">Start</button></section>`;
  if(!VI.on)return `<section class="card" style="text-align:center"><h2 class="big">${VI.n}</h2><div>${VI.n===1?'right answer':'right answers'}, ${VI.x} wrong.${VI.best?' A new best.':''}</div><button class="bt" data-vi="${VI.k}">Again</button><button class="bt ton" data-vi="">Done</button></section>`;
  return `<div style="text-align:center"><div class="mut" id="vit">30 seconds</div><div style="font-size:56px;font-weight:900;line-height:1.2">${VI.q}</div><div class="mut">${VI.n} right</div></div>${VI.k==='ld'?`<div class="row" style="margin-top:12px"><button class="bt" data-ld="1" style="background:var(--l);color:#111">Light</button><button class="bt" data-ld="0" style="background:var(--d);color:#111">Dark</button></div>`:visBoard(VI.k==='sb')}`}
function visAns(ok){if(!VI||!VI.on)return;if(ok){VI.n++;vib(8);visNext()}else{VI.x++;vib([30,30,30]);toast('Not '+VI.q);if(VI.k==='ld')visNext()}}

/* ---- skills: one honest number per area ---- */
function skills(){const L=lesDone(),l=ORD.filter(i=>L[i]).length,p=prt(),ok=opKnown(),oa=opAll().length,w=S.get('drills',{}),e=EG.filter((_,i)=>w[i]).length,fg=Object.keys(S.get('fg',{})).length,v=S.get('vis',{}),sr=S.get('srsdone',0),sq=Object.keys(S.get('srs',{})).length;
  return[{k:'course',t:'Course',n:l+' of '+ORD.length+' lessons',v:l/ORD.length},{k:'tac',t:'Tactics',n:p.n?'level '+p.r:'not tested yet',v:p.n?Math.max(0,Math.min(1,(p.r-400)/1600)):0},{k:'own',t:'Your own mistakes',n:sr+' learned, '+sq+' to go',v:sr/Math.max(1,sr+sq)},{k:'open',t:'Openings',n:ok+' of '+oa+' lines known',v:ok/oa},{k:'end',t:'Endgames',n:e+' of '+EG.length+' won',v:e/EG.length},{k:'games',t:'Famous games',n:fg+' of '+FG.length+' played',v:fg/FG.length},{k:'vision',t:'Board vision',n:v.sq?'best '+v.sq+' in 30 seconds':'not tried yet',v:Math.min(1,(v.sq||0)/25)}]}
const skillBars=()=>skills().map(s=>`<button class="skl" data-sk="${s.k}"><span><b>${s.t}</b><em>${s.n}</em></span><span class="pbar"><i style="width:${Math.round(s.v*100)}%"></i></span></button>`).join('');
function goSkill(k){if(k==='tac')prt().n?startTac():startTest();else if(k==='own'){const L=dueList();if(L.length)playSet(L,'Coming back','rep','learn');else if(window.GGA)GGA.openImport()}else sub(k)}

/* ---- sub pages of Practice ---- */
let SV='course';
const SUBT={course:'Course',themes:'Puzzle themes',open:'Openings',end:'Endgames',games:'Famous games',vision:'Board vision'};
function sub(v){SV=v;VI=null;show('sub')}
function drawSub(){$('#subt').textContent=SUBT[SV];let h='';const d=lesDone(),it=(at,dn,t,s)=>`<button class="it${dn?' dn':''}" ${at}><i></i><span style="flex:1">${esc(t)}${s?`<small class="mut" style="display:block;font-size:14px">${esc(s)}</small>`:''}</span></button>`;
  if(SV==='course')h=CH.map((c,ci)=>{const n=c.l.filter(i=>d[i]).length;return `<section class="card" style="gap:6px"><p class="lab" style="display:flex;justify-content:space-between;margin:0"><span>Part ${ci+1}</span><span>${n} of ${c.l.length}</span></p><h2>${c.t}</h2>${c.l.map(i=>it(`data-les="${i}"`,d[i],LES[i].t)).join('')}${n<c.l.length?`<button class="lk" data-know="${ci}">I know this part already</button>`:''}</section>`}).join('');
  if(SV==='themes'){const ts=S.get('thst',{});h=`<section class="card"><h2>Your level is ${prt().r}</h2><div class="mut">Puzzles follow your level. Every answer moves it.</div><button class="bt" data-act="mix">Mixed puzzles</button><button class="bt ton" data-act="test">${S.get('lvtest',null)?'Test my level again':'Find my level'}</button></section>`+THG.map(([t,l])=>`<div><p class="lab" style="margin-bottom:4px">${t}</p>${l.map(k=>`<button class="lrow" data-th="${k}"><span><b>${THM[k][0]}</b><small>${esc(THM[k][1])}</small></span>${ts[k]?`<em style="font-style:normal;color:var(--mut)">${Math.round(ts[k][0]/ts[k][1]*100)}%</em>`:''}<svg class="i" viewBox="0 0 24 24">${IC.next}</svg></button>`).join('')}</div>`).join('')}
  if(SV==='open'){const s=S.get('ops',{}),due=opDue();h=`<div class="mut">Pick one opening for White and one answer to e4 and d4. Learn a line with arrows, then play it from memory. Lines come back until they stick.</div>${due.length?`<button class="bt" data-act="opdue">Repeat ${due.length} line${due.length===1?'':'s'}</button>`:''}`+[['w','You play White'],['b','You play Black']].map(([c,t])=>`<p class="lab" style="margin:8px 0 -6px">${t}</p>`+OPN.map((o,a)=>o.c!==c?'':`<section class="card" style="gap:6px"><h2>${esc(o.t)}</h2><div class="mut">${esc(o.x)}</div>${o.l.map((l,i)=>{const q=s[o.id+'/'+i];return it(`data-op="${a},${i}"`,q&&q.s>=2,l.t,!q?'New':q.d<=today()?'Ready to repeat':'Next on '+new Date(q.d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}))}).join('')}</section>`).join('')).join('')}
  if(SV==='end'){const w=S.get('drills',{});h=`<div class="mut">Play each one against Stockfish at full strength. If you can win or hold these, you will convert most of your real endings.</div><div>${EG.map((e,i)=>it(`data-d="${i}"`,w[i],e.t,e.g==='hold'?'Hold the draw':e.g==='promote'?'Make a queen':'Win')).join('')}</div><section class="card"><h2>Endgame puzzles</h2><div class="mut">From real games, at your level.</div>${['pawnEndgame','rookEndgame','bishopEndgame','knightEndgame','queenEndgame'].map(k=>`<button class="lrow" data-th="${k}"><span><b>${THM[k][0]}</b></span><svg class="i" viewBox="0 0 24 24">${IC.next}</svg></button>`).join('')}</section>`}
  if(SV==='games'){const b=S.get('fg',{});h=`<div class="mut">Sit in the winner’s chair and find the moves. The best way to learn how strong players think.</div><div>${FG.map((g,i)=>it(`data-fg="${i}"`,b[i]!=null,g.t,g.y+(b[i]!=null?', you found '+b[i]+'%':''))).join('')}</div>`}
  if(SV==='vision')h=visHtml();$('#subw').innerHTML=h}
$('#subw').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;unlock();const D=b.dataset;if(D.les)openLessonScr(+D.les);else if(D.know){if(D.c!=='1'){D.c='1';b.textContent='Tap again to tick them all';return}const d=lesDone();CH[+D.know].l.forEach(i=>d[i]=d[i]||1);S.set('lessons',d);drawSub()}
  else if(D.th)startTac({theme:D.th,back:SV});else if(D.act==='mix')startTac({back:'themes'});else if(D.act==='test')startTest('themes');else if(D.act==='opdue'){const x=opDue()[0];if(x)startOpen(x.a,x.i,false)}
  else if(D.op){const [a,i]=D.op.split(',').map(Number);startOpen(a,i,!S.get('ops',{})[opsKey(a,i)])}else if(D.d){openBoard();loadDrill(+D.d)}else if(D.fg)startGame(+D.fg);else if('vi' in D){if(D.vi)visStart(D.vi);else{VI=null;drawSub()}}
  else if(D.q)visAns(D.q===VI.q);else if(D.ld)visAns((F.indexOf(VI.q[0])+ +VI.q[1])%2===(D.ld==='1'?0:1))});
$('#subb').onclick=()=>show('learn');
const TBACK=b=>{if(SUBT[b])sub(b);else show(b)};
Object.assign(ACT,{lhint:()=>lineHint(),lskip:()=>{if(T&&T.set)nextPuzzle();else nextTac()},tnext:()=>nextTac(),ragain:()=>startRush(),opmem:()=>startOpen(X.op[0],X.op[1],false,X.back),opplay:()=>startCustomGame({fen:G.fen(),sfColor:oth(X.side),style:'balanced',tc:'none',lvl}),fgagain:()=>startGame(X.fg,X.back)});

/* ---- move progress to another phone ---- */
function backupText(){const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^gb-[a-z0-9-]+$/.test(k)&&!/^gb-(acct|sync)$/.test(k))o[k]=localStorage.getItem(k)}return JSON.stringify({gambit:1,at:new Date().toISOString(),data:o})}
function restoreText(t){let o;try{o=JSON.parse(t)}catch(e){return 'That is not a Gambit backup.'}if(!o||o.gambit!==1||!o.data||typeof o.data!=='object')return 'That is not a Gambit backup.';const ks=Object.keys(o.data).filter(k=>/^gb-[a-z0-9-]{1,30}$/.test(k)&&!/^gb-(acct|sync)$/.test(k)&&typeof o.data[k]==='string');if(!ks.length)return 'That backup is empty.';
  const old={};try{for(const k of ks){old[k]=localStorage.getItem(k);localStorage.setItem(k,o.data[k])}}catch(e){for(const k in old)try{old[k]==null?localStorage.removeItem(k):localStorage.setItem(k,old[k])}catch(x){}return 'This phone has no room for that backup.'}return ''}
function backupSheet(){sheet(`<h2>Save or move your progress</h2><p class="mut" style="margin:4px 0 14px">${ACC()?'Your account already saves everything online. A file is an extra copy.':'Save a copy now and then, or use it to move to another phone. An account does this by itself.'}</p><button class="bt" data-b="file">Save a backup file</button><div style="height:8px"></div><button class="bt ton" data-b="copy">Copy it as text</button><p class="lab" style="margin:20px 0 6px">Bring it back</p><input type="file" id="bkf" accept=".json,application/json,text/plain" style="width:100%;margin-bottom:8px"><textarea id="bkt" rows="3" placeholder="Or paste the text here" aria-label="Backup text" style="width:100%;box-sizing:border-box;background:var(--bg,#0f1114);color:var(--ink);border:1px solid var(--ln2);border-radius:14px;padding:10px"></textarea><p class="mut" style="font-size:14px;margin:6px 0">This replaces the progress on this phone. Only use a backup you made yourself.</p><button class="bt ton" data-b="load">Restore</button>`,async b=>{const k=b.dataset.b;if(!k)return;
    if(k==='file'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([backupText()],{type:'application/json'}));a.download='gambit-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);S.set('bkd',today());toast('Backup saved')}
    if(k==='copy'){if(window.GGA)GGA.copy(backupText(),'Backup copied');S.set('bkd',today())}
    if(k==='load'){if(b.dataset.c!=='1'){b.dataset.c='1';b.textContent='Tap again to replace my progress';return}const f=$('#bkf').files[0],t=f?await f.text():$('#bkt').value.trim(),er=restoreText(t);if(er){toast(er);return}toast('Progress restored');accDirty();setTimeout(()=>location.reload(),700)}})}
