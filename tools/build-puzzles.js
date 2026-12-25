#!/usr/bin/env node
/* node tools/build-puzzles.js sel.json : writes data/pz/<band>.txt and src/examples.json.
   Source: Lichess puzzle database (CC0). Row in sel.json: [id, fen, moves, rating, popularity, plays, themes] */
'use strict';
const fs=require('fs'),path=require('path'),{Chess}=require('../chess.js'),R=path.join(__dirname,'..');
const {THM,LES2}=new Function('const START="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";'+fs.readFileSync(R+'/src/course.js','utf8')+';return {THM,LES2}')();
const TK=Object.keys(THM),rows=JSON.parse(fs.readFileSync(process.argv[2])),bands=Array.from({length:11},()=>[]),ok=[];let bad=0;
for(const [id,fen,mv,rt,pop,pl,th] of rows){
  if(!/^[A-Za-z0-9]{5}$/.test(id)||!/^[a-h1-8qrbn ]+$/.test(mv)){bad++;continue}
  const c=new Chess(fen);let good=c.fen()===fen||c.load(fen);for(const u of mv.split(' '))if(!c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})){good=false;break}
  const t=th.split(' ');if(!good||(/\bmateIn/.test(th)&&!c.in_checkmate())){bad++;continue}
  const ix=t.map(x=>TK.indexOf(x)).filter(i=>i>=0);if(!ix.length)continue;
  const r={id,fen,mv,rt,pop,pl,t};ok.push(r);bands[Math.min(10,Math.floor((rt-400)/200))].push([id,fen,mv,rt,ix.join(',')].join('|'))}
fs.mkdirSync(R+'/data/pz',{recursive:true});bands.forEach((b,i)=>fs.writeFileSync(R+'/data/pz/'+i+'.txt',b.sort((a,b)=>+a.split('|')[3]-+b.split('|')[3]).join('\n')));
/* examples for lessons: easy, short, well liked, each used once */
const used=new Set(),ex=[];LES2.forEach((L,i)=>L.s.forEach((s,k)=>{if(!s.z)return;const p=ok.filter(r=>r.t.includes(s.z)&&!used.has(r.id)&&r.mv.split(' ').length<=(['mateIn3','exposedKing','zugzwang','defensiveMove','quietMove'].includes(s.z)?6:4)&&r.rt>=(s.z==='mateIn1'?400:500)).sort((a,b)=>(a.rt-a.pop*4)-(b.rt-b.pop*4))[0];
  if(!p)throw new Error('no example for '+s.z);used.add(p.id);ex.push([i,k,p.fen,p.mv,p.id])}));
fs.writeFileSync(R+'/src/examples.json',JSON.stringify(ex));
console.log(ok.length+' puzzles, '+bad+' rejected, bands '+bands.map(b=>b.length).join(' ')+', '+ex.length+' lesson examples');
