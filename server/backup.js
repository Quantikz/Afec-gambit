/* Daily off-site backup of accounts, progress and rankings, sent by the Gambit bot to the owner's own Telegram chat.
   Locked before it leaves the server: a fresh AES-256-GCM key per backup, itself locked with the RSA public key below.  Only the owner's
   key file opens it (tools/restore-backup.js); that file is not on this server and not in this repo.
   Turned on once by the owner sending "/backup <setup code>" to the bot.  Only the hash of the code is here, and it works once. */
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');
const DATA=process.env.GAMBIT_DATA||'/opt/afec-gambit/data',STATE=path.join(DATA,'backup.json'),DAY=864e5,PART=45*1024*1024;
const CODE=process.env.BACKUP_CODE_HASH||'7b2055dd752914072c8413ec52a4d3d4674a0e3e9b7140dcd35c5995af021677';
const PUB=process.env.BACKUP_PUB||`-----BEGIN PUBLIC KEY-----
MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEApElYNwX6+U0xHzBrp85y
peWFBZcvQRGFtVfD4DIwf1/vUkMsSE4n4Vq8ycxnpbgN8yhGnZMOx7x0cGiWOaBr
nKX63hu5ql3zGY0fUBSpxR5EKo72TIu5gGx2wx6fkmip0EXNLdrlNxlH4BheYzc4
bvKSBYd7XZ3nCOJ+71hnM8YrJrRvsc7SSM3esPhb5fYIRcZiwCs5kRFu/80ZUh0l
cTDNWEogDACGMUfVF/yuRG3HRLzOsGdFEINFzsoK2B+TZOw6vFHQiMXBzvLx1fc4
o7GnlQmi0996gvk79ZzRPVZAnCSCWipgbljtsS3TVuuvvc4SIhtyTx6hLXf4n8P9
SxCZ3XXYP/4FHeernGiAsn9QCvHnLOxj4yOfgNcZXfCi50D0s0EvXO6gyVRv55ZP
Sz7Rcj9Lsc+qcwAwR+ks7lqSXbc4r6ZsAxiZAWEHs3wTCug0+3qK5ss0Q4HnK0pF
m3mVuT22Mr+9vLOVp85m8XPoHElFBfuVhCmTZz6xmPs+BQI6ebGg8ZzET5QzdVMy
t6N8cm50MT8gaySLH6AtZh3FB7bqZdaLDwqluOvbpkOi4b/o189NuT1+lF2Dz7b7
G5El3hyDIePo3l9HPygouTD+X5eRONmI3c2+YxI3kTToEQn5GpkohSDn90hh6Y/U
jIIUu4k9hZBjySqmvPdViFsCAwEAAQ==
-----END PUBLIC KEY-----`;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const log=(...a)=>console.log(new Date().toISOString(),'backup',...a);
/* a broken state file must never look like "not set up yet" */
function state(){try{return JSON.parse(fs.readFileSync(STATE,'utf8'))}catch(e){if(e.code==='ENOENT')return {};throw e}}
function keep(s){fs.mkdirSync(DATA,{recursive:true});const t=STATE+'.tmp';fs.writeFileSync(t,JSON.stringify(s),{mode:0o600});fs.renameSync(t,STATE)}
/* everything worth keeping -> {n accounts, buf} */
function collect(){const files={};let n=0;const add=f=>{try{files[f]=fs.readFileSync(path.join(DATA,f)).toString('base64');return true}catch(e){if(e.code!=='ENOENT')throw e;return false}};
  add('rankings.json');if(add('accounts/users.json')){n=Object.keys(JSON.parse(Buffer.from(files['accounts/users.json'],'base64').toString()).users).length;for(const f of fs.readdirSync(path.join(DATA,'accounts')))if(/^[0-9a-f]{18}\.json\.gz$/.test(f))add('accounts/'+f)}
  return {n,buf:zlib.gzipSync(Buffer.from(JSON.stringify({gambit:'backup',v:1,at:new Date().toISOString(),files})))}}
/* GBK1 | length of locked key (2 bytes) | locked key | iv 12 | tag 16 | data */
function lock(buf,pub){const k=crypto.randomBytes(32),iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([c.update(buf),c.final()]),w=crypto.publicEncrypt({key:pub||PUB,oaepHash:'sha256'},k),h=Buffer.alloc(6);h.write('GBK1');h.writeUInt16BE(w.length,4);return Buffer.concat([h,w,iv,c.getAuthTag(),d])}
function unlock(b,priv){if(b.length<40||b.toString('latin1',0,4)!=='GBK1')throw new Error('This is not a Gambit backup.');let o=6+b.readUInt16BE(4);const k=crypto.privateDecrypt({key:priv,oaepHash:'sha256'},b.subarray(6,o)),iv=b.subarray(o,o+12),tag=b.subarray(o+12,o+28),c=crypto.createDecipheriv('aes-256-gcm',k,iv);c.setAuthTag(tag);
  return JSON.parse(zlib.gunzipSync(Buffer.concat([c.update(b.subarray(o+28)),c.final()])).toString())}
let going=null;
function run(tg){return going||(going=send(tg).finally(()=>{going=null}))}
async function send(tg){const s=state();if(!s.chat||s.off)return false;
  try{const {n,buf}=collect(),box=lock(buf),day=new Date().toISOString().slice(0,10),parts=Math.ceil(box.length/PART);
    for(let i=0;i<parts;i++){const f=new FormData();f.set('chat_id',String(s.chat));f.set('disable_notification','true');f.set('caption',`Gambit backup, ${n} account${n===1?'':'s'}${parts>1?`, part ${i+1} of ${parts}`:''}. Locked: only your key file opens it.`);f.set('document',new Blob([box.subarray(i*PART,(i+1)*PART)]),`gambit-backup-${day}${parts>1?'-part'+(i+1):''}.gbk`);const r=await tg.file(f);if(!r.ok)throw new Error(r.description||r.error||'Telegram refused it')}
    keep({...state(),last:Date.now(),n,size:box.length,fail:0,err:undefined});log('sent',n,'accounts',box.length,'bytes');return true}
  catch(e){log('FAILED',e.message);const q=state(),fail=(q.fail||0)+1;keep({...q,fail,err:String(e.message).slice(0,120),tried:Date.now()});if(fail===3||fail%48===0)await tg.api('sendMessage',{chat_id:q.chat,text:`The Gambit backup has failed ${fail} times: ${String(e.message).slice(0,120)}. I keep trying.`});return false}}
function tick(tg){try{const s=state();if(s.chat&&!s.off&&Date.now()-(s.last||0)>=DAY&&Date.now()-(s.tried||0)>=18e5)return run(tg)}catch(e){log('state unreadable',e.message)}return Promise.resolve(false)}
const tries=new Map();setInterval(()=>tries.clear(),3600e3).unref();
/* "/backup ..." in a private chat; answers strangers as if the command did not exist */
async function command(m,tg){const say=text=>tg.api('sendMessage',{chat_id:m.chat.id,text}),a=m.text.trim().split(/\s+/).slice(1).join(' ');let s=state();
  if(!s.chat){const t=tries.get(m.chat.id)||0;if(!a||t>=5||tries.size>500)return false;tries.set(m.chat.id,t+1);const h=Buffer.from(sha(a.toUpperCase().replace(/[^A-Z0-9]/g,'')),'hex'),w=Buffer.from(CODE,'hex');if(h.length!==w.length||!crypto.timingSafeEqual(h,w))return false;
    keep({chat:m.chat.id,since:Date.now()});await tg.api('deleteMessage',{chat_id:m.chat.id,message_id:m.message_id});await say('Backups are on. You get one locked file here every day. Here is the first one.');if(!await run(tg))await say('The first backup did not go through. I will try again in 30 minutes.');return true}
  if(s.chat!==m.chat.id)return false;
  if(/^off$/i.test(a)){keep({...s,off:true});await say('Backups are off. Send /backup on to start again.');return true}
  if(/^on$/i.test(a)){keep({...s,off:false});s=state()}
  if(/^(on|now)$/i.test(a)){if(s.off){await say('Backups are off. Send /backup on to start again.');return true}if(!await run(tg))await say('That did not work: '+(state().err||'try again later'));return true}
  await say(s.off?'Backups are off. Send /backup on to start again.':`Backups are on. ${s.last?`Last one: ${new Date(s.last).toISOString().slice(0,16).replace('T',' ')} UTC, ${s.n} account${s.n===1?'':'s'}.`:'None sent yet.'}${s.fail?` Last try failed: ${s.err}.`:''}\n\n/backup now sends one now\n/backup off stops them`);return true}
module.exports={command,tick,run,lock,unlock,collect,state};
