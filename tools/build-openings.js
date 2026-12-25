#!/usr/bin/env node
/* Builds server/openings.json from the CC0 lichess-org/chess-openings TSV files.
   node tools/build-openings.js /path/to/chess-openings
   b: every position on a named line (short hashes); n: hash -> "ECO Name" for the final position of each line */
'use strict';
const fs=require('fs'),path=require('path'),{Chess}=require('../chess.js'),{posKey}=require('../server/classify.js');
const dir=process.argv[2];if(!dir){console.error('usage: build-openings.js <dir>');process.exit(1)}
const book=new Set(),names={};
for(const f of 'abcde')for(const l of fs.readFileSync(path.join(dir,f+'.tsv'),'utf8').split('\n').slice(1)){
  const [eco,name,pgn]=l.split('\t');if(!pgn)continue;const c=new Chess();
  for(const s of pgn.trim().split(/\s+/)){if(/^\d+\.+$/.test(s))continue;if(!c.move(s))throw new Error('bad move '+s+' in '+l);book.add(posKey(c.fen()))}
  names[posKey(c.fen())]=eco+' '+name}
fs.writeFileSync(path.join(__dirname,'..','server','openings.json'),JSON.stringify({b:[...book],n:names}));
console.log(book.size+' positions, '+Object.keys(names).length+' names');
