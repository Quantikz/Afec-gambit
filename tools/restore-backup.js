#!/usr/bin/env node
/* node tools/restore-backup.js <backup.gbk> [part2.gbk ...] <key.txt> <new folder> : opens a locked Gambit backup into a new, empty folder. Changes nothing else. */
'use strict';
const fs=require('fs'),path=require('path'),{unlock}=require('../server/backup.js');
const a=process.argv.slice(2);if(a.length<3){console.error('Use: node tools/restore-backup.js <backup.gbk> [more parts] <key.txt> <new folder>');process.exit(1)}
const out=path.resolve(a.pop()),key=fs.readFileSync(a.pop(),'utf8');if(fs.existsSync(out)&&fs.readdirSync(out).length){console.error('Choose a new or empty folder.');process.exit(1)}
let b;try{b=unlock(Buffer.concat(a.map(f=>fs.readFileSync(f))),key)}catch(e){console.error('Could not open it: wrong key, a missing part, or a damaged file.');process.exit(1)}
let n=0;for(const f in b.files){if(!/^(rankings\.json|accounts\/(users\.json|[0-9a-f]{18}\.json\.gz))$/.test(f))continue;const p=path.join(out,f);fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,Buffer.from(b.files[f],'base64'),{mode:0o600});n++}
console.log('Backup from',b.at,'opened:',n,'files in',out);
