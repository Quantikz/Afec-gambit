const fs=require('fs');
/* Secrets live outside the repo: /opt/afec-gambit/mp.env  (GAMBIT_SECRET=..., shared with Traders City) */
let secret={};try{for(const l of fs.readFileSync('/opt/afec-gambit/mp.env','utf8').split('\n')){const i=l.indexOf('=');if(i>0)secret[l.slice(0,i).trim()]=l.slice(i+1).trim()}}catch(e){}
module.exports={apps:[
{name:'afec-gambit-engine',script:'server/engine-server.js',cwd:'/opt/afec-gambit/src',env:{PORT:3040,POOL:2,HASH_MB:32,CPUS:'2,3',NICE:'15'},max_memory_restart:'400M',autorestart:true,restart_delay:2000,time:true},
{name:'afec-gambit-mp',script:'server/mp-server.js',cwd:'/opt/afec-gambit/src',env:Object.assign({MP_PORT:3043,MP_DATA:'/opt/afec-gambit/mp-data/state.json',TC_REPORT_URL:'http://127.0.0.1:3010/api/gambit/report'},secret),max_memory_restart:'300M',autorestart:true,restart_delay:2000,time:true}]}
