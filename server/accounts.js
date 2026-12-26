/* Afec Gambit accounts: name + password, a recovery code instead of email, and progress that follows the player to any phone.
   All calls are POST /mp/api/account/<op> with a JSON body; the session token travels in the body, never in a cookie or URL.
     signup {name,password} -> {token,name,code}          login {name,password} -> {token,name}
     reset  {name,code,password} -> {token,name,code}     (a used code is replaced and every phone is signed out)
     sync   {token,since,set:{key:value|null}} -> {rev,applied,changes,reset}
     logout {token}   password {token,password,next}   newcode {token,password} -> {code}   delete {token,password}
   Stored under ACCT_DATA: users.json (scrypt password hashes, SHA-256 of codes and tokens, no plain secrets) and one gzip file of progress per
   player.  Sync is optimistic: the server only takes changes made on top of its newest revision, otherwise it answers with what is new
   and the phone merges and tries again. */
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');
const DIR=process.env.ACCT_DATA||path.join(path.dirname(process.env.RANK_DATA||'/opt/afec-gambit/data/rankings.json'),'accounts');
const FILE=path.join(DIR,'users.json'),LIM={signupIp:30,failIp:60,failName:40,failPair:10,syncUser:900,body:7e6,item:4e5,total:6e6,keys:6000,sess:20,idle:180*864e5,max:50000};
const KEY=/^gb-[a-z0-9-]{1,30}(\/[^\u0000-\u001f]{1,120})?$/,PRIV=/^gb-(acct|sync)$/;
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('base64url');
const same=(a,b)=>{a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const log=(...a)=>console.log(new Date().toISOString(),'accounts',...a);
class Bad extends Error{constructor(http,m,code){super(m);this.http=http;this.code=code}}
/* ---- passwords: at most 4 hashes at once, so a flood of logins cannot eat the memory ---- */
const N=32768;let busy=0;const wait=[];
async function scrypt(pw,salt){if(busy>=4){if(wait.length>=60)throw new Bad(503,'The server is busy. Try again in a minute.');await new Promise(r=>wait.push(r))}else busy++;
  try{return await new Promise((ok,no)=>crypto.scrypt(String(pw).normalize('NFKC'),salt,32,{N,r:8,p:1,maxmem:64<<20},(e,k)=>e?no(e):ok(k.toString('base64url'))))}finally{const n=wait.shift();if(n)n();else busy--}}
const DUMMY=crypto.randomBytes(16).toString('base64url');
const COMMON=new Set('password password1 12345678 123456789 1234567890 11111111 00000000 qwertyuiop qwerty123 iloveyou abcd1234 abc12345 password123 87654321'.split(' '));
/* ---- store ---- */
let db={users:{}},names=new Map(),toks=new Map(),broken=false;
function load(){db={users:{}};names=new Map();toks=new Map();broken=false;
  try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));if(!d||!d.users)throw new Error('bad file');db=d}catch(e){if(e.code!=='ENOENT'){broken=true;log('LOAD FAILED, accounts are read-only off until fixed:',e.message)}}
  for(const u of Object.values(db.users)){names.set(u.name.toLowerCase(),u);for(const h of Object.keys(u.sess))toks.set(h,u)}}
function atomic(f,buf){fs.mkdirSync(DIR,{recursive:true,mode:0o700});const t=f+'.'+process.pid+'.tmp';const fd=fs.openSync(t,'w',0o600);try{fs.writeFileSync(fd,buf);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(t,f)}
const saveUsers=()=>atomic(FILE,Buffer.from(JSON.stringify(db)));
const pfile=id=>path.join(DIR,id+'.json.gz');
const mem=new Map();   /* id -> {p,dirty,at} */
function prog(u){let m=mem.get(u.id);if(!m){let p;try{p=JSON.parse(zlib.gunzipSync(fs.readFileSync(pfile(u.id))))}catch(e){if(e.code!=='ENOENT'){log('progress of',u.id,'unreadable:',e.message);throw new Bad(500,'Your saved progress cannot be read right now.')}p={rev:0,k:{}}}m={p,dirty:false,at:0};mem.set(u.id,m)}m.at=Date.now();return m}
function flush(){for(const [id,m] of mem){if(m.dirty)try{atomic(pfile(id),zlib.gzipSync(Buffer.from(JSON.stringify(m.p)),{level:4}));m.dirty=false}catch(e){log('save failed',e.message)}
  if(!m.dirty&&Date.now()-m.at>6e5)mem.delete(id)}}
setInterval(flush,3000).unref();
/* ---- limits ---- */
const hits=new Map();setInterval(()=>hits.clear(),3600e3).unref();
const over=(k,n)=>(hits.get(k)||0)>=n,hit=k=>hits.set(k,(hits.get(k)||0)+1);
/* ---- pieces ---- */
const NAME=/^[A-Za-z0-9][A-Za-z0-9_.-]{2,19}$/;
function okPass(p,name){if(typeof p!=='string'||p.length<8)throw new Bad(400,'Use a password of 8 characters or more.','pass');if(p.length>200)throw new Bad(400,'That password is too long.','pass');
  if(COMMON.has(p.toLowerCase())||p.toLowerCase()===String(name).toLowerCase())throw new Bad(400,'That password is too easy to guess.','pass')}
const AB='ABCDEFGHJKMNPQRSTVWXYZ23456789';
const newCode=()=>{let s='';for(let i=0;i<20;i++)s+=(i&&i%5===0?'-':'')+AB[crypto.randomInt(AB.length)];return s};
const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function session(u){const t=crypto.randomBytes(32).toString('base64url'),h=sha(t),now=Date.now();
  const old=Object.keys(u.sess).sort((a,b)=>u.sess[a]-u.sess[b]);for(const k of old)if(now-u.sess[k]>LIM.idle||Object.keys(u.sess).length>=LIM.sess){delete u.sess[k];toks.delete(k)}
  u.sess[h]=now;toks.set(h,u);return t}
function dropAll(u){for(const h of Object.keys(u.sess))toks.delete(h);u.sess={}}
function who(b){const h=sha(b.token||''),u=typeof b.token==='string'&&toks.get(h);if(!u||Date.now()-u.sess[h]>LIM.idle)throw new Bad(401,'Sign in again.','auth');
  if(Date.now()-u.sess[h]>864e5){u.sess[h]=Date.now();saveUsers()}return {u,h}}
/* counts the try before the slow hash, so parallel guesses cannot slip past the limit */
async function guard(ip,name,fn){const n=String(name).toLowerCase().slice(0,40),ks=[['f:'+ip,LIM.failIp],['n:'+n,LIM.failName],['p:'+ip+' '+n,LIM.failPair]];
  if(ks.some(([k,l])=>over(k,l)))throw new Bad(429,'Too many tries. Wait an hour and try again.');ks.forEach(([k])=>hit(k));
  const ok=await fn();if(ok)ks.forEach(([k])=>hits.set(k,Math.max(0,(hits.get(k)||1)-1)));return ok}
const checkPass=(u,pw)=>scrypt(String(pw||'').slice(0,200),u?u.salt:DUMMY).then(h=>!!u&&same(h,u.hash));
async function setPass(u,pw){const salt=crypto.randomBytes(16).toString('base64url'),hash=await scrypt(pw,salt);u.salt=salt;u.hash=hash}
/* ---- operations ---- */
const OPS={
  async signup(b,ip){const name=String(b.name||'').trim();if(!NAME.test(name))throw new Bad(400,'Use 3 to 20 letters or numbers for your name, no spaces.','name');okPass(b.password,name);
    if(over('s:'+ip,LIM.signupIp))throw new Bad(429,'Too many new accounts from here. Try again in an hour.');hit('s:'+ip);
    const k=name.toLowerCase(),taken=()=>{if(names.has(k))throw new Bad(409,'That name is taken. Try another one.','name')};taken();if(names.size>=LIM.max)throw new Bad(503,'No room for new accounts right now.');
    const u={id:crypto.randomBytes(9).toString('hex'),name,at:Date.now(),sess:{}},code=newCode();await setPass(u,b.password);taken();u.code=sha(normCode(code));
    db.users[u.id]=u;names.set(k,u);const token=session(u);
    try{saveUsers()}catch(e){delete db.users[u.id];names.delete(k);dropAll(u);throw e}return {token,name,id:u.id,code}},
  async login(b,ip){const u=names.get(String(b.name||'').trim().toLowerCase());if(!await guard(ip,b.name||'',()=>checkPass(u,b.password)))throw new Bad(403,'Wrong name or password.','login');
    if(!db.users[u.id])throw new Bad(403,'Wrong name or password.','login');const token=session(u);saveUsers();return {token,name:u.name,id:u.id}},
  async reset(b,ip){const u=names.get(String(b.name||'').trim().toLowerCase());okPass(b.password,b.name);
    if(!await guard(ip,b.name||'',async()=>!!u&&same(sha(normCode(b.code)),u.code)))throw new Bad(403,'That name and recovery code do not match.','login');
    const code=newCode();u.code=sha(normCode(code));await setPass(u,b.password);if(!db.users[u.id])throw new Bad(403,'That account is gone.','login');dropAll(u);const token=session(u);saveUsers();return {token,name:u.name,id:u.id,code}},
  async logout(b){const h=sha(b.token||''),u=toks.get(h);if(u){delete u.sess[h];toks.delete(h);saveUsers()}return {}},
  async password(b,ip){const {u,h}=who(b);okPass(b.next,u.name);if(!await guard(ip,u.name,()=>checkPass(u,b.password)))throw new Bad(403,'That is not your password.','login');
    await setPass(u,b.next);for(const k of Object.keys(u.sess))if(k!==h){delete u.sess[k];toks.delete(k)}saveUsers();return {}},
  async newcode(b,ip){const {u}=who(b);if(!await guard(ip,u.name,()=>checkPass(u,b.password)))throw new Bad(403,'That is not your password.','login');const code=newCode();u.code=sha(normCode(code));saveUsers();return {code}},
  async delete(b,ip){const {u}=who(b);if(!await guard(ip,u.name,()=>checkPass(u,b.password)))throw new Bad(403,'That is not your password.','login');
    dropAll(u);names.delete(u.name.toLowerCase());delete db.users[u.id];mem.delete(u.id);saveUsers();try{fs.unlinkSync(pfile(u.id))}catch(e){if(e.code!=='ENOENT')throw e}return {}},
  async sync(b){const {u}=who(b),q='y:'+u.id;if(over(q,LIM.syncUser))throw new Bad(429,'Too many saves this hour.');hit(q);
    const m=prog(u),p=m.p,set=b.set&&typeof b.set==='object'&&!Array.isArray(b.set)?b.set:{},ks=Object.keys(set);let since=Number.isSafeInteger(b.since)&&b.since>=0?b.since:0,reset=false;
    if(since>p.rev){since=0;reset=true}
    for(const k of ks){const v=set[k];if(!KEY.test(k)||PRIV.test(k)||k.includes('__proto__')||(v!==null&&typeof v!=='string'))throw new Bad(400,'Bad progress data.');if(v&&v.length>LIM.item)throw new Bad(413,'One part of your progress is too big to save.')}
    if(since<p.rev||reset){const changes={};for(const k in p.k)if(p.k[k][0]>since&&!(since===0&&p.k[k][1]===null))changes[k]=p.k[k][1];return {rev:p.rev,applied:false,reset,changes}}
    if(!ks.length)return {rev:p.rev,applied:true,changes:{}};
    let size=0,n=0;for(const k in p.k)if(!(k in set)){size+=k.length+(p.k[k][1]||'').length;n++}for(const k of ks){size+=k.length+(set[k]||'').length;n++}
    if(size>LIM.total||n>LIM.keys)throw new Bad(413,'Your account is full.');
    p.rev++;for(const k of ks)p.k[k]=[p.rev,set[k]];m.dirty=true;return {rev:p.rev,applied:true,changes:{}}}};
function read(req,lim){return new Promise((ok,no)=>{const a=[];let n=0;req.on('data',d=>{n+=d.length;if(n>lim){a.length=0;no(new Bad(413,'Too much data at once.'));req.pause()}else a.push(d)});
  req.on('end',()=>{try{const o=JSON.parse(Buffer.concat(a).toString('utf8')||'{}');if(!o||typeof o!=='object')throw 0;ok(o)}catch(e){no(new Bad(400,'invalid json'))}});req.on('error',no)})}
async function handle(op,req,ip){if(!Object.prototype.hasOwnProperty.call(OPS,op))throw new Bad(404,'not found');if(broken)throw new Bad(503,'Accounts are closed for repair. Your progress on this phone is safe.');
  const b=await read(req,op==='sync'?LIM.body:4096);return OPS[op](b,ip)}
load();
module.exports={handle,flush,load,DIR,LIM,hits,count:()=>names.size};
