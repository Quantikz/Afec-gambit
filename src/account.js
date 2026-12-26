/* ===== Gambit account: sign in, and progress that saves itself and merges between phones (server/accounts.js) =====
   Each saved value is one item; every checked Chess.com game is its own item.  gb-sync remembers a short hash of each item as the
   server last had it, so only real changes travel and a change on each phone can be told apart from an old copy. */
const SKIP=/^gb-(acct|sync|bkd|sw-reload|ccrev|ccrev3|pv-.*)$/,CR='gb-ccrev4';
const hsh=s=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(36)};
/* both phones changed the same item: a = this phone, b = the account. Nothing earned is lost. */
function mergeItem(k,a,b){if(a===b||a==null)return b;if(b==null)return a;let x,y;try{x=JSON.parse(a);y=JSON.parse(b)}catch(e){return b}const n=k.slice(3),J=JSON.stringify;
  if(k.startsWith(CR+'/'))return (x.at||0)>(y.at||0)?a:b;
  if(['streak','srsdone','rushbest'].includes(n))return J(Math.max(+x||0,+y||0));
  if(['dailyd','opd','visd','lvtest'].includes(n))return J(x>y?x:y);if(n==='start')return J(x<y?x:y);
  if(n==='tdone'){let o=String(y);const h=new Set(o.match(/.{5}/g));for(const i of String(x).match(/.{5}/g)||[])if(!h.has(i))o+=i;return J(o.slice(-20000))}
  if(!x||!y||typeof x!=='object'||typeof y!=='object')return n==='game'&&x?a:x==null?b:y==null?a:b;
  if(n==='game')return a;
  if(n==='prt')return J({...((x.n||0)>(y.n||0)?x:y),best:Math.max(x.best||0,y.best||0)});
  if(['last','dplan'].includes(n))return (x.d||'')>(y.d||'')?a:b;
  if(['dprog','pzday'].includes(n)){if(x.d!==y.d)return (x.d||'')>(y.d||'')?a:b;const o={...y};for(const q in x)if(typeof x[q]==='number')o[q]=Math.max(x[q],+y[q]||0);return J(o)}
  if(n==='prh'){const o={};for(const [d,r] of y.concat(x))o[d]=r;for(const [d,r] of y)o[d]=r;return J(Object.keys(o).sort().map(d=>[d,o[d]]).slice(-120))}
  if(Array.isArray(x)&&Array.isArray(y)){/* games, mypuz, pgns: keep both, count repeats once per phone */
    const m=new Map(),c=L=>{const t={};for(const v of L){const i=J(v);t[i]=(t[i]||0)+1}return t},p=c(x),q=c(y),o=[];for(const v of y.concat(x)){const i=J(v);if(m.has(i))continue;m.set(i,1);for(let z=Math.max(p[i]||0,q[i]||0);z>0;z--)o.push(v)}
    if(n==='games')o.sort((u,v)=>u.d<v.d?-1:u.d>v.d?1:0);if(n==='pgns'){o.sort((u,v)=>u.d<v.d?1:u.d>v.d?-1:0);return J(o.slice(0,10))}return J(o.slice(n==='mypuz'?-40:-80))}
  if(['lessons','drills','fg','vis','motifs','solved','thst','dhist','ops','srs'].includes(n)){const o={...y};for(const q in x){const u=x[q],v=y[q];if(v===undefined)o[q]=u;
      else if(typeof u==='number'&&typeof v==='number')o[q]=Math.max(u,v);else if(n==='thst')o[q]=u[1]>v[1]?u:v;else if(n==='dhist')o[q]=u[0]>v[0]?u:v;
      else if(n==='ops'||n==='srs')o[q]=(u.d||'')>(v.d||'')?u:v;else if(n==='solved')o[q]=u==='yes'?u:v}return J(o)}
  return b}
/* ---- the items on this phone ---- */
function accItems(){const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!/^gb-[a-z0-9-]{1,30}$/.test(k)||SKIP.test(k))continue;const v=localStorage.getItem(k);
    if(k===CR){let R={};try{R=JSON.parse(v)||{}}catch(e){}for(const g in R)o[CR+'/'+g]=JSON.stringify(R[g])}else o[k]=v}return o}
function accWrite(ch){let R=null;for(const k in ch){if(!/^gb-[a-z0-9-]{1,30}(\/.+)?$/.test(k)||SKIP.test(k))continue;const v=ch[k];
    if(k.startsWith(CR+'/')){if(!R)try{R=JSON.parse(localStorage.getItem(CR)||'{}')||{}}catch(e){R={}}const g=k.slice(CR.length+1);if(v===null)delete R[g];else try{R[g]=JSON.parse(v)}catch(e){}}
    else if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}
  if(R)localStorage.setItem(CR,JSON.stringify(R))}
const ACC=()=>S.get('acct',null);
const accCall=(op,b,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||30000);return fetch('/mp/api/account/'+op,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),signal:c.signal}).then(r=>r.json().then(j=>({...j,http:r.status})).catch(()=>({ok:false,http:r.status,error:'The server gave a strange answer. Try again.'}))).catch(()=>({ok:false,net:1,error:'No connection. Check your internet and try again.'})).finally(()=>clearTimeout(t))};
let ASY=null,AST=0,AERR='',ALAST=0;
const accSay=()=>{const e=$('#acst');if(e)e.textContent=accState()};
function accState(){if(AERR)return AERR;if(ASY)return 'Saving...';const s=S.get('sync',null);if(!s||!s.at)return 'Not saved yet';const m=Math.floor((Date.now()-s.at)/60000);return m<1?'Everything is saved':m<60?`Saved ${m} minute${m===1?'':'s'} ago`:m<1440?`Saved ${Math.floor(m/60)} hour${m<120?'':'s'} ago`:'Last saved '+new Date(s.at).toLocaleDateString('en-GB',{day:'numeric',month:'long'})}
/* something changed on this phone: save it soon */
function accDirty(){const A=ACC();if(!A||A.out)return;clearTimeout(AST);AST=setTimeout(accSync,6000)}window.gbDirty=accDirty;
function accSync(){if(ASY)return ASY.then(()=>accSync());clearTimeout(AST);AST=0;ASY=accRun().catch(()=>{AERR='Could not save. Your progress is still on this phone.';return false}).then(r=>{ASY=null;ALAST=Date.now();accSay();return r});accSay();return ASY}
async function accRun(){let pulled=false,out=false;const id=(ACC()||{}).id;
  for(let turn=0;turn<30;turn++){const A=ACC();if(!A||A.id!==id)break;let B=S.get('sync',null);if(!B||B.id!==id||!B.h)B={id,rev:0,h:{}};
    const cur=accItems(),set={};let size=0,more=false,left=0;for(const k in cur)if(hsh(cur[k])!==B.h[k]){left++;if(cur[k].length>4e5)continue;if(size&&size+cur[k].length>9e5){more=true;continue}set[k]=cur[k];size+=cur[k].length*1.1}
    for(const k in B.h)if(!(k in cur))set[k]=null;
    const r=await accCall('sync',{token:A.token,since:B.rev,set},60000);
    if(!ACC()||ACC().id!==id)break;
    if(!r.ok){if(r.http===401){AERR='You were signed out. Sign in again to keep saving.';S.set('acct',{...A,out:1});drawAcc()}else AERR=r.net?'Offline. I will save when you are back.':r.error||'Could not save';out=true;break}
    AERR='';
    if(r.applied){for(const k in set)if(set[k]===null)delete B.h[k];else B.h[k]=hsh(set[k]);B.rev=r.rev;B.at=Date.now();S.set('sync',B);if(more)continue;break}
    if(r.reset)B.h={};
    /* the account has something newer: take it, or merge it with what changed here */
    const now=accItems(),wr={},ch=r.changes||{};for(const k in ch){const L=k in now?now[k]:null,same=L===null?!(k in B.h):hsh(L)===B.h[k];const v=same||L===null?ch[k]:ch[k]===null?L:mergeItem(k,L,ch[k]);if(v!==L)wr[k]=v}
    try{accWrite(wr)}catch(e){AERR='This phone is full, so I could not load your progress.';out=true;break}
    for(const k in ch)if(ch[k]===null)delete B.h[k];else B.h[k]=hsh(ch[k]);
    B.rev=r.rev;S.set('sync',B);if(Object.keys(wr).length)pulled=true}
  if(pulled)accRefresh();return !out}
/* show what came from the account, without disturbing a game or an open sheet */
function accRefresh(){Object.assign(SET,S.get('set',{}));lvl=S.get('lvl',lvl);applyTheme();vIcon();$('#meb').textContent=(SET.name||'A')[0].toUpperCase();const g=$('#gga');if($('#scrim').hidden&&(!g||g.hidden)&&['home','learn','me'].includes(scr))show(scr)}
/* ---- the card on You ---- */
function accCard(){const A=ACC();if(!A)return '<section class="card"><h2>Keep your progress safe</h2><div class="mut">Make a free account. Your lessons, puzzles and checked games are saved online and follow you to any phone.</div><button class="bt" data-y="acnew">Create an account</button><button class="lk" data-y="acin">I have an account</button></section>';
  if(A.out)return `<section class="card"><h2>Sign in again</h2><div class="mut">You were signed out of ${esc(A.name)}. Your progress is still on this phone.</div><button class="bt" data-y="acin">Sign in</button></section>`;
  return `<div><button class="lrow" data-y="acc"><svg class="i" viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0"/></svg><span><b>${esc(A.name)}</b><small id="acst" aria-live="polite">${esc(accState())}</small></span><svg class="i" viewBox="0 0 24 24">${IC.next}</svg></button></div>`}
const drawAcc=()=>{if(scr==='me'&&$('#scrim').hidden)show('me')};
/* ---- sheets ---- */
const fld=(id,l,type,ac,x)=>`<label class="fld"><span>${l}</span><input class="inp${type==='password'?' pw':''}" id="${id}" type="${type}" autocomplete="${ac}" autocapitalize="none" autocorrect="off" spellcheck="false" ${x||''}></label>`;
const eyeT='<label class="tg" style="min-height:48px"><span>Show password</span><input type="checkbox" data-c="eye"></label>';
function accForm(o){sheet(`<h2>${o.t}</h2><p class="mut" style="margin:4px 0 12px">${o.x}</p><form id="acf">${o.f}<p id="acer" role="alert" class="acer"></p><button class="bt" type="submit"${o.red?' style="background:#ff6b6b;color:#2b0000"':''}>${o.b}</button></form>${o.l||''}`,(b,e)=>{if(b.dataset.c==='eye'){document.querySelectorAll('#acf .pw').forEach(i=>i.type=b.checked?'text':'password');return}if(e.type==='click'&&b.dataset.g)accGo[b.dataset.g]()});
  let run=false;$('#acf').addEventListener('submit',async e=>{e.preventDefault();if(run)return;const er=$('#acer'),bt=$('#acf button[type=submit]');er.textContent='';run=true;bt.disabled=true;const tx=bt.textContent;bt.textContent='One moment...';
    const m=await o.go(i=>{const q=$('#'+i);return q?q.value:''});run=false;if(!bt.isConnected)return;bt.disabled=false;bt.textContent=tx;if(m)er.textContent=m})}
const mine=()=>['lessons','drills','games','solved','ops','fg','prt','srs','tdone','vis'].some(k=>{const v=S.get(k,null);return v&&(typeof v!=='object'||Object.keys(v).length)})||Object.keys(accItems()).some(k=>k.startsWith(CR+'/'));
function accIn(r){S.set('acct',{id:r.id,name:r.name,token:r.token});AERR='';const s=S.get('sync',null);if(s&&s.id!==r.id)localStorage.removeItem('gb-sync')}
function codeSheet(c,n,next){sheet(`<h2>Keep this recovery code</h2><p class="mut" style="margin:4px 0 12px">If you forget your password, this code is the only way back in. We cannot send you a new one. Take a screenshot or write it down.</p><div class="acode" id="acode">${esc(c)}</div><button class="bt ton" data-g="copy">Copy it</button><div style="height:8px"></div><button class="bt" data-g="ok">I have kept it</button>`,(b,e)=>{if(e.type!=='click')return;if(b.dataset.g==='copy'&&window.GGA)GGA.copy(`Gambit recovery code for ${n}: ${c}`,'Code copied');if(b.dataset.g==='ok'){sheetLock=false;closeSheet();if(next)next()}});sheetLock=true}
const accGo={
  acnew(){accForm({t:'Create your account',x:'No email needed. Pick a name and a password.',b:'Create account',f:fld('acn','Name','text','username','maxlength="20" required')+fld('acp','Password, 8 characters or more','password','new-password','maxlength="200" required')+eyeT,l:'<button class="lk" data-g="acin">I have an account</button>',
    async go(v){const r=await accCall('signup',{name:v('acn').trim(),password:v('acp')});if(!r.ok)return r.error;accIn(r);if(window.GGA&&!localStorage.getItem('gb-handle'))GGA.setHandle(r.name);accSync();codeSheet(r.code,r.name,()=>{toast('Your progress is saved online now');show('me')})}})},
  acin(){const A=ACC();accForm({t:'Sign in',x:'Your progress comes to this phone.',b:'Sign in',f:fld('acn','Name','text','username',`maxlength="20" required value="${A?esc(A.name):''}"`)+fld('acp','Password','password','current-password','maxlength="200" required')+eyeT,l:'<button class="lk" data-g="acfor">I forgot my password</button><button class="lk" data-g="acnew">Create an account</button>',
    async go(v){const r=await accCall('login',{name:v('acn').trim(),password:v('acp')});if(!r.ok)return r.error;accJoin(r)}})},
  acfor(){accForm({t:'Set a new password',x:'You need the recovery code you got when you made the account.',b:'Save new password',f:fld('acn','Name','text','username','maxlength="20" required')+fld('acc','Recovery code','text','off','maxlength="40" required')+fld('acp','New password, 8 characters or more','password','new-password','maxlength="200" required')+eyeT,l:'<button class="lk" data-g="acin">Back to sign in</button>',
    async go(v){const r=await accCall('reset',{name:v('acn').trim(),code:v('acc'),password:v('acp')});if(!r.ok)return r.error;codeSheet(r.code,r.name,()=>accJoin(r))}})},
  acc(){const A=ACC();if(!A)return accGo.acin();sheet(`<h2>${esc(A.name)}</h2><p class="mut" style="margin:4px 0 14px" id="acst">${esc(accState())}</p><button class="bt" data-g="now">Save now</button><div style="height:12px"></div>${[['acpw','Change password'],['accode','Get a new recovery code'],['bk','Save a copy as a file'],['acout','Sign out'],['acdel','Delete my account']].map(([k,t])=>`<button class="lrow" data-g="${k}"><span><b>${t}</b></span><svg class="i" viewBox="0 0 24 24">${IC.next}</svg></button>`).join('')}`,async(b,e)=>{if(e.type!=='click')return;const g=b.dataset.g;if(g==='now'){await accSync();return}if(g==='bk')backupSheet();else if(accGo[g])accGo[g]()})},
  acpw(){accForm({t:'Change password',x:'Other phones will be signed out.',b:'Change password',f:fld('aco','Password now','password','current-password','required')+fld('acp','New password, 8 characters or more','password','new-password','maxlength="200" required')+eyeT,
    async go(v){const r=await accCall('password',{token:ACC().token,password:v('aco'),next:v('acp')});if(!r.ok)return r.error;closeSheet();toast('Password changed')}})},
  accode(){accForm({t:'New recovery code',x:'The old code stops working.',b:'Get a new code',f:fld('aco','Password','password','current-password','required')+eyeT,async go(v){const A=ACC(),r=await accCall('newcode',{token:A.token,password:v('aco')});if(!r.ok)return r.error;codeSheet(r.code,A.name)}})},
  acdel(){accForm({t:'Delete my account',x:'This erases your account and the progress saved online, for good. Older locked safety copies are not changed. The progress on this phone stays.',b:'Delete my account',red:1,f:fld('aco','Password','password','current-password','required')+eyeT,async go(v){const r=await accCall('delete',{token:ACC().token,password:v('aco')});if(!r.ok)return r.error;localStorage.removeItem('gb-acct');localStorage.removeItem('gb-sync');AERR='';closeSheet();show('me');toast('Account deleted')}})},
  async acout(){const A=ACC();sheet('<h2>Saving first...</h2>',()=>{});const ok=await accSync();sheet(`<h2>Sign out?</h2><p class="mut" style="margin:4px 0 14px">${ok?'Everything is saved in your account. Signing out clears it from this phone, so someone else can use Gambit here.':'I could not save your newest progress. If you sign out now, you lose what is not saved yet.'}</p><button class="bt" data-g="${ok?'yes':'no'}">${ok?'Sign out':'Stay signed in'}</button><div style="height:8px"></div><button class="bt ton" data-g="${ok?'no':'yes'}">${ok?'Stay signed in':'Sign out and lose it'}</button>`,async(b,e)=>{if(e.type!=='click')return;if(b.dataset.g==='no'){closeSheet();return}if(b.dataset.g==='yes'){b.disabled=true;clearTimeout(AST);if(ASY)await ASY;if(ok&&!await accSync()){closeSheet();toast('Could not save, so you are still signed in');return}localStorage.removeItem('gb-acct');accCall('logout',{token:A.token},8000).finally(()=>{accWipe();location.reload()})}})}};
/* clears the player from this phone, keeps the voice download and screen settings */
function accWipe(){over=true;Object.keys(localStorage).filter(k=>/^gb-/.test(k)&&!/^gb-(set|pv-.*)$/.test(k)).forEach(k=>localStorage.removeItem(k));SET.name='Afec';saveSet()}
/* signed in on a phone that already has progress of its own: ask whose it is */
function accJoin(r){const s=S.get('sync',null),A=ACC(),back=s&&s.id===r.id||A&&A.id===r.id;const go=async()=>{accIn(r);sheet('<h2>Getting your progress...</h2><p class="mut">This can take a moment on a slow connection.</p>',()=>{});const ok=await accSync();closeSheet();show('home');toast(ok?'Welcome back, '+r.name:AERR)};
  if(back||!mine())return go();
  sheet(`<h2>This phone has progress too</h2><p class="mut" style="margin:4px 0 14px">Whose is it?</p><button class="bt" data-g="add">Mine, add it to my account</button><div style="height:8px"></div><button class="bt ton" data-g="drop">Not mine, remove it from this phone</button>`,(b,e)=>{if(e.type!=='click')return;const g=b.dataset.g;if(g==='add')go();if(g==='drop'){if(b.dataset.c!=='1'){b.dataset.c='1';b.textContent='Tap again to remove it for good';return}accWipe();go()}})}
document.addEventListener('visibilitychange',()=>{if(!ACC()||ACC().out)return;if(document.hidden){if(AST)accSync()}else if(Date.now()-ALAST>30000)accSync()});
addEventListener('online',()=>{if(ACC()&&!ACC().out)accSync()});
setTimeout(()=>{if(ACC()&&!ACC().out)accSync()},1500);
